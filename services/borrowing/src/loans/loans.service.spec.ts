import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { LoanStatus } from '@prisma/client';
import { AuthenticatedUser } from '../auth/auth.guard';
import { EventsService } from '../events/events.service';
import { PrismaService } from '../prisma/prisma.service';
import { LoansService } from './loans.service';

describe('LoansService', () => {
  let service: LoansService;
  let mockPrisma: {
    loan: {
      count: jest.Mock;
      create: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      update: jest.Mock;
    };
  };
  let mockEvents: {
    publish: jest.Mock;
  };

  const originalFetch = global.fetch;

  const memberUser: AuthenticatedUser = {
    id: 'usr_sara',
    name: 'Sara Tadesse',
    email: 'student1@libtrack.edu',
    role: 'MEMBER',
  };

  const librarianUser: AuthenticatedUser = {
    id: 'usr_abebe',
    name: 'Abebe Kebede',
    email: 'librarian@libtrack.edu',
    role: 'LIBRARIAN',
  };

  beforeEach(async () => {
    mockPrisma = {
      loan: {
        count: jest.fn(),
        create: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
      },
    };
    mockEvents = {
      publish: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LoansService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: EventsService, useValue: mockEvents },
      ],
    }).compile();

    service = module.get<LoansService>(LoansService);
  });

  afterEach(() => {
    service.onModuleDestroy();
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  describe('createLoan', () => {
    it('throws BadRequestException when user already has 3 active loans', async () => {
      mockPrisma.loan.count.mockResolvedValue(3);
      global.fetch = jest.fn() as jest.Mock;

      await expect(
        service.createLoan('bk_1', memberUser, 'Bearer token'),
      ).rejects.toThrow('Maximum limit of 3 active loans reached');

      expect(global.fetch).not.toHaveBeenCalled();
      expect(mockPrisma.loan.create).not.toHaveBeenCalled();
    });

    it('creates a loan with dueDate exactly 14 days in the future and publishes LoanCreated', async () => {
      mockPrisma.loan.count.mockResolvedValue(1);
      global.fetch = jest
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({
            id: 'bk_1',
            title: 'Clean Code',
            category: 'Software Engineering',
            availableCopies: 3,
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({ availableCopies: 2 }),
        }) as jest.Mock;

      mockPrisma.loan.create.mockImplementation(({ data }) =>
        Promise.resolve({ id: 'ln_1', returnedAt: null, ...data }),
      );

      const loan = await service.createLoan('bk_1', memberUser, 'Bearer token');

      const diffMs = loan.dueDate.getTime() - loan.borrowedAt.getTime();
      const diffDays = Math.round(diffMs / (24 * 60 * 60 * 1000));
      expect(diffDays).toBe(14);
      expect(loan.status).toBe(LoanStatus.BORROWED);
      expect(loan.bookTitle).toBe('Clean Code');
      expect(mockEvents.publish).toHaveBeenCalledWith(
        'loan.created',
        expect.objectContaining({
          eventType: 'LoanCreated',
          loanId: 'ln_1',
          userId: memberUser.id,
          userEmail: memberUser.email,
          bookId: 'bk_1',
          bookTitle: 'Clean Code',
        }),
      );
    });

    it('throws BadRequestException when catalogue has no copies left', async () => {
      mockPrisma.loan.count.mockResolvedValue(0);
      global.fetch = jest
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({
            id: 'bk_out',
            title: 'The Pragmatic Programmer',
            category: 'Software Engineering',
            availableCopies: 0,
          }),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 400,
        }) as jest.Mock;

      await expect(
        service.createLoan('bk_out', memberUser, 'Bearer token'),
      ).rejects.toThrow(new BadRequestException('No copies available for this book'));

      expect(mockPrisma.loan.create).not.toHaveBeenCalled();
    });
  });

  describe('returnLoan', () => {
    it('marks loan RETURNED, increments catalogue copies, and publishes LoanReturned', async () => {
      const existing = {
        id: 'ln_1',
        userId: memberUser.id,
        userName: memberUser.name,
        userEmail: memberUser.email,
        bookId: 'bk_1',
        bookTitle: 'Clean Code',
        bookCategory: 'Software Engineering',
        borrowedAt: new Date('2026-12-01T00:00:00Z'),
        dueDate: new Date('2026-12-15T00:00:00Z'),
        returnedAt: null,
        status: LoanStatus.BORROWED,
      };
      mockPrisma.loan.findUnique.mockResolvedValue(existing);
      mockPrisma.loan.update.mockImplementation(({ data }) =>
        Promise.resolve({ ...existing, ...data }),
      );
      global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200 }) as jest.Mock;

      const updated = await service.returnLoan('ln_1');

      expect(updated.status).toBe(LoanStatus.RETURNED);
      expect(updated.returnedAt).toBeInstanceOf(Date);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/books/bk_1/copies'),
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ delta: 1 }),
        }),
      );
      expect(mockEvents.publish).toHaveBeenCalledWith(
        'loan.returned',
        expect.objectContaining({
          eventType: 'LoanReturned',
          loanId: 'ln_1',
        }),
      );
    });

    it('throws ConflictException when loan is already returned', async () => {
      mockPrisma.loan.findUnique.mockResolvedValue({
        id: 'ln_1',
        status: LoanStatus.RETURNED,
      });

      await expect(service.returnLoan('ln_1')).rejects.toThrow(ConflictException);
    });

    it('throws NotFoundException when loan does not exist', async () => {
      mockPrisma.loan.findUnique.mockResolvedValue(null);

      await expect(service.returnLoan('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findAll', () => {
    it('restricts MEMBER queries to their own userId and computes OVERDUE dynamically', async () => {
      const pastDue = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
      mockPrisma.loan.findMany.mockResolvedValue([
        {
          id: 'ln_past',
          userId: memberUser.id,
          userName: memberUser.name,
          userEmail: memberUser.email,
          bookId: 'bk_1',
          bookTitle: 'Clean Code',
          bookCategory: 'Software Engineering',
          borrowedAt: new Date(Date.now() - 16 * 24 * 60 * 60 * 1000),
          dueDate: pastDue,
          returnedAt: null,
          status: LoanStatus.BORROWED,
        },
      ]);

      const result = await service.findAll(memberUser, { userId: 'someone_else' });

      expect(mockPrisma.loan.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ userId: memberUser.id }),
        }),
      );
      expect(result[0].status).toBe(LoanStatus.OVERDUE);
    });

    it('allows LIBRARIAN to query across users', async () => {
      mockPrisma.loan.findMany.mockResolvedValue([]);

      await service.findAll(librarianUser, { category: 'Mathematics' });

      expect(mockPrisma.loan.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            bookCategory: { equals: 'Mathematics', mode: 'insensitive' },
          }),
        }),
      );
    });
  });

  describe('checkOverdue', () => {
    it('updates expired BORROWED loans to OVERDUE and emits LoanOverdue events', async () => {
      const overdueLoan = {
        id: 'ln_old',
        userId: memberUser.id,
        userName: memberUser.name,
        userEmail: memberUser.email,
        bookId: 'bk_1',
        bookTitle: 'Clean Code',
        bookCategory: 'Software Engineering',
        borrowedAt: new Date('2026-11-01T00:00:00Z'),
        dueDate: new Date('2026-11-15T00:00:00Z'),
        returnedAt: null,
        status: LoanStatus.BORROWED,
      };
      mockPrisma.loan.findMany.mockResolvedValue([overdueLoan]);
      mockPrisma.loan.update.mockResolvedValue({
        ...overdueLoan,
        status: LoanStatus.OVERDUE,
      });

      const result = await service.checkOverdue();

      expect(result.newlyOverdueCount).toBe(1);
      expect(result.overdueLoanIds).toEqual(['ln_old']);
      expect(mockEvents.publish).toHaveBeenCalledWith(
        'loan.overdue',
        expect.objectContaining({
          eventType: 'LoanOverdue',
          loanId: 'ln_old',
        }),
      );
    });
  });
});
