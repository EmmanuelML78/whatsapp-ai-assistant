import { createHmac } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { RUNTIME, type Runtime } from '../src/shared/application/runtime.port.js';
import { ADMIN_TOKEN } from '../src/shared/infrastructure/admin-token.guard.js';
import { MESSAGING, type OutboundMessage } from '../src/conversations/application/ports/messaging.port.js';
import { WHATSAPP_CONFIG, type WhatsAppConfig } from '../src/conversations/infrastructure/whatsapp/whatsapp-config.js';
import { sampleClinic } from '../src/clinic/sample-clinic.js';

const config: WhatsAppConfig = { verifyToken: 'verify-me', appSecret: 'app-secret', graphVersion: 'v27.0' };

const inbound = (id: string, text: string) =>
  JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'waba',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              messages: [{ id, from: '573001112233', timestamp: '1', type: 'text', text: { body: text } }],
            },
          },
        ],
      },
    ],
  });
const sign = (raw: string) => `sha256=${createHmac('sha256', 'app-secret').update(raw).digest('hex')}`;

describe('WhatsApp webhook (e2e)', () => {
  let app: INestApplication;
  let sent: OutboundMessage[];
  let seq = 0;
  const runtime: Runtime = { now: () => new Date('2026-11-30T13:00:00Z'), nextId: () => `id-${++seq}` };

  const post = (raw: string, signature?: string) => {
    const req = request(app.getHttpServer()).post('/webhooks/whatsapp').set('content-type', 'application/json');
    return (signature ? req.set('x-hub-signature-256', signature) : req).send(raw);
  };

  beforeEach(async () => {
    seq = 0;
    sent = [];
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ADMIN_TOKEN)
      .useValue('test-admin-token')
      .overrideProvider(RUNTIME)
      .useValue(runtime)
      .overrideProvider(WHATSAPP_CONFIG)
      .useValue(config)
      .overrideProvider(MESSAGING)
      .useValue({ send: async (m: OutboundMessage) => void sent.push(m) })
      .compile();
    app = moduleRef.createNestApplication({ logger: false, rawBody: true });
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('answers the verification challenge when the verify token matches', async () => {
    const res = await request(app.getHttpServer())
      .get('/webhooks/whatsapp')
      .query({ 'hub.mode': 'subscribe', 'hub.verify_token': 'verify-me', 'hub.challenge': '1158201444' })
      .expect(200);
    expect(res.text).toBe('1158201444');
  });

  it('rejects the verification challenge with a wrong token', async () => {
    await request(app.getHttpServer())
      .get('/webhooks/whatsapp')
      .query({ 'hub.mode': 'subscribe', 'hub.verify_token': 'nope', 'hub.challenge': '1' })
      .expect(403);
  });

  it('rejects a duplicated challenge and answers rejections as JSON', async () => {
    const res = await request(app.getHttpServer())
      .get('/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=a&hub.challenge=b')
      .expect(403);
    expect(res.headers['content-type']).toMatch(/application\/json/);
  });

  it('rejects a correctly signed body that is not JSON', async () => {
    const raw = inbound('wamid.4', 'Hola');
    await request(app.getHttpServer())
      .post('/webhooks/whatsapp')
      .set('content-type', 'text/plain')
      .set('x-hub-signature-256', sign(raw))
      .send(raw)
      .expect(403);
    expect(sent).toEqual([]);
  });

  it('answers a signed inbound message through WhatsApp', async () => {
    const raw = inbound('wamid.1', '¿Dónde están ubicados?');
    await post(raw, sign(raw)).expect(200);

    expect(sent).toEqual([{ to: '573001112233', text: sampleClinic.faq[1].answer }]);
  });

  it('rejects an unsigned or wrongly signed request without touching conversations', async () => {
    const raw = inbound('wamid.2', 'Hola');
    await post(raw).expect(403);
    await post(raw, sign('{}')).expect(403);

    const list = await request(app.getHttpServer()).get('/conversations').set('authorization', 'Bearer test-admin-token').expect(200);
    expect(list.body).toEqual([]);
    expect(sent).toEqual([]);
  });

  it('processes a redelivered message only once', async () => {
    const raw = inbound('wamid.3', 'Hola');
    await post(raw, sign(raw)).expect(200);
    await post(raw, sign(raw)).expect(200);

    expect(sent).toHaveLength(1);
  });
});
