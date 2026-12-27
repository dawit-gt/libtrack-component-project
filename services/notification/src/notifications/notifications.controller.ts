import {
  Controller,
  Get,
  Param,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthenticatedUser, AuthGuard } from '../auth/auth.guard';
import { NotificationsService } from './notifications.service';

interface RequestWithUser {
  user: AuthenticatedUser;
}

@Controller('notifications')
@UseGuards(AuthGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  async findMine(@Req() req: RequestWithUser) {
    return this.notificationsService.findByUser(req.user.id);
  }

  @Patch(':id/read')
  async markAsRead(@Param('id') id: string, @Req() req: RequestWithUser) {
    return this.notificationsService.markAsRead(id, req.user.id);
  }
}
