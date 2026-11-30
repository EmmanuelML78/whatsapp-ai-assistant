import {
  type CanActivate,
  Controller,
  type ExecutionContext,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  Injectable,
  Logger,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request, Response } from 'express';
import { HandleInboundMessage } from '../../application/handle-inbound-message.js';
import { isValidMetaSignature } from './meta-signature.js';
import { WHATSAPP_CONFIG, type WhatsAppConfig } from './whatsapp-config.js';
import { extractTextMessages } from './whatsapp-payload.js';
import { PROCESSED_MESSAGES, type ProcessedMessages } from './processed-messages.js';

/** Rejects webhook deliveries whose X-Hub-Signature-256 does not match the raw body. */
@Injectable()
export class MetaSignatureGuard implements CanActivate {
  constructor(@Inject(WHATSAPP_CONFIG) private readonly config: WhatsAppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<RawBodyRequest<Request>>();
    if (!isValidMetaSignature(req.rawBody, req.header('x-hub-signature-256'), this.config.appSecret)) {
      throw new ForbiddenException('Invalid webhook signature');
    }
    return true;
  }
}

@Controller('webhooks/whatsapp')
export class WhatsAppWebhookController {
  private readonly logger = new Logger(WhatsAppWebhookController.name);

  constructor(
    private readonly handleInbound: HandleInboundMessage,
    @Inject(WHATSAPP_CONFIG) private readonly config: WhatsAppConfig,
    @Inject(PROCESSED_MESSAGES) private readonly processed: ProcessedMessages,
  ) {}

  /** Meta's subscription check: echo hub.challenge when hub.verify_token matches ours. */
  @Get()
  verify(
    @Query('hub.mode') mode: unknown,
    @Query('hub.verify_token') token: unknown,
    @Query('hub.challenge') challenge: unknown,
    @Res({ passthrough: true }) res: Response,
  ): string {
    // Repeated query keys arrive as arrays; accept only single string values.
    const valid =
      mode === 'subscribe' &&
      !!this.config.verifyToken &&
      token === this.config.verifyToken &&
      typeof challenge === 'string' &&
      challenge.length > 0;
    if (!valid) throw new ForbiddenException('Webhook verification failed');
    res.type('text/plain');
    return challenge;
  }

  @Post()
  @HttpCode(200)
  @UseGuards(MetaSignatureGuard)
  async receive(@Req() req: Request): Promise<void> {
    for (const message of extractTextMessages(req.body)) {
      // Marked before handling: a message that fails is logged, not retried (Meta would redeliver for days).
      if (!(await this.processed.markIfNew(message.id))) continue;
      try {
        await this.handleInbound.execute({ from: message.from, text: message.text });
      } catch (error) {
        // Answer 200 anyway: a retry would hit the same failure, and Meta keeps retrying for days.
        this.logger.error(`Failed to handle WhatsApp message ${message.id}`, error instanceof Error ? error.stack : undefined);
      }
    }
  }
}
