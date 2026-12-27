import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import * as amqp from 'amqplib';
import {
  LoanEventPayload,
  NotificationsService,
} from './notifications.service';

export const EVENTS_EXCHANGE = 'libtrack.events';
export const NOTIFICATION_QUEUE = 'notification.loan.events';
export const ROUTING_KEYS = ['loan.created', 'loan.returned', 'loan.overdue'];
const RETRY_DELAY_MS = 5000;

@Injectable()
export class EventsConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EventsConsumerService.name);
  private connection: Awaited<ReturnType<typeof amqp.connect>> | null = null;
  private channel: amqp.Channel | null = null;
  private retryTimer: NodeJS.Timeout | null = null;
  private isShuttingDown = false;

  constructor(private readonly notificationsService: NotificationsService) {}

  async onModuleInit() {
    this.connectAndConsume().catch((err) => {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Initial RabbitMQ consumer startup failed: ${msg}`);
    });
  }

  async onModuleDestroy() {
    this.isShuttingDown = true;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    try {
      await this.channel?.close();
      await this.connection?.close();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Error closing RabbitMQ consumer connection: ${msg}`);
    } finally {
      this.channel = null;
      this.connection = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.isShuttingDown || this.retryTimer) {
      return;
    }
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.connectAndConsume().catch(() => {
        // Error already logged inside connectAndConsume
      });
    }, RETRY_DELAY_MS);
    this.retryTimer.unref?.();
  }

  async connectAndConsume(): Promise<void> {
    const rabbitUrl = process.env.RABBITMQ_URL;
    if (!rabbitUrl) {
      this.logger.warn('RABBITMQ_URL not set; RabbitMQ consumer disabled');
      return;
    }

    try {
      const connection = await amqp.connect(rabbitUrl);
      this.connection = connection;

      connection.on('error', (err) => {
        this.logger.error(`RabbitMQ consumer connection error: ${err.message}`);
      });
      connection.on('close', () => {
        this.logger.warn('RabbitMQ consumer connection closed; scheduling retry');
        this.channel = null;
        this.connection = null;
        this.scheduleReconnect();
      });

      const channel = await connection.createChannel();
      this.channel = channel;

      await channel.assertExchange(EVENTS_EXCHANGE, 'topic', { durable: true });
      await channel.assertQueue(NOTIFICATION_QUEUE, { durable: true });

      for (const routingKey of ROUTING_KEYS) {
        await channel.bindQueue(NOTIFICATION_QUEUE, EVENTS_EXCHANGE, routingKey);
      }

      await channel.consume(NOTIFICATION_QUEUE, async (msg) => {
        if (!msg) {
          return;
        }
        try {
          const payload = JSON.parse(
            msg.content.toString('utf8'),
          ) as LoanEventPayload;
          await this.notificationsService.handleEvent(payload);
          channel.ack(msg);
        } catch (error) {
          const errMsg = error instanceof Error ? error.message : String(error);
          this.logger.error(`Failed processing RabbitMQ message: ${errMsg}`);
          // Reject malformed/poison messages without requeue loop
          channel.nack(msg, false, false);
        }
      });

      this.logger.log(
        `Consuming queue "${NOTIFICATION_QUEUE}" bound to "${EVENTS_EXCHANGE}" (${ROUTING_KEYS.join(', ')})`,
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `RabbitMQ connection failed (${msg}); retrying in ${RETRY_DELAY_MS}ms`,
      );
      this.channel = null;
      this.connection = null;
      this.scheduleReconnect();
    }
  }
}
