import { Body, Controller, HttpCode, Module, Post } from '@nestjs/common';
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
import { KEYED_LOCK, type KeyedLock } from '../shared/application/keyed-lock.port.js';
import { AdminAuthModule } from '../shared/infrastructure/admin-token.guard.js';
import { ReplyAsAgent, ReturnToBot } from './application/agent-actions.js';
import { ConversationsController } from './infrastructure/http/conversations.controller.js';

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

@Module({
  imports: [AppointmentsModule, ClinicModule, RuntimeModule, DatabaseModule, AdminAuthModule],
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
    // One lock instance: inbound messages and staff actions on the same customer never interleave.
    { provide: KEYED_LOCK, useClass: InProcessKeyedLock },
    {
      provide: ReplyAsAgent,
      inject: [CONVERSATION_REPOSITORY, MESSAGING, RUNTIME, KEYED_LOCK],
      useFactory: (c: ConversationRepository, m: MessagingPort, r: Runtime, l: KeyedLock) => new ReplyAsAgent(c, m, r, l),
    },
    {
      provide: ReturnToBot,
      inject: [CONVERSATION_REPOSITORY, RUNTIME, KEYED_LOCK],
      useFactory: (c: ConversationRepository, r: Runtime, l: KeyedLock) => new ReturnToBot(c, r, l),
    },
    {
      provide: HandleInboundMessage,
      inject: [CONVERSATION_REPOSITORY, ASSISTANT, MESSAGING, BookAppointment, CLINIC_PROFILE, RUNTIME, KEYED_LOCK],
      useFactory: (
        conversations: ConversationRepository,
        assistant: AssistantPort,
        messaging: MessagingPort,
        book: BookAppointment,
        clinic: ClinicProfile,
        runtime: Runtime,
        lock: KeyedLock,
      ) => new HandleInboundMessage(conversations, assistant, messaging, book, clinic, runtime, lock),
    },
  ],
  exports: [CONVERSATION_REPOSITORY],
})
export class ConversationsModule {}
