import { createHmac, timingSafeEqual } from 'node:crypto';

const PREFIX = 'sha256=';

/**
 * Checks Meta's X-Hub-Signature-256 header: "sha256=" + hex HMAC-SHA256 of the raw request body,
 * keyed with the app secret. Fails closed when the secret, the body or the header is missing.
 */
export function isValidMetaSignature(rawBody: Buffer | undefined, header: string | undefined, appSecret: string | undefined): boolean {
  if (!appSecret || !rawBody || !header?.startsWith(PREFIX)) return false;

  const expected = createHmac('sha256', appSecret).update(rawBody).digest();
  const received = Buffer.from(header.slice(PREFIX.length), 'hex');
  return received.length === expected.length && timingSafeEqual(received, expected);
}
