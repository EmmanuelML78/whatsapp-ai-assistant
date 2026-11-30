import { createHmac, timingSafeEqual } from 'node:crypto';

/** How long a panel sign-in lasts: one front-desk shift. */
export const SESSION_HOURS = 12;

const sign = (expiresAt: string, secret: string) => createHmac('sha256', secret).update(`panel-session:${expiresAt}`).digest('hex');

const equal = (a: string, b: string) => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

/** "<expiresAtMs>.<hmac>": stateless, and every session ends when the secret changes. */
export function createSessionValue(secret: string, now: Date = new Date()): string {
  const expiresAt = String(now.getTime() + SESSION_HOURS * 3_600_000);
  return `${expiresAt}.${sign(expiresAt, secret)}`;
}

export function isValidSessionValue(value: string | undefined, secret: string | undefined, now: Date = new Date()): boolean {
  if (!value || !secret) return false;
  const [expiresAt, signature, ...rest] = value.split('.');
  if (rest.length || !/^\d+$/.test(expiresAt ?? '') || !signature) return false;
  if (!equal(signature, sign(expiresAt, secret))) return false;
  return Number(expiresAt) > now.getTime();
}

export function passwordMatches(presented: string, expected: string | undefined): boolean {
  return !!expected && !!presented && equal(presented, expected);
}
