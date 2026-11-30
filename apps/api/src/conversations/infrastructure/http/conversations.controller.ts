import { Body, Controller, Get, HttpCode, Inject, NotFoundException, Param, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { ReplyAsAgent, ReturnToBot } from '../../application/agent-actions.js';
import { CONVERSATION_REPOSITORY, type ConversationRepository } from '../../application/ports/conversation-repository.port.js';
import type { ConversationSnapshot } from '../../domain/conversation.js';
import { AdminTokenGuard } from '../../../shared/infrastructure/admin-token.guard.js';

const agentMessageSchema = z.strictObject({ text: z.string().trim().min(1).max(4096) });
type AgentMessage = z.infer<typeof agentMessageSchema>;

const found = (snapshot: ConversationSnapshot | undefined): ConversationSnapshot => {
  if (!snapshot) throw new NotFoundException('Conversation not found');
  return snapshot;
};

/** Admin API used by the panel: read conversations, answer as staff, give a conversation back to the bot. */
@Controller('conversations')
@UseGuards(AdminTokenGuard)
export class ConversationsController {
  constructor(
    @Inject(CONVERSATION_REPOSITORY) private readonly conversations: ConversationRepository,
    private readonly replyAsAgent: ReplyAsAgent,
    private readonly returnToBot: ReturnToBot,
  ) {}

  @Get()
  async list(): Promise<ConversationSnapshot[]> {
    return (await this.conversations.findAll()).map((c) => c.toSnapshot());
  }

  @Get(':id')
  async findOne(@Param('id') id: string): Promise<ConversationSnapshot> {
    return found((await this.conversations.findById(id))?.toSnapshot());
  }

  @Post(':id/agent-messages')
  @HttpCode(200)
  async reply(@Param('id') id: string, @Body({ schema: agentMessageSchema }) body: AgentMessage): Promise<ConversationSnapshot> {
    return found(await this.replyAsAgent.execute({ conversationId: id, text: body.text }));
  }

  @Post(':id/return-to-bot')
  @HttpCode(200)
  async release(@Param('id') id: string): Promise<ConversationSnapshot> {
    return found(await this.returnToBot.execute(id));
  }
}
