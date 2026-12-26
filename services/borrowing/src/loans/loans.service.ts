import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Loan, LoanStatus, Prisma } from '@prisma/client';
import { AuthenticatedUser } from '../auth/auth.guard';
import { EventsService } from '../events/events.service';
import { PrismaService } from '../prisma/prisma.service';

const MAX_ACTIVE_LOANS = 3;
const LOAN_DURATION_DAYS = 14;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export interface LoanFilters {
  status?: string;
  category?: string;
  fromDate?: string;
  toDate?: string;
  userId?: string;
}

interface CatalogueBook {
  id: string;
  title: string;
  category: string;
  availableCopies: number;
}

@Injectable()
export class LoansService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LoansService.name);
  private overdueInterval: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventsService: EventsService,
  ) {}

  onModuleInit() {
    this.overdueInterval = setInterval(() => {
      this.checkOverdue().catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.error(`Scheduled overdue check failed: ${msg}`);
      });
    }, ONE_DAY_MS);
    this.overdueInterval.unref?.();
  }

  onModuleDestroy() {
    if (this.overdueInterval) {
      clearInterval(this.overdueInterval);
      this.overdueInterval = null;
    }
  }

  private getCatalogueUrl(): string {
    return process.env.CATALOGUE_SERVICE_URL || 'http://localhost:3002';
  }

  private withEffectiveStatus(loan: Loan, now: Date = new Date()): Loan {
    if (loan.status === LoanStatus.BORROWED && loan.dueDate < now) {
      return { ...loan, status: LoanStatus.OVERDUE };
    }
    return loan;
  }

  async createLoan(
    bookId: string,
    user: AuthenticatedUser,
    authorizationHeader: string,
  ): Promise<Loan> {
    const activeLoansCount = await this.prisma.loan.count({
      where: {
        userId: user.id,
        status: { in: [LoanStatus.BORROWED, LoanStatus.OVERDUE] },
      },
    });

    if (activeLoansCount >= MAX_ACTIVE_LOANS) {
      throw new BadRequestException('Maximum limit of 3 active loans reached');
    }

    const catalogueUrl = this.getCatalogueUrl();
    let book: CatalogueBook;

    try {
      const bookRes = await fetch(`${catalogueUrl}/books/${encodeURIComponent(bookId)}`, {
        method: 'GET',
        headers: {
          Authorization: authorizationHeader,
        },
        signal: AbortSignal.timeout(5000),
      });

      if (bookRes.status === 404) {
        throw new NotFoundException(`Book with id "${bookId}" not found`);
      }
      if (!bookRes.ok) {
        throw new BadRequestException('Unable to fetch book details from catalogue');
      }

      book = (await bookRes.json()) as CatalogueBook;
    } catch (error) {
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException
      ) {
        throw error;
      }
      throw new BadGatewayException('Catalogue service is unavailable');
    }

    let decremented = false;
    try {
      const patchRes = await fetch(
        `${catalogueUrl}/books/${encodeURIComponent(bookId)}/copies`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ delta: -1 }),
          signal: AbortSignal.timeout(5000),
        },
      );

      if (!patchRes.ok) {
        throw new BadRequestException('No copies available for this book');
      }
      decremented = true;
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException('No copies available for this book');
    }

    const borrowedAt = new Date();
    const dueDate = new Date(borrowedAt.getTime() + LOAN_DURATION_DAYS * ONE_DAY_MS);

    let loan: Loan;
    try {
      loan = await this.prisma.loan.create({
        data: {
          userId: user.id,
          userName: user.name,
          userEmail: user.email,
          bookId: book.id,
          bookTitle: book.title,
          bookCategory: book.category,
          borrowedAt,
          dueDate,
          status: LoanStatus.BORROWED,
        },
      });
    } catch (error) {
      if (decremented) {
        await fetch(
          `${catalogueUrl}/books/${encodeURIComponent(bookId)}/copies`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ delta: 1 }),
            signal: AbortSignal.timeout(5000),
          },
        ).catch(() => {
          this.logger.error(`Failed to roll back copy count for book ${bookId}`);
        });
      }
      throw error;
    }

    await this.eventsService.publish('loan.created', {
      eventType: 'LoanCreated',
      loanId: loan.id,
      userId: loan.userId,
      userEmail: loan.userEmail,
      bookId: loan.bookId,
      bookTitle: loan.bookTitle,
      dueDate: loan.dueDate.toISOString(),
      timestamp: new Date().toISOString(),
    });

    return loan;
  }

  async returnLoan(id: string): Promise<Loan> {
    const existing = await this.prisma.loan.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Loan with id "${id}" not found`);
    }
    if (existing.status === LoanStatus.RETURNED) {
      throw new ConflictException('Loan has already been returned');
    }

    const catalogueUrl = this.getCatalogueUrl();
    try {
      const patchRes = await fetch(
        `${catalogueUrl}/books/${encodeURIComponent(existing.bookId)}/copies`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ delta: 1 }),
          signal: AbortSignal.timeout(5000),
        },
      );

      if (!patchRes.ok) {
        this.logger.error(
          `Catalogue returned ${patchRes.status} when restoring copy for book ${existing.bookId}`,
        );
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Failed to increment catalogue copies for book ${existing.bookId}: ${msg}`,
      );
    }

    const returnedAt = new Date();
    const updated = await this.prisma.loan.update({
      where: { id },
      data: {
        status: LoanStatus.RETURNED,
        returnedAt,
      },
    });

    await this.eventsService.publish('loan.returned', {
      eventType: 'LoanReturned',
      loanId: updated.id,
      userId: updated.userId,
      userEmail: updated.userEmail,
      bookId: updated.bookId,
      bookTitle: updated.bookTitle,
      returnedAt: (updated.returnedAt ?? returnedAt).toISOString(),
      timestamp: new Date().toISOString(),
    });

    return updated;
  }

  async findAll(user: AuthenticatedUser, filters: LoanFilters = {}): Promise<Loan[]> {
    const now = new Date();
    const where: Prisma.LoanWhereInput = {};

    if (user.role === 'MEMBER') {
      where.userId = user.id;
    } else if (filters.userId?.trim()) {
      where.userId = filters.userId.trim();
    }

    if (filters.category?.trim()) {
      where.bookCategory = {
        equals: filters.category.trim(),
        mode: 'insensitive',
      };
    }

    if (filters.fromDate || filters.toDate) {
      where.borrowedAt = {};
      if (filters.fromDate) {
        const from = new Date(filters.fromDate);
        if (!Number.isNaN(from.getTime())) {
          where.borrowedAt.gte = from;
        }
      }
      if (filters.toDate) {
        const to = new Date(filters.toDate);
        if (!Number.isNaN(to.getTime())) {
          where.borrowedAt.lte = to;
        }
      }
    }

    const requestedStatus = filters.status?.trim().toUpperCase();
    if (requestedStatus === LoanStatus.RETURNED) {
      where.status = LoanStatus.RETURNED;
    } else if (requestedStatus === LoanStatus.OVERDUE) {
      where.OR = [
        { status: LoanStatus.OVERDUE },
        { status: LoanStatus.BORROWED, dueDate: { lt: now } },
      ];
    } else if (requestedStatus === LoanStatus.BORROWED) {
      where.status = LoanStatus.BORROWED;
      where.dueDate = { gte: now };
    }

    const loans = await this.prisma.loan.findMany({
      where,
      orderBy: { borrowedAt: 'desc' },
    });

    return loans.map((loan) => this.withEffectiveStatus(loan, now));
  }

  async checkOverdue(): Promise<{
    checkedAt: string;
    newlyOverdueCount: number;
    overdueLoanIds: string[];
  }> {
    const now = new Date();
    const overdueLoans = await this.prisma.loan.findMany({
      where: {
        status: LoanStatus.BORROWED,
        dueDate: { lt: now },
      },
    });

    const overdueLoanIds: string[] = [];

    for (const loan of overdueLoans) {
      await this.prisma.loan.update({
        where: { id: loan.id },
        data: { status: LoanStatus.OVERDUE },
      });
      overdueLoanIds.push(loan.id);

      await this.eventsService.publish('loan.overdue', {
        eventType: 'LoanOverdue',
        loanId: loan.id,
        userId: loan.userId,
        userEmail: loan.userEmail,
        bookId: loan.bookId,
        bookTitle: loan.bookTitle,
        dueDate: loan.dueDate.toISOString(),
        timestamp: new Date().toISOString(),
      });
    }

    return {
      checkedAt: now.toISOString(),
      newlyOverdueCount: overdueLoanIds.length,
      overdueLoanIds,
    };
  }
}
