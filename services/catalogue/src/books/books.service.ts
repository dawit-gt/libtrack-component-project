import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Book, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBookDto } from './dto/create-book.dto';

interface OpenLibraryBookData {
  title?: string;
  authors?: Array<{ name?: string }>;
  cover?: { small?: string; medium?: string; large?: string };
}

const SEED_BOOKS = [
  {
    isbn: '9780132350884',
    title: 'Clean Code: A Handbook of Agile Software Craftsmanship',
    author: 'Robert C. Martin',
    category: 'Software Engineering',
    coverUrl: 'https://covers.openlibrary.org/b/isbn/9780132350884-M.jpg',
    totalCopies: 5,
    availableCopies: 5,
  },
  {
    isbn: '9780262046305',
    title: 'Introduction to Algorithms',
    author: 'Thomas H. Cormen, Charles E. Leiserson, Ronald L. Rivest, Clifford Stein',
    category: 'Computer Science',
    coverUrl: 'https://covers.openlibrary.org/b/isbn/9780262046305-M.jpg',
    totalCopies: 4,
    availableCopies: 2,
  },
  {
    isbn: '9780201616224',
    title: 'The Pragmatic Programmer',
    author: 'Andrew Hunt, David Thomas',
    category: 'Software Engineering',
    coverUrl: 'https://covers.openlibrary.org/b/isbn/9780201616224-M.jpg',
    totalCopies: 3,
    availableCopies: 0, // Intentionally out of stock for testing
  },
  {
    isbn: '9780134092669',
    title: 'Computer Networking: A Top-Down Approach',
    author: 'James F. Kurose, Keith W. Ross',
    category: 'Computer Science',
    coverUrl: 'https://covers.openlibrary.org/b/isbn/9780134092669-M.jpg',
    totalCopies: 6,
    availableCopies: 4,
  },
  {
    isbn: '9780980232776',
    title: 'Introduction to Linear Algebra',
    author: 'Gilbert Strang',
    category: 'Mathematics',
    coverUrl: 'https://covers.openlibrary.org/b/isbn/9780980232776-M.jpg',
    totalCopies: 5,
    availableCopies: 5,
  },
  {
    isbn: '9780073383095',
    title: 'Discrete Mathematics and Its Applications',
    author: 'Kenneth H. Rosen',
    category: 'Mathematics',
    coverUrl: 'https://covers.openlibrary.org/b/isbn/9780073383095-M.jpg',
    totalCopies: 4,
    availableCopies: 3,
  },
];

@Injectable()
export class BooksService implements OnModuleInit {
  private readonly logger = new Logger(BooksService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    await this.seedBooks();
  }

  async seedBooks(): Promise<void> {
    for (const book of SEED_BOOKS) {
      const existing = await this.prisma.book.findUnique({
        where: { isbn: book.isbn },
      });
      if (!existing) {
        await this.prisma.book.create({ data: book });
        this.logger.log(`Seeded book: ${book.title} (${book.isbn})`);
      }
    }
  }

  async findAll(search?: string, category?: string): Promise<Book[]> {
    const where: Prisma.BookWhereInput = {};

    const trimmedSearch = search?.trim();
    if (trimmedSearch) {
      where.OR = [
        { title: { contains: trimmedSearch, mode: 'insensitive' } },
        { author: { contains: trimmedSearch, mode: 'insensitive' } },
      ];
    }

    const trimmedCategory = category?.trim();
    if (trimmedCategory) {
      where.category = { equals: trimmedCategory, mode: 'insensitive' };
    }

    return this.prisma.book.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string): Promise<Book> {
    const book = await this.prisma.book.findUnique({ where: { id } });
    if (!book) {
      throw new NotFoundException(`Book with id "${id}" not found`);
    }
    return book;
  }

  async fetchMetadataFromOpenLibrary(
    isbn: string,
  ): Promise<{ title?: string; author?: string; coverUrl?: string } | null> {
    const normalizedIsbn = encodeURIComponent(isbn.trim());
    const url = `https://openlibrary.org/api/books?bibkeys=ISBN:${normalizedIsbn}&format=json&jscmd=data`;

    try {
      const response = await fetch(url, {
        method: 'GET',
        signal: AbortSignal.timeout(3000),
      });

      if (!response.ok) {
        return null;
      }

      const data = (await response.json()) as Record<string, OpenLibraryBookData>;
      const key = `ISBN:${isbn.trim()}`;
      const entry = data?.[key];

      if (!entry) {
        return null;
      }

      const authorNames = entry.authors
        ?.map((a) => a.name?.trim())
        .filter((n): n is string => Boolean(n));

      return {
        title: entry.title?.trim() || undefined,
        author: authorNames && authorNames.length > 0 ? authorNames.join(', ') : undefined,
        coverUrl:
          entry.cover?.medium || entry.cover?.large || entry.cover?.small || undefined,
      };
    } catch {
      this.logger.warn(`Open Library lookup failed or timed out for ISBN ${isbn}`);
      return null;
    }
  }

  async create(dto: CreateBookDto): Promise<Book> {
    const isbn = dto.isbn.trim();
    const existing = await this.prisma.book.findUnique({ where: { isbn } });
    if (existing) {
      throw new ConflictException(`A book with ISBN "${isbn}" already exists`);
    }

    let title = dto.title?.trim() || undefined;
    let author = dto.author?.trim() || undefined;
    let coverUrl = dto.coverUrl?.trim() || null;

    if (!title || !author) {
      const metadata = await this.fetchMetadataFromOpenLibrary(isbn);
      if (metadata) {
        title = title || metadata.title;
        author = author || metadata.author;
        coverUrl = coverUrl || metadata.coverUrl || null;
      }

      if (!title || !author) {
        throw new UnprocessableEntityException(
          'Could not retrieve book metadata from Open Library for the provided ISBN. Please provide title and author manually.',
        );
      }
    }

    return this.prisma.book.create({
      data: {
        isbn,
        title,
        author,
        category: dto.category.trim(),
        coverUrl,
        totalCopies: dto.totalCopies,
        availableCopies: dto.totalCopies,
      },
    });
  }

  async adjustCopies(id: string, delta: number): Promise<Book> {
    if (!Number.isInteger(delta)) {
      throw new BadRequestException('delta must be an integer');
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.book.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundException(`Book with id "${id}" not found`);
      }

      if (delta === 0) {
        return existing;
      }

      if (delta < 0) {
        const required = Math.abs(delta);
        const updated = await tx.book.updateMany({
          where: {
            id,
            availableCopies: { gte: required },
          },
          data: {
            availableCopies: { increment: delta },
          },
        });

        if (updated.count === 0) {
          throw new BadRequestException(
            'Insufficient available copies for this operation',
          );
        }
      } else {
        const maxAllowed = existing.totalCopies - delta;
        if (maxAllowed < 0 || existing.availableCopies > maxAllowed) {
          throw new BadRequestException(
            'Updated availableCopies would exceed totalCopies',
          );
        }

        const updated = await tx.book.updateMany({
          where: {
            id,
            availableCopies: { lte: maxAllowed },
          },
          data: {
            availableCopies: { increment: delta },
          },
        });

        if (updated.count === 0) {
          throw new BadRequestException(
            'Updated availableCopies would exceed totalCopies',
          );
        }
      }

      const finalBook = await tx.book.findUnique({ where: { id } });
      if (!finalBook) {
        throw new NotFoundException(`Book with id "${id}" not found`);
      }
      return finalBook;
    });
  }
}
