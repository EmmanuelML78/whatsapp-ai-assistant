import { Module } from '@nestjs/common';
import { AppointmentsModule } from './appointments/appointments.module.js';
import { ConversationsModule } from './conversations/conversations.module.js';
import { MetricsModule } from './metrics/metrics.module.js';

@Module({
  imports: [ConversationsModule, AppointmentsModule, MetricsModule],
})
export class AppModule {}
