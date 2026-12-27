import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Notification, NotificationType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface LoanEventPayload {
  eventType: 'LoanCreated' | 'LoanReturned' | 'LoanOverdue';
  loanId: string;
  userId: string;
  userEmail: string;
  bookId: string;
  bookTitle: string;
  dueDate?: string;
  returnedAt?: string;
  timestamp: string;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  private formatDueDate(dueDate?: string): string {
    if (!dueDate) {
      return 'N/A';
    }
    const parsed = new Date(dueDate);
    if (Number.isNaN(parsed.getTime())) {
      return dueDate;
    }
    return parsed.toISOString().slice(0, 10);
  }

  async handleEvent(payload: LoanEventPayload): Promise<Notification | null> {
    if (!payload?.eventType || !payload?.userId || !payload?.loanId) {
      this.logger.warn('Ignoring malformed event payload');
      return null;
    }

    switch (payload.eventType) {
      case 'LoanCreated': {
        const formattedDueDate = this.formatDueDate(payload.dueDate);
        return this.prisma.notification.create({
          data: {
            userId: payload.userId,
            loanId: payload.loanId,
            type: NotificationType.LOAN_CREATED,
            title: 'Book Borrowed',
            message: `You borrowed '${payload.bookTitle}'. Due date: ${formattedDueDate}.`,
          },
        });
      }

      case 'LoanReturned':
        return this.prisma.notification.create({
          data: {
            userId: payload.userId,
            loanId: payload.loanId,
            type: NotificationType.LOAN_RETURNED,
            title: 'Book Returned',
            message: `Your return of '${payload.bookTitle}' has been recorded.`,
          },
        });

      case 'LoanOverdue':
        return this.prisma.notification.create({
          data: {
            userId: payload.userId,
            loanId: payload.loanId,
            type: NotificationType.LOAN_OVERDUE,
            title: 'Overdue Notice',
            message: `Your loan for '${payload.bookTitle}' is overdue. Please return it promptly.`,
          },
        });

      default:
        this.logger.warn(`Ignoring unknown eventType: ${String(payload.eventType)}`);
        return null;
    }
  }

  async findByUser(userId: string): Promise<Notification[]> {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async markAsRead(id: string, userId: string): Promise<Notification> {
    const existing = await this.prisma.notification.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Notification with id "${id}" not found`);
    }

    if (existing.userId !== userId) {
      throw new ForbiddenException(
        'You do not have permission to modify this notification',
      );
    }

    if (existing.isRead) {
      return existing;
    }

    return this.prisma.notification.update({
      where: { id },
      data: { isRead: true },
    });
  }
}
