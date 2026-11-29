import { z } from 'zod';

const textMessage = z.object({
  id: z.string().min(1),
  from: z.string().min(1),
  type: z.literal('text'),
  text: z.object({ body: z.string() }),
});

const webhookPayload = z.object({
  entry: z.array(
    z.object({
      changes: z.array(z.object({ value: z.object({ messages: z.array(z.unknown()).optional() }) })),
    }),
  ),
});

export interface InboundWhatsAppText {
  id: string;
  from: string;
  text: string;
}

/** Pulls the inbound text messages out of a WhatsApp Cloud API webhook; everything else (statuses, media) is ignored. */
export function extractTextMessages(payload: unknown): InboundWhatsAppText[] {
  const parsed = webhookPayload.safeParse(payload);
  if (!parsed.success) return [];

  return parsed.data.entry
    .flatMap((entry) => entry.changes)
    .flatMap((change) => change.value.messages ?? [])
    .flatMap((message) => {
      const text = textMessage.safeParse(message);
      return text.success && text.data.text.body.trim()
        ? [{ id: text.data.id, from: text.data.from, text: text.data.text.body }]
        : [];
    });
}
