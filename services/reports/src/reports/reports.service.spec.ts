import { BadRequestException } from '@nestjs/common';
import axios from 'axios';
import * as ExcelJS from 'exceljs';
import { LoanRecord, ReportsService } from './reports.service';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('ReportsService', () => {
  let service: ReportsService;

  const sampleLoans: LoanRecord[] = [
    {
      id: 'ln_1',
      userId: 'usr_1',
      userName: 'Sara Tadesse',
      userEmail: 'student1@libtrack.edu',
      bookId: 'bk_1',
      bookTitle: 'Clean Code',
      bookCategory: 'Software Engineering',
      borrowedAt: '2026-12-01T10:00:00.000Z',
      dueDate: '2026-12-15T10:00:00.000Z',
      returnedAt: null,
      status: 'OVERDUE',
    },
    {
      id: 'ln_2',
      userId: 'usr_2',
      userName: 'Dawit Bekele',
      userEmail: 'student2@libtrack.edu',
      bookId: 'bk_1',
      bookTitle: 'Clean Code',
      bookCategory: 'Software Engineering',
      borrowedAt: '2026-12-10T10:00:00.000Z',
      dueDate: '2026-12-24T10:00:00.000Z',
      returnedAt: '2026-12-18T10:00:00.000Z',
      status: 'RETURNED',
    },
    {
      id: 'ln_3',
      userId: 'usr_1',
      userName: 'Sara Tadesse',
      userEmail: 'student1@libtrack.edu',
      bookId: 'bk_2',
      bookTitle: 'Introduction to Algorithms',
      bookCategory: 'Computer Science',
      borrowedAt: '2026-12-20T10:00:00.000Z',
      dueDate: '2027-01-03T10:00:00.000Z',
      returnedAt: null,
      status: 'BORROWED',
    },
  ];

  beforeEach(() => {
    service = new ReportsService();
    jest.clearAllMocks();
  });

  describe('getLoansReport', () => {
    it('forwards filters and Authorization header and computes summary KPIs', async () => {
      mockedAxios.get.mockResolvedValue({ data: sampleLoans });

      const report = await service.getLoansReport('Bearer lib-token', {
        category: 'Software Engineering',
        fromDate: '2026-12-01',
      });

      expect(mockedAxios.get).toHaveBeenCalledWith(
        expect.stringContaining('/loans'),
        expect.objectContaining({
          headers: { Authorization: 'Bearer lib-token' },
          params: {
            category: 'Software Engineering',
            fromDate: '2026-12-01',
          },
        }),
      );

      expect(report.summary).toEqual({
        totalLoans: 3,
        activeLoans: 1,
        overdueLoans: 1,
        returnedLoans: 1,
        mostBorrowedBooks: [
          { bookTitle: 'Clean Code', count: 2 },
          { bookTitle: 'Introduction to Algorithms', count: 1 },
        ],
      });
      expect(report.loans).toHaveLength(3);
    });
  });

  describe('exportLoansReport', () => {
    it('generates an Excel workbook matching exact filtered row count and data', async () => {
      mockedAxios.get.mockResolvedValue({ data: sampleLoans });

      const exported = await service.exportLoansReport(
        'excel',
        'Bearer lib-token',
        { status: 'OVERDUE' },
      );

      expect(exported.contentType).toBe(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      expect(exported.filename).toBe('libtrack-loans-report.xlsx');

      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(exported.buffer as unknown as ArrayBuffer);
      const sheet = workbook.getWorksheet('LibTrack Loan Report');
      expect(sheet).toBeDefined();

      expect(sheet!.getCell('A1').value).toBe('LibTrack Loan Report');

      // Header row is row 4
      expect(sheet!.getRow(4).values).toEqual([
        undefined,
        'Loan ID',
        'Member Name',
        'Book Title',
        'Category',
        'Borrowed Date',
        'Due Date',
        'Returned Date',
        'Status',
      ]);

      // Data rows start at row 5
      const dataRows: unknown[][] = [];
      for (let r = 5; r <= sheet!.rowCount; r += 1) {
        dataRows.push((sheet!.getRow(r).values as unknown[]).slice(1));
      }

      expect(dataRows).toHaveLength(sampleLoans.length);
      expect(dataRows[0]).toEqual([
        'ln_1',
        'Sara Tadesse',
        'Clean Code',
        'Software Engineering',
        '2026-12-01',
        '2026-12-15',
        '—',
        'OVERDUE',
      ]);
      expect(dataRows[1]).toEqual([
        'ln_2',
        'Dawit Bekele',
        'Clean Code',
        'Software Engineering',
        '2026-12-10',
        '2026-12-24',
        '2026-12-18',
        'RETURNED',
      ]);
      expect(dataRows[2]).toEqual([
        'ln_3',
        'Sara Tadesse',
        'Introduction to Algorithms',
        'Computer Science',
        '2026-12-20',
        '2027-01-03',
        '—',
        'BORROWED',
      ]);
    });

    it('generates a valid PDF buffer', async () => {
      mockedAxios.get.mockResolvedValue({ data: sampleLoans });

      const exported = await service.exportLoansReport('pdf', 'Bearer lib-token');

      expect(exported.contentType).toBe('application/pdf');
      expect(exported.filename).toBe('libtrack-loans-report.pdf');
      expect(exported.buffer.subarray(0, 4).toString('utf8')).toBe('%PDF');
    });

    it('throws BadRequestException for unsupported format', async () => {
      await expect(
        service.exportLoansReport('csv', 'Bearer lib-token'),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
