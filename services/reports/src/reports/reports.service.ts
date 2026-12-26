import {
  BadGatewayException,
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import axios from 'axios';
import * as ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

export interface LoanRecord {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  bookId: string;
  bookTitle: string;
  bookCategory: string;
  borrowedAt: string;
  dueDate: string;
  returnedAt?: string | null;
  status: 'BORROWED' | 'RETURNED' | 'OVERDUE';
}

export interface ReportFilters {
  fromDate?: string;
  toDate?: string;
  status?: string;
  category?: string;
}

export interface LoanReportSummary {
  totalLoans: number;
  activeLoans: number;
  overdueLoans: number;
  returnedLoans: number;
  mostBorrowedBooks: Array<{ bookTitle: string; count: number }>;
}

export interface LoanReportResponse {
  summary: LoanReportSummary;
  loans: LoanRecord[];
}

export const REPORT_COLUMNS = [
  'Loan ID',
  'Member Name',
  'Book Title',
  'Category',
  'Borrowed Date',
  'Due Date',
  'Returned Date',
  'Status',
];

@Injectable()
export class ReportsService {
  private formatDate(value?: string | null): string {
    if (!value) {
      return '—';
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      return String(value);
    }
    return parsed.toISOString().slice(0, 10);
  }

  async fetchLoans(
    authorizationHeader: string,
    filters: ReportFilters = {},
  ): Promise<LoanRecord[]> {
    const borrowingUrl =
      process.env.BORROWING_SERVICE_URL || 'http://localhost:3003';

    const params: Record<string, string> = {};
    if (filters.fromDate?.trim()) params.fromDate = filters.fromDate.trim();
    if (filters.toDate?.trim()) params.toDate = filters.toDate.trim();
    if (filters.status?.trim()) params.status = filters.status.trim();
    if (filters.category?.trim()) params.category = filters.category.trim();

    try {
      const response = await axios.get<LoanRecord[]>(`${borrowingUrl}/loans`, {
        headers: { Authorization: authorizationHeader },
        params,
        timeout: 10000,
      });
      return Array.isArray(response.data) ? response.data : [];
    } catch {
      throw new BadGatewayException(
        'Failed to fetch loan records from borrowing service',
      );
    }
  }

  buildSummary(loans: LoanRecord[]): LoanReportSummary {
    let activeLoans = 0;
    let overdueLoans = 0;
    let returnedLoans = 0;
    const bookCounts = new Map<string, number>();

    for (const loan of loans) {
      if (loan.status === 'BORROWED') activeLoans += 1;
      else if (loan.status === 'OVERDUE') overdueLoans += 1;
      else if (loan.status === 'RETURNED') returnedLoans += 1;

      const title = loan.bookTitle || 'Unknown';
      bookCounts.set(title, (bookCounts.get(title) || 0) + 1);
    }

    const mostBorrowedBooks = Array.from(bookCounts.entries())
      .map(([bookTitle, count]) => ({ bookTitle, count }))
      .sort((a, b) => b.count - a.count || a.bookTitle.localeCompare(b.bookTitle))
      .slice(0, 10);

    return {
      totalLoans: loans.length,
      activeLoans,
      overdueLoans,
      returnedLoans,
      mostBorrowedBooks,
    };
  }

  async getLoansReport(
    authorizationHeader: string,
    filters: ReportFilters = {},
  ): Promise<LoanReportResponse> {
    const loans = await this.fetchLoans(authorizationHeader, filters);
    return {
      summary: this.buildSummary(loans),
      loans,
    };
  }

  private buildFilterDescription(filters: ReportFilters): string {
    const parts: string[] = [];
    if (filters.fromDate) parts.push(`From: ${filters.fromDate}`);
    if (filters.toDate) parts.push(`To: ${filters.toDate}`);
    if (filters.status) parts.push(`Status: ${filters.status}`);
    if (filters.category) parts.push(`Category: ${filters.category}`);
    return parts.length > 0 ? parts.join(' | ') : 'All Loans (no filters)';
  }

  async generateExcelBuffer(
    loans: LoanRecord[],
    filters: ReportFilters = {},
  ): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'LibTrack';
    workbook.created = new Date();
    workbook.title = 'LibTrack Loan Report';

    const sheet = workbook.addWorksheet('LibTrack Loan Report');

    // Title Row
    sheet.mergeCells('A1:H1');
    const titleCell = sheet.getCell('A1');
    titleCell.value = 'LibTrack Loan Report';
    titleCell.font = { size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
    titleCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E3A8A' },
    };
    titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
    sheet.getRow(1).height = 30;

    // Filter summary row
    sheet.mergeCells('A2:H2');
    const filterCell = sheet.getCell('A2');
    filterCell.value = `Filters: ${this.buildFilterDescription(filters)}   |   Generated: ${new Date().toISOString().slice(0, 10)}   |   Total Rows: ${loans.length}`;
    filterCell.font = { size: 10, italic: true, color: { argb: 'FF334155' } };
    filterCell.alignment = { vertical: 'middle', horizontal: 'left' };
    sheet.getRow(2).height = 20;

    // Blank spacer row
    sheet.addRow([]);

    // Header Row (Row 4)
    const headerRow = sheet.addRow(REPORT_COLUMNS);
    headerRow.height = 22;
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF2563EB' },
      };
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    });

    // Data rows (Row 5+)
    for (let i = 0; i < loans.length; i += 1) {
      const loan = loans[i];
      const row = sheet.addRow([
        loan.id,
        loan.userName,
        loan.bookTitle,
        loan.bookCategory,
        this.formatDate(loan.borrowedAt),
        this.formatDate(loan.dueDate),
        this.formatDate(loan.returnedAt),
        loan.status,
      ]);

      row.eachCell((cell) => {
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        };
        if (i % 2 === 1) {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFF8FAFC' },
          };
        }
      });
    }

    // Set sensible column widths
    const widths = [18, 22, 34, 22, 15, 15, 15, 14];
    widths.forEach((width, idx) => {
      sheet.getColumn(idx + 1).width = width;
    });

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(arrayBuffer);
  }

  async generatePdfBuffer(
    loans: LoanRecord[],
    filters: ReportFilters = {},
  ): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        layout: 'landscape',
        margin: 36,
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header
      doc
        .font('Helvetica-Bold')
        .fontSize(18)
        .fillColor('#1E3A8A')
        .text('LibTrack Loan Report', { align: 'left' });

      doc
        .moveDown(0.3)
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#475569')
        .text(`Filters: ${this.buildFilterDescription(filters)}`)
        .text(
          `Generated: ${new Date().toISOString().slice(0, 10)}   |   Total Loans: ${loans.length}`,
        );

      doc.moveDown(0.8);

      const startX = doc.page.margins.left;
      const colWidths = [72, 95, 170, 100, 74, 74, 74, 65];
      const totalWidth = colWidths.reduce((sum, w) => sum + w, 0);
      const rowHeight = 20;

      const drawHeader = (yPos: number) => {
        doc.rect(startX, yPos, totalWidth, rowHeight).fill('#1E3A8A');
        let x = startX;
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF');
        REPORT_COLUMNS.forEach((header, idx) => {
          doc.text(header, x + 4, yPos + 6, {
            width: colWidths[idx] - 8,
            ellipsis: true,
            lineBreak: false,
          });
          x += colWidths[idx];
        });
      };

      let y = doc.y;
      drawHeader(y);
      y += rowHeight;

      if (loans.length === 0) {
        doc
          .font('Helvetica-Oblique')
          .fontSize(9)
          .fillColor('#64748B')
          .text('No loan records match the selected filters.', startX, y + 10);
      } else {
        loans.forEach((loan, idx) => {
          if (y + rowHeight > doc.page.height - doc.page.margins.bottom) {
            doc.addPage();
            y = doc.page.margins.top;
            drawHeader(y);
            y += rowHeight;
          }

          if (idx % 2 === 1) {
            doc.rect(startX, y, totalWidth, rowHeight).fill('#F1F5F9');
          }

          const values = [
            loan.id,
            loan.userName,
            loan.bookTitle,
            loan.bookCategory,
            this.formatDate(loan.borrowedAt),
            this.formatDate(loan.dueDate),
            this.formatDate(loan.returnedAt),
            loan.status,
          ];

          let x = startX;
          doc.font('Helvetica').fontSize(8).fillColor('#0F172A');
          values.forEach((value, colIdx) => {
            doc.text(String(value ?? ''), x + 4, y + 6, {
              width: colWidths[colIdx] - 8,
              ellipsis: true,
              lineBreak: false,
            });
            x += colWidths[colIdx];
          });

          doc
            .moveTo(startX, y + rowHeight)
            .lineTo(startX + totalWidth, y + rowHeight)
            .strokeColor('#CBD5E1')
            .lineWidth(0.5)
            .stroke();

          y += rowHeight;
        });
      }

      doc.end();
    });
  }

  async exportLoansReport(
    format: string,
    authorizationHeader: string,
    filters: ReportFilters = {},
  ): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
    const normalized = format?.trim().toLowerCase();
    if (normalized !== 'excel' && normalized !== 'pdf') {
      throw new BadRequestException(
        'Invalid or missing format parameter. Expected "excel" or "pdf".',
      );
    }

    const loans = await this.fetchLoans(authorizationHeader, filters);

    if (normalized === 'excel') {
      const buffer = await this.generateExcelBuffer(loans, filters);
      return {
        buffer,
        contentType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: 'libtrack-loans-report.xlsx',
      };
    }

    const buffer = await this.generatePdfBuffer(loans, filters);
    return {
      buffer,
      contentType: 'application/pdf',
      filename: 'libtrack-loans-report.pdf',
    };
  }
}
