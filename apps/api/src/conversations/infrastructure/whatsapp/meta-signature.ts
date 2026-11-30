import { createHmac, timingSafeEqual } from 'node:crypto';

const PREFIX = 'sha256=';
const SHA256_HEX = /^[0-9a-f]{64}$/i;

/**
 * Checks Meta's X-Hub-Signature-256 header: "sha256=" + hex HMAC-SHA256 of the raw request body,
 * keyed with the app secret. Fails closed when the secret, the body or the header is missing.
 */
export function isValidMetaSignature(rawBody: Buffer | undefined, header: string | undefined, appSecret: string | undefined): boolean {
  if (!appSecret || !rawBody || !header?.startsWith(PREFIX)) return false;

  // Buffer.from(hex) silently drops invalid trailing characters, so validate the exact shape first.
  const hex = header.slice(PREFIX.length);
  if (!SHA256_HEX.test(hex)) return false;

  const expected = createHmac('sha256', appSecret).update(rawBody).digest();
  return timingSafeEqual(Buffer.from(hex, 'hex'), expected);
}
