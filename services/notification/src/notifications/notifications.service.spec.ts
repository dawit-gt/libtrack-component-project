import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { NotificationType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let mockPrisma: {
    notification: {
      create: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
    };
  };

  beforeEach(async () => {
    mockPrisma = {
      notification: {
        create: jest.fn(({ data }) =>
          Promise.resolve({ id: 'ntf_1', isRead: false, createdAt: new Date(), ...data }),
        ),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(({ data }) =>
          Promise.resolve({ id: 'ntf_1', ...data }),
        ),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<NotificationsService>(NotificationsService);
  });

  describe('handleEvent', () => {
    it('creates a Book Borrowed notification on LoanCreated', async () => {
      const result = await service.handleEvent({
        eventType: 'LoanCreated',
        loanId: 'ln_1',
        userId: 'usr_1',
        userEmail: 'student1@libtrack.edu',
        bookId: 'bk_1',
        bookTitle: 'Clean Code',
        dueDate: '2027-01-07T12:00:00.000Z',
        timestamp: '2026-12-24T12:00:00.000Z',
      });

      expect(mockPrisma.notification.create).toHaveBeenCalledWith({
        data: {
          userId: 'usr_1',
          loanId: 'ln_1',
          type: NotificationType.LOAN_CREATED,
          title: 'Book Borrowed',
          message: "You borrowed 'Clean Code'. Due date: 2027-01-07.",
        },
      });
      expect(result?.title).toBe('Book Borrowed');
    });

    it('creates a Book Returned notification on LoanReturned', async () => {
      await service.handleEvent({
        eventType: 'LoanReturned',
        loanId: 'ln_1',
        userId: 'usr_1',
        userEmail: 'student1@libtrack.edu',
        bookId: 'bk_1',
        bookTitle: 'Clean Code',
        returnedAt: '2027-01-02T12:00:00.000Z',
        timestamp: '2027-01-02T12:00:00.000Z',
      });

      expect(mockPrisma.notification.create).toHaveBeenCalledWith({
        data: {
          userId: 'usr_1',
          loanId: 'ln_1',
          type: NotificationType.LOAN_RETURNED,
          title: 'Book Returned',
          message: "Your return of 'Clean Code' has been recorded.",
        },
      });
    });

    it('creates an Overdue Notice notification on LoanOverdue', async () => {
      await service.handleEvent({
        eventType: 'LoanOverdue',
        loanId: 'ln_1',
        userId: 'usr_1',
        userEmail: 'student1@libtrack.edu',
        bookId: 'bk_1',
        bookTitle: 'Clean Code',
        dueDate: '2026-12-10T12:00:00.000Z',
        timestamp: '2026-12-24T12:00:00.000Z',
      });

      expect(mockPrisma.notification.create).toHaveBeenCalledWith({
        data: {
          userId: 'usr_1',
          loanId: 'ln_1',
          type: NotificationType.LOAN_OVERDUE,
          title: 'Overdue Notice',
          message:
            "Your loan for 'Clean Code' is overdue. Please return it promptly.",
        },
      });
    });
  });

  describe('findByUser', () => {
    it('queries only notifications belonging to userId ordered by createdAt DESC', async () => {
      mockPrisma.notification.findMany.mockResolvedValue([]);

      await service.findByUser('usr_sara');

      expect(mockPrisma.notification.findMany).toHaveBeenCalledWith({
        where: { userId: 'usr_sara' },
        orderBy: { createdAt: 'desc' },
      });
    });
  });

  describe('markAsRead', () => {
    it('marks notification as read when owned by requester', async () => {
      mockPrisma.notification.findUnique.mockResolvedValue({
        id: 'ntf_1',
        userId: 'usr_sara',
        isRead: false,
      });

      await service.markAsRead('ntf_1', 'usr_sara');

      expect(mockPrisma.notification.update).toHaveBeenCalledWith({
        where: { id: 'ntf_1' },
        data: { isRead: true },
      });
    });

    it('throws NotFoundException when notification does not exist', async () => {
      mockPrisma.notification.findUnique.mockResolvedValue(null);

      await expect(service.markAsRead('missing', 'usr_sara')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('throws ForbiddenException when notification belongs to another user', async () => {
      mockPrisma.notification.findUnique.mockResolvedValue({
        id: 'ntf_1',
        userId: 'usr_dawit',
        isRead: false,
      });

      await expect(service.markAsRead('ntf_1', 'usr_sara')).rejects.toThrow(
        ForbiddenException,
      );
      expect(mockPrisma.notification.update).not.toHaveBeenCalled();
    });
  });
});
