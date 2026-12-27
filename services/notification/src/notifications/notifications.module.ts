import { Module } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { EventsConsumerService } from './events-consumer.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, EventsConsumerService, AuthGuard],
  exports: [NotificationsService],
})
export class NotificationsModule {}
