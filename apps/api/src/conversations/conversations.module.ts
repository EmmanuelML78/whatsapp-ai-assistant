import { Body, Controller, Get, HttpCode, Inject, Module, Post } from '@nestjs/common';
import { z } from 'zod';
import { HandleInboundMessage } from './application/handle-inbound-message.js';
import { ASSISTANT, type AssistantPort } from './application/ports/assistant.port.js';
import { CONVERSATION_REPOSITORY, type ConversationRepository } from './application/ports/conversation-repository.port.js';
import { MESSAGING, type MessagingPort } from './application/ports/messaging.port.js';
import { createMessaging } from './infrastructure/messaging.factory.js';
import { WHATSAPP_CONFIG, loadWhatsAppConfig, type WhatsAppConfig } from './infrastructure/whatsapp/whatsapp-config.js';
import { MetaSignatureGuard, WhatsAppWebhookController } from './infrastructure/whatsapp/whatsapp-webhook.controller.js';
import { InMemoryConversationRepository } from './infrastructure/in-memory-conversation.repository.js';
import { PostgresConversationRepository } from './infrastructure/postgres/postgres-conversation.repository.js';
import { PostgresProcessedMessages } from './infrastructure/postgres/postgres-processed-messages.js';
import { InMemoryProcessedMessages, PROCESSED_MESSAGES } from './infrastructure/whatsapp/processed-messages.js';
import { DatabaseConnection, DatabaseModule } from '../database/database.module.js';
import { createAssistant } from './infrastructure/assistant.factory.js';
import { AppointmentsModule } from '../appointments/appointments.module.js';
import { BookAppointment } from '../appointments/application/book-appointment.js';
import { CLINIC_PROFILE, ClinicModule } from '../clinic/clinic.module.js';
import type { ClinicProfile } from '../clinic/clinic-profile.js';
import { RuntimeModule } from '../shared/runtime.module.js';
import { RUNTIME, type Runtime } from '../shared/application/runtime.port.js';
import { InProcessKeyedLock } from '../shared/infrastructure/in-process-keyed-lock.js';

const simulatedMessageSchema = z.strictObject({
  from: z.string().trim().min(5).max(20),
  text: z.string().trim().min(1).max(4096),
});
type SimulatedMessage = z.infer<typeof simulatedMessageSchema>;

/** Lets you chat with the assistant over HTTP, without WhatsApp. */
@Controller('simulator')
export class SimulatorController {
  constructor(private readonly handleInbound: HandleInboundMessage) {}

  @Post('messages')
  @HttpCode(200)
  send(@Body({ schema: simulatedMessageSchema }) body: SimulatedMessage) {
    return this.handleInbound.execute(body);
  }
}

@Controller('conversations')
export class ConversationsController {
  constructor(@Inject(CONVERSATION_REPOSITORY) private readonly conversations: ConversationRepository) {}

  @Get()
  async list() {
    return (await this.conversations.findAll()).map((c) => c.toSnapshot());
  }
}

@Module({
  imports: [AppointmentsModule, ClinicModule, RuntimeModule, DatabaseModule],
  controllers: [SimulatorController, ConversationsController, WhatsAppWebhookController],
  providers: [
    {
      provide: CONVERSATION_REPOSITORY,
      inject: [DatabaseConnection],
      useFactory: ({ db }: DatabaseConnection): ConversationRepository =>
        db ? new PostgresConversationRepository(db) : new InMemoryConversationRepository(),
    },
    {
      provide: PROCESSED_MESSAGES,
      inject: [DatabaseConnection],
      useFactory: ({ db }: DatabaseConnection) => (db ? new PostgresProcessedMessages(db) : new InMemoryProcessedMessages()),
    },
    { provide: ASSISTANT, useFactory: () => createAssistant(process.env) },
    { provide: WHATSAPP_CONFIG, useFactory: () => loadWhatsAppConfig(process.env) },
    {
      provide: MESSAGING,
      inject: [WHATSAPP_CONFIG],
      useFactory: (whatsapp: WhatsAppConfig) => createMessaging(process.env, whatsapp),
    },
    MetaSignatureGuard,
    {
      provide: HandleInboundMessage,
      inject: [CONVERSATION_REPOSITORY, ASSISTANT, MESSAGING, BookAppointment, CLINIC_PROFILE, RUNTIME],
      useFactory: (
        conversations: ConversationRepository,
        assistant: AssistantPort,
        messaging: MessagingPort,
        book: BookAppointment,
        clinic: ClinicProfile,
        runtime: Runtime,
      ) => new HandleInboundMessage(conversations, assistant, messaging, book, clinic, runtime, new InProcessKeyedLock()),
    },
  ],
})
export class ConversationsModule {}
