import { describe, expect, it } from 'vitest';
import { createSessionValue, isValidSessionValue, passwordMatches } from './session-token';

const secret = 'admin-token-123';
const now = new Date('2026-11-30T15:00:00Z');

describe('session token', () => {
  it('accepts a value it issued until it expires', () => {
    const value = createSessionValue(secret, now);
    expect(isValidSessionValue(value, secret, new Date('2026-11-30T20:00:00Z'))).toBe(true);
    expect(isValidSessionValue(value, secret, new Date('2026-12-01T04:00:00Z'))).toBe(false);
  });

  it('rejects a value signed with another secret, a tampered expiry, garbage and missing input', () => {
    const value = createSessionValue(secret, now);
    const [, signature] = value.split('.');
    expect(isValidSessionValue(value, 'other-secret', now)).toBe(false);
    expect(isValidSessionValue(`9999999999999.${signature}`, secret, now)).toBe(false);
    expect(isValidSessionValue('garbage', secret, now)).toBe(false);
    expect(isValidSessionValue(undefined, secret, now)).toBe(false);
    expect(isValidSessionValue(value, undefined, now)).toBe(false);
  });
});

describe('passwordMatches', () => {
  it('compares the panel password exactly and fails closed when none is configured', () => {
    expect(passwordMatches('sonrisa-2026', 'sonrisa-2026')).toBe(true);
    expect(passwordMatches('sonrisa-2025', 'sonrisa-2026')).toBe(false);
    expect(passwordMatches('', '')).toBe(false);
    expect(passwordMatches('x', undefined)).toBe(false);
  });
});
