import { Module } from '@nestjs/common';
import { AppointmentsModule } from './appointments/appointments.module.js';
import { ConversationsModule } from './conversations/conversations.module.js';

@Module({
  imports: [ConversationsModule, AppointmentsModule],
})
export class AppModule {}
