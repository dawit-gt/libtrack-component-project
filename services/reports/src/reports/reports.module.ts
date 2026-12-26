import { Module } from '@nestjs/common';
import { LibrarianAuthGuard } from '../auth/librarian-auth.guard';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  controllers: [ReportsController],
  providers: [ReportsService, LibrarianAuthGuard],
  exports: [ReportsService],
})
export class ReportsModule {}
