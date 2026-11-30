import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { isValidMetaSignature } from './meta-signature.js';

const secret = 'app-secret';
const body = Buffer.from('{"object":"whatsapp_business_account"}');
const sign = (raw: Buffer, key = secret) => `sha256=${createHmac('sha256', key).update(raw).digest('hex')}`;

describe('isValidMetaSignature', () => {
  it('accepts the HMAC-SHA256 of the raw body keyed with the app secret', () => {
    expect(isValidMetaSignature(body, sign(body), secret)).toBe(true);
  });

  it('rejects a signature made with another secret', () => {
    expect(isValidMetaSignature(body, sign(body, 'other'), secret)).toBe(false);
  });

  it('rejects a signature of a different body', () => {
    expect(isValidMetaSignature(Buffer.from('{}'), sign(body), secret)).toBe(false);
  });

  it('rejects a missing header, a missing prefix, a short value and a missing body', () => {
    expect(isValidMetaSignature(body, undefined, secret)).toBe(false);
    expect(isValidMetaSignature(body, sign(body).slice('sha256='.length), secret)).toBe(false);
    expect(isValidMetaSignature(body, 'sha256=abc', secret)).toBe(false);
    expect(isValidMetaSignature(undefined, sign(body), secret)).toBe(false);
  });

  it('rejects a valid digest with trailing junk, an extra digit, a missing digit or non-hex characters', () => {
    const valid = sign(body);
    expect(isValidMetaSignature(body, `${valid}zz`, secret)).toBe(false);
    expect(isValidMetaSignature(body, `${valid}a`, secret)).toBe(false);
    expect(isValidMetaSignature(body, valid.slice(0, -1), secret)).toBe(false);
    expect(isValidMetaSignature(body, `sha256=zz${valid.slice('sha256='.length + 2)}`, secret)).toBe(false);
  });

  it('accepts the uppercase form of a valid digest', () => {
    const hex = sign(body).slice('sha256='.length).toUpperCase();
    expect(isValidMetaSignature(body, `sha256=${hex}`, secret)).toBe(true);
  });

  it('rejects everything when no app secret is configured', () => {
    expect(isValidMetaSignature(body, sign(body, ''), undefined)).toBe(false);
    expect(isValidMetaSignature(body, sign(body, ''), '')).toBe(false);
  });
});
