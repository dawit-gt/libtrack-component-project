import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthenticatedUser, AuthGuard } from '../auth/auth.guard';
import { Roles, RolesGuard } from '../auth/roles.guard';
import { CreateLoanDto } from './dto/create-loan.dto';
import { LoansService } from './loans.service';

interface RequestWithUser {
  user: AuthenticatedUser;
}

@Controller('loans')
@UseGuards(AuthGuard, RolesGuard)
export class LoansController {
  constructor(private readonly loansService: LoansService) {}

  @Post()
  @Roles('MEMBER')
  @HttpCode(HttpStatus.CREATED)
  async createLoan(
    @Body() dto: CreateLoanDto,
    @Req() req: RequestWithUser,
    @Headers('authorization') authorization: string,
  ) {
    return this.loansService.createLoan(dto.bookId, req.user, authorization);
  }

  @Patch(':id/return')
  @Roles('LIBRARIAN')
  async returnLoan(@Param('id') id: string) {
    return this.loansService.returnLoan(id);
  }

  @Get()
  async findAll(
    @Req() req: RequestWithUser,
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('userId') userId?: string,
  ) {
    return this.loansService.findAll(req.user, {
      status,
      category,
      fromDate,
      toDate,
      userId,
    });
  }

  @Post('check-overdue')
  @Roles('LIBRARIAN')
  @HttpCode(HttpStatus.OK)
  async checkOverdue() {
    return this.loansService.checkOverdue();
  }
}
