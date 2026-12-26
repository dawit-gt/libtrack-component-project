import {
  Controller,
  Get,
  Headers,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { LibrarianAuthGuard } from '../auth/librarian-auth.guard';
import { ReportsService } from './reports.service';

@Controller('reports')
@UseGuards(LibrarianAuthGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('loans')
  async getLoansReport(
    @Headers('authorization') authorization: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('status') status?: string,
    @Query('category') category?: string,
  ) {
    return this.reportsService.getLoansReport(authorization, {
      fromDate,
      toDate,
      status,
      category,
    });
  }

  @Get('loans/export')
  async exportLoansReport(
    @Headers('authorization') authorization: string,
    @Query('format') format: string,
    @Res() res: Response,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('status') status?: string,
    @Query('category') category?: string,
  ) {
    const result = await this.reportsService.exportLoansReport(
      format,
      authorization,
      { fromDate, toDate, status, category },
    );

    res.set({
      'Content-Type': result.contentType,
      'Content-Disposition': `attachment; filename="${result.filename}"`,
      'Content-Length': result.buffer.length,
    });

    res.end(result.buffer);
  }
}
