import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { BooksService } from './books.service';
import { PrismaService } from '../prisma/prisma.service';

describe('BooksService', () => {
  let service: BooksService;
  let mockPrisma: {
    book: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
      updateMany: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  const originalFetch = global.fetch;

  const sampleBook = {
    id: 'bk_1',
    isbn: '9780132350884',
    title: 'Clean Code: A Handbook of Agile Software Craftsmanship',
    author: 'Robert C. Martin',
    category: 'Software Engineering',
    coverUrl: 'https://covers.openlibrary.org/b/isbn/9780132350884-M.jpg',
    totalCopies: 5,
    availableCopies: 3,
    createdAt: new Date(),
  };

  beforeEach(async () => {
    mockPrisma = {
      book: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn((cb) => cb(mockPrisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BooksService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<BooksService>(BooksService);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  describe('seedBooks', () => {
    it('seeds 6 books including one out-of-stock book', async () => {
      mockPrisma.book.findUnique.mockResolvedValue(null);
      mockPrisma.book.create.mockResolvedValue({});

      await service.seedBooks();

      expect(mockPrisma.book.create).toHaveBeenCalledTimes(6);
      const createdBooks = mockPrisma.book.create.mock.calls.map(
        (call) => call[0].data,
      );
      expect(createdBooks.some((b) => b.availableCopies === 0)).toBe(true);
    });
  });

  describe('findAll', () => {
    it('filters by search (title/author) and category', async () => {
      mockPrisma.book.findMany.mockResolvedValue([sampleBook]);

      const result = await service.findAll('Clean', 'Software Engineering');

      expect(result).toEqual([sampleBook]);
      expect(mockPrisma.book.findMany).toHaveBeenCalledWith({
        where: {
          OR: [
            { title: { contains: 'Clean', mode: 'insensitive' } },
            { author: { contains: 'Clean', mode: 'insensitive' } },
          ],
          category: { equals: 'Software Engineering', mode: 'insensitive' },
        },
        orderBy: { createdAt: 'desc' },
      });
    });
  });

  describe('findOne', () => {
    it('returns the book when found', async () => {
      mockPrisma.book.findUnique.mockResolvedValue(sampleBook);
      await expect(service.findOne('bk_1')).resolves.toEqual(sampleBook);
    });

    it('throws NotFoundException when book does not exist', async () => {
      mockPrisma.book.findUnique.mockResolvedValue(null);
      await expect(service.findOne('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    it('creates book with manual fields without calling Open Library', async () => {
      mockPrisma.book.findUnique.mockResolvedValue(null);
      mockPrisma.book.create.mockResolvedValue(sampleBook);
      global.fetch = jest.fn() as jest.Mock;

      const result = await service.create({
        isbn: '9780132350884',
        title: 'Clean Code',
        author: 'Robert C. Martin',
        category: 'Software Engineering',
        totalCopies: 5,
      });

      expect(global.fetch).not.toHaveBeenCalled();
      expect(result).toEqual(sampleBook);
    });

    it('enriches missing title and author from Open Library API', async () => {
      mockPrisma.book.findUnique.mockResolvedValue(null);
      mockPrisma.book.create.mockImplementation(({ data }) =>
        Promise.resolve({ id: 'bk_new', createdAt: new Date(), ...data }),
      );

      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          'ISBN:9780131103627': {
            title: 'The C Programming Language',
            authors: [{ name: 'Brian W. Kernighan' }, { name: 'Dennis M. Ritchie' }],
            cover: { medium: 'https://covers.openlibrary.org/c.jpg' },
          },
        }),
      }) as jest.Mock;

      const result = await service.create({
        isbn: '9780131103627',
        category: 'Computer Science',
        totalCopies: 3,
      });

      expect(result.title).toBe('The C Programming Language');
      expect(result.author).toBe('Brian W. Kernighan, Dennis M. Ritchie');
      expect(result.availableCopies).toBe(3);
      expect(result.coverUrl).toBe('https://covers.openlibrary.org/c.jpg');
    });

    it('throws 422 UnprocessableEntityException when Open Library fails and fields are missing', async () => {
      mockPrisma.book.findUnique.mockResolvedValue(null);
      global.fetch = jest.fn().mockRejectedValue(new Error('timeout')) as jest.Mock;

      await expect(
        service.create({
          isbn: '0000000000',
          category: 'Computer Science',
          totalCopies: 2,
        }),
      ).rejects.toThrow(UnprocessableEntityException);
    });

    it('throws 409 ConflictException when ISBN already exists', async () => {
      mockPrisma.book.findUnique.mockResolvedValue(sampleBook);

      await expect(
        service.create({
          isbn: '9780132350884',
          title: 'Clean Code',
          author: 'Robert C. Martin',
          category: 'Software Engineering',
          totalCopies: 2,
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('adjustCopies', () => {
    it('atomically decrements availableCopies when enough copies exist', async () => {
      mockPrisma.book.findUnique
        .mockResolvedValueOnce(sampleBook)
        .mockResolvedValueOnce({ ...sampleBook, availableCopies: 2 });
      mockPrisma.book.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.adjustCopies('bk_1', -1);

      expect(mockPrisma.book.updateMany).toHaveBeenCalledWith({
        where: { id: 'bk_1', availableCopies: { gte: 1 } },
        data: { availableCopies: { increment: -1 } },
      });
      expect(result.availableCopies).toBe(2);
    });

    it('throws BadRequestException when decrement would drop below 0', async () => {
      mockPrisma.book.findUnique.mockResolvedValue({
        ...sampleBook,
        availableCopies: 0,
      });
      mockPrisma.book.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.adjustCopies('bk_1', -1)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws BadRequestException when increment would exceed totalCopies', async () => {
      mockPrisma.book.findUnique.mockResolvedValue({
        ...sampleBook,
        availableCopies: 5,
        totalCopies: 5,
      });

      await expect(service.adjustCopies('bk_1', 1)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('atomically increments availableCopies when returning a copy', async () => {
      mockPrisma.book.findUnique
        .mockResolvedValueOnce(sampleBook)
        .mockResolvedValueOnce({ ...sampleBook, availableCopies: 4 });
      mockPrisma.book.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.adjustCopies('bk_1', 1);

      expect(mockPrisma.book.updateMany).toHaveBeenCalledWith({
        where: { id: 'bk_1', availableCopies: { lte: 4 } },
        data: { availableCopies: { increment: 1 } },
      });
      expect(result.availableCopies).toBe(4);
    });

    it('throws NotFoundException when book does not exist', async () => {
      mockPrisma.book.findUnique.mockResolvedValue(null);

      await expect(service.adjustCopies('missing', -1)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
