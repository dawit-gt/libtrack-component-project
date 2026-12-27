import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { BooksService } from './books.service';
import { CreateBookDto } from './dto/create-book.dto';
import { AdjustCopiesDto } from './dto/adjust-copies.dto';

@Controller('books')
export class BooksController {
  constructor(private readonly booksService: BooksService) {}

  @Get()
  @UseGuards(AuthGuard)
  async findAll(
    @Query('search') search?: string,
    @Query('category') category?: string,
  ) {
    return this.booksService.findAll(search, category);
  }

  @Get(':id')
  @UseGuards(AuthGuard)
  async findOne(@Param('id') id: string) {
    return this.booksService.findOne(id);
  }

  @Post()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('LIBRARIAN')
  async create(@Body() dto: CreateBookDto) {
    return this.booksService.create(dto);
  }

  @Patch(':id/copies')
  async adjustCopies(
    @Param('id') id: string,
    @Body() dto: AdjustCopiesDto,
  ) {
    return this.booksService.adjustCopies(id, dto.delta);
  }
}
