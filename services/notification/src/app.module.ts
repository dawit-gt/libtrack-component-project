import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { NotificationsModule } from './notifications/notifications.module';
import { HealthController } from './health.controller';

@Module({
  imports: [PrismaModule, NotificationsModule],
  controllers: [HealthController],
})
export class AppModule {}
