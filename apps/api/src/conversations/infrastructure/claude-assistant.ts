import type {
  BetaMessage,
  MessageCreateParamsNonStreaming,
  BetaMessageParam,
  BetaTool,
} from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { z } from 'zod';
import type { AssistantDecision, AssistantInput, AssistantPort } from '../application/ports/assistant.port.js';
import type { ClinicProfile } from '../../clinic/clinic-profile.js';
import { formatClinicLocalDateTime, parseClinicLocalDateTime } from '../../clinic/local-time.js';

/** The slice of the Anthropic SDK this adapter uses; `new Anthropic()` satisfies it, tests pass a fake. */
export interface ClaudeMessagesClient {
  beta: { messages: { create(params: MessageCreateParamsNonStreaming): PromiseLike<BetaMessage> } };
}

export interface ClaudeAssistantOptions {
  model: string;
  effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  maxTokens?: number;
}

const TOOLS: BetaTool[] = [
  {
    name: 'book_appointment',
    description:
      'Book an appointment once you have the patient full name and a date and time. The system checks availability and sends the confirmation or alternatives to the patient itself, so do not confirm the booking in text.',
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        customer_name: { type: 'string', description: 'Patient full name as they wrote it.' },
        start_local: { type: 'string', description: 'Start in clinic local time, format "YYYY-MM-DD HH:MM" (24 h).' },
      },
      required: ['customer_name', 'start_local'],
      additionalProperties: false,
    },
  },
  {
    name: 'handoff_to_human',
    description:
      'Hand the conversation to the clinic staff. Use it when the patient asks for a person, or when the answer is not in the clinic information (medical advice, prices or services not listed, complaints).',
    strict: true,
    input_schema: {
      type: 'object',
      properties: { reason: { type: 'string', enum: ['customer_requested_human', 'assistant_unsure'] } },
      required: ['reason'],
      additionalProperties: false,
    },
  },
];

const bookInput = z.object({ customer_name: z.string().trim().min(1), start_local: z.string() });
const handoffInput = z.object({ reason: z.enum(['customer_requested_human', 'assistant_unsure']) });

const UNSURE: AssistantDecision = { kind: 'handoff', reason: 'assistant_unsure' };

function systemPrompt(clinic: ClinicProfile): string {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const hours = days
    .map((day, index) => {
      const h = clinic.schedule.weeklyHours[index];
      return `- ${day}: ${h ? `${h.open}-${h.close}` : 'closed'}`;
    })
    .join('\n');
  const faq = clinic.faq.map((f) => `Q: ${f.question}\nA: ${f.answer}`).join('\n\n');

  return `You are the WhatsApp assistant of ${clinic.name}. You talk with patients in the language of the clinic (${clinic.locale}) unless the patient writes in another language.

What you can do:
1. Answer questions using only the clinic information below.
2. Book appointments with the book_appointment tool. Slots last ${clinic.schedule.slotMinutes} minutes and start on the hour or half hour, inside business hours, never in the past. Ask for whatever is missing (full name, date, time) before calling the tool. Resolve relative dates ("mañana", "el lunes") from the current local time you are given.
3. Hand the conversation to a person with the handoff_to_human tool when the patient asks for one or when the answer is not in the clinic information. Do not guess prices, services, or medical advice.

Write short, friendly messages suited to WhatsApp: plain text, no Markdown headings or tables.

<clinic>
Name: ${clinic.name}
Address: ${clinic.address}
Time zone: ${clinic.timeZone}
Services: ${clinic.services.join(', ')}
Business hours (local time):
${hours}

Frequently asked questions:
${faq}
</clinic>`;
}

function toMessages(input: AssistantInput): BetaMessageParam[] {
  const messages: BetaMessageParam[] = input.history.map((m) => ({
    role: m.author === 'customer' ? 'user' : 'assistant',
    content: m.text,
  }));
  const firstUser = messages.findIndex((m) => m.role === 'user');
  const conversation = firstUser === -1 ? [] : messages.slice(firstUser);
  return [
    ...conversation,
    // Volatile context goes after the cached prefix, as a mid-conversation system message.
    {
      role: 'system',
      content: `Current clinic local time: ${formatClinicLocalDateTime(input.now, input.clinic.schedule.utcOffsetMinutes)}.`,
    },
  ];
}

/**
 * Assistant backed by the Claude API. Claude only decides: a text answer becomes a reply,
 * a tool call becomes a booking or a handoff. The use case validates and applies the decision.
 */
export class ClaudeAssistant implements AssistantPort {
  constructor(
    readonly client: ClaudeMessagesClient,
    private readonly options: ClaudeAssistantOptions,
  ) {}

  async decide(input: AssistantInput): Promise<AssistantDecision> {
    const response = await this.client.beta.messages.create({
      model: this.options.model,
      max_tokens: this.options.maxTokens ?? 4096,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: this.options.effort ?? 'low' },
      system: [{ type: 'text', text: systemPrompt(input.clinic), cache_control: { type: 'ephemeral' } }],
      tools: TOOLS,
      messages: toMessages(input),
    });

    if (response.stop_reason === 'refusal') return UNSURE;
    if (response.stop_reason === 'max_tokens') throw new Error('Claude response was cut off (max_tokens)');

    const toolUse = response.content.find((block) => block.type === 'tool_use');
    if (toolUse?.type === 'tool_use') return this.fromToolCall(toolUse.name, toolUse.input, input.clinic);

    const text = response.content
      .flatMap((block) => (block.type === 'text' ? [block.text] : []))
      .join('\n')
      .trim();
    return text ? { kind: 'reply', text } : UNSURE;
  }

  private fromToolCall(name: string, rawInput: unknown, clinic: ClinicProfile): AssistantDecision {
    if (name === 'book_appointment') {
      const parsed = bookInput.safeParse(rawInput);
      if (!parsed.success) return UNSURE;
      const start = parseClinicLocalDateTime(parsed.data.start_local, clinic.schedule.utcOffsetMinutes);
      return start ? { kind: 'book_appointment', customerName: parsed.data.customer_name, start } : UNSURE;
    }
    if (name === 'handoff_to_human') {
      const parsed = handoffInput.safeParse(rawInput);
      return parsed.success ? { kind: 'handoff', reason: parsed.data.reason } : UNSURE;
    }
    return UNSURE;
  }
}
