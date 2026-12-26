import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { EventsModule } from './events/events.module';
import { LoansModule } from './loans/loans.module';
import { HealthController } from './health.controller';

@Module({
  imports: [PrismaModule, EventsModule, LoansModule],
  controllers: [HealthController],
})
export class AppModule {}
