import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import * as amqp from 'amqplib';

export const EVENTS_EXCHANGE = 'libtrack.events';

export interface LoanCreatedEvent {
  eventType: 'LoanCreated';
  loanId: string;
  userId: string;
  userEmail: string;
  bookId: string;
  bookTitle: string;
  dueDate: string;
  timestamp: string;
}

export interface LoanReturnedEvent {
  eventType: 'LoanReturned';
  loanId: string;
  userId: string;
  userEmail: string;
  bookId: string;
  bookTitle: string;
  returnedAt: string;
  timestamp: string;
}

export interface LoanOverdueEvent {
  eventType: 'LoanOverdue';
  loanId: string;
  userId: string;
  userEmail: string;
  bookId: string;
  bookTitle: string;
  dueDate: string;
  timestamp: string;
}

export type LoanEvent = LoanCreatedEvent | LoanReturnedEvent | LoanOverdueEvent;

@Injectable()
export class EventsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EventsService.name);
  private connection: Awaited<ReturnType<typeof amqp.connect>> | null = null;
  private channel: amqp.Channel | null = null;

  async onModuleInit() {
    await this.connect();
  }

  async onModuleDestroy() {
    await this.disconnect();
  }

  async connect(): Promise<void> {
    const rabbitUrl = process.env.RABBITMQ_URL;
    if (!rabbitUrl) {
      this.logger.warn('RABBITMQ_URL not set; event publishing disabled');
      return;
    }

    try {
      this.connection = await amqp.connect(rabbitUrl);
      this.connection.on('error', (err) => {
        this.logger.error(`RabbitMQ connection error: ${err.message}`);
        this.channel = null;
        this.connection = null;
      });
      this.connection.on('close', () => {
        this.logger.warn('RabbitMQ connection closed');
        this.channel = null;
        this.connection = null;
      });

      this.channel = await this.connection.createChannel();
      await this.channel.assertExchange(EVENTS_EXCHANGE, 'topic', {
        durable: true,
      });
      this.logger.log(`Connected to RabbitMQ exchange "${EVENTS_EXCHANGE}"`);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to connect to RabbitMQ: ${msg}`);
      this.channel = null;
      this.connection = null;
    }
  }

  async disconnect(): Promise<void> {
    try {
      await this.channel?.close();
      await this.connection?.close();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Error closing RabbitMQ connection: ${msg}`);
    } finally {
      this.channel = null;
      this.connection = null;
    }
  }

  async publish(routingKey: string, payload: LoanEvent): Promise<boolean> {
    try {
      if (!this.channel) {
        await this.connect();
      }
      if (!this.channel) {
        this.logger.warn(
          `Skipping publish for "${routingKey}" (${payload.loanId}): RabbitMQ unavailable`,
        );
        return false;
      }

      const content = Buffer.from(JSON.stringify(payload));
      const published = this.channel.publish(
        EVENTS_EXCHANGE,
        routingKey,
        content,
        {
          persistent: true,
          contentType: 'application/json',
        },
      );

      this.logger.log(`Published event ${payload.eventType} (${routingKey}) for loan ${payload.loanId}`);
      return published;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Failed to publish event ${payload.eventType} (${routingKey}): ${msg}`,
      );
      return false;
    }
  }
}
