import {
  type CanActivate,
  Controller,
  type ExecutionContext,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  Inject,
  Injectable,
  Logger,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { HandleInboundMessage } from '../../application/handle-inbound-message.js';
import { isValidMetaSignature } from './meta-signature.js';
import { WHATSAPP_CONFIG, type WhatsAppConfig } from './whatsapp-config.js';
import { extractTextMessages } from './whatsapp-payload.js';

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

/** Remembers recent WhatsApp message ids, because Meta redelivers webhooks it thinks were not received. */
export class RecentMessageIds {
  private readonly ids = new Set<string>();

  constructor(private readonly capacity = 10_000) {}

  /** Returns true the first time an id is seen. */
  add(id: string): boolean {
    if (this.ids.has(id)) return false;
    this.ids.add(id);
    if (this.ids.size > this.capacity) this.ids.delete(this.ids.values().next().value!);
    return true;
  }
}

@Controller('webhooks/whatsapp')
export class WhatsAppWebhookController {
  private readonly logger = new Logger(WhatsAppWebhookController.name);
  private readonly seen = new RecentMessageIds();

  constructor(
    private readonly handleInbound: HandleInboundMessage,
    @Inject(WHATSAPP_CONFIG) private readonly config: WhatsAppConfig,
  ) {}

  /** Meta's subscription check: echo hub.challenge when hub.verify_token matches ours. */
  @Get()
  @Header('content-type', 'text/plain')
  verify(
    @Query('hub.mode') mode: string | undefined,
    @Query('hub.verify_token') token: string | undefined,
    @Query('hub.challenge') challenge: string | undefined,
  ): string {
    if (mode !== 'subscribe' || !this.config.verifyToken || token !== this.config.verifyToken || !challenge) {
      throw new ForbiddenException('Webhook verification failed');
    }
    return challenge;
  }

  @Post()
  @HttpCode(200)
  @UseGuards(MetaSignatureGuard)
  async receive(@Req() req: Request): Promise<void> {
    for (const message of extractTextMessages(req.body)) {
      if (!this.seen.add(message.id)) continue;
      try {
        await this.handleInbound.execute({ from: message.from, text: message.text });
      } catch (error) {
        // Answer 200 anyway: a retry would hit the same failure, and Meta keeps retrying for days.
        this.logger.error(`Failed to handle WhatsApp message ${message.id}`, error instanceof Error ? error.stack : undefined);
      }
    }
  }
}
