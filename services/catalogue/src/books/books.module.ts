import { Module } from '@nestjs/common';
import { BooksController } from './books.controller';
import { BooksService } from './books.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';

@Module({
  controllers: [BooksController],
  providers: [BooksService, AuthGuard, RolesGuard],
  exports: [BooksService],
})
export class BooksModule {}
