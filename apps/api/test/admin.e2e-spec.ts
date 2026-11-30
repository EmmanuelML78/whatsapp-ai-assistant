import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { MESSAGING, type OutboundMessage } from '../src/conversations/application/ports/messaging.port.js';
import { ADMIN_TOKEN } from '../src/shared/infrastructure/admin-token.guard.js';
import { RUNTIME, type Runtime } from '../src/shared/application/runtime.port.js';

const auth = { authorization: 'Bearer test-admin-token' };

describe('Admin API (e2e)', () => {
  let app: INestApplication;
  let sent: OutboundMessage[];
  let seq = 0;
  const runtime: Runtime = { now: () => new Date('2026-11-30T15:00:00Z'), nextId: () => `id-${++seq}` };

  async function start(adminToken: string | undefined) {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RUNTIME)
      .useValue(runtime)
      .overrideProvider(ADMIN_TOKEN)
      .useValue(adminToken)
      .overrideProvider(MESSAGING)
      .useValue({ send: async (m: OutboundMessage) => void sent.push(m) })
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
  }

  beforeEach(() => {
    seq = 0;
    sent = [];
  });

  afterEach(async () => {
    await app.close();
  });

  it('rejects admin routes without the token, with a wrong token, and when no token is configured', async () => {
    await start('test-admin-token');
    for (const path of ['/conversations', '/appointments', '/metrics', '/conversations/id-1']) {
      await request(app.getHttpServer()).get(path).expect(401);
      await request(app.getHttpServer()).get(path).set({ authorization: 'Bearer wrong' }).expect(401);
    }
    await app.close();

    await start(undefined);
    await request(app.getHttpServer()).get('/conversations').set({ authorization: 'Bearer ' }).expect(401);
    await request(app.getHttpServer()).get('/conversations').set({ authorization: 'Bearer undefined' }).expect(401);
  });

  it('accepts only the exact "Bearer <token>" form on every admin route', async () => {
    await start('test-admin-token');
    const routes: [string, string][] = [
      ['get', '/conversations'],
      ['get', '/conversations/id-1'],
      ['post', '/conversations/id-1/agent-messages'],
      ['post', '/conversations/id-1/return-to-bot'],
      ['get', '/appointments'],
      ['get', '/metrics'],
    ];
    const badHeaders = ['bearer test-admin-token', 'test-admin-token', 'Bearer  test-admin-token', 'Bearer test-admin-tokenX', 'Basic test-admin-token'];
    for (const [method, path] of routes) {
      for (const authorization of badHeaders) {
        await request(app.getHttpServer())[method as 'get' | 'post'](path).set({ authorization }).send({ text: 'Hola' }).expect(401);
      }
    }
  });

  it('lets the owner take over a conversation, reply, and give it back to the bot', async () => {
    await start('test-admin-token');
    const server = () => app.getHttpServer();
    await request(server()).post('/simulator/messages').send({ from: '573001112233', text: 'Hola' }).expect(200);
    sent = [];

    const replied = await request(server())
      .post('/conversations/id-1/agent-messages')
      .set(auth)
      .send({ text: 'Hola, soy Laura de recepción.' })
      .expect(200);
    expect(replied.body).toMatchObject({ id: 'id-1', status: 'human', handoffReason: 'agent_took_over' });
    expect(sent).toEqual([{ to: '573001112233', text: 'Hola, soy Laura de recepción.' }]);

    // While a person owns it, the bot stays silent.
    const silent = await request(server()).post('/simulator/messages').send({ from: '573001112233', text: 'Gracias' }).expect(200);
    expect(silent.body.reply).toBeUndefined();

    const one = await request(server()).get('/conversations/id-1').set(auth).expect(200);
    expect(one.body.messages.map((m: { author: string }) => m.author)).toEqual(['customer', 'bot', 'agent', 'customer']);

    const metrics = await request(server()).get('/metrics').set(auth).expect(200);
    expect(metrics.body).toMatchObject({ conversations: { total: 1, waitingForHuman: 1 }, messages: { agent: 1 } });

    const released = await request(server()).post('/conversations/id-1/return-to-bot').set(auth).expect(200);
    expect(released.body).toMatchObject({ status: 'bot' });
    const answered = await request(server()).post('/simulator/messages').send({ from: '573001112233', text: 'Hola' }).expect(200);
    expect(answered.body.reply).toBeDefined();
  });

  it('answers 404 for an unknown conversation and 400 for an empty reply', async () => {
    await start('test-admin-token');
    await request(app.getHttpServer()).get('/conversations/nope').set(auth).expect(404);
    await request(app.getHttpServer()).post('/conversations/nope/agent-messages').set(auth).send({ text: 'Hola' }).expect(404);
    await request(app.getHttpServer()).post('/conversations/nope/return-to-bot').set(auth).expect(404);
    await request(app.getHttpServer()).post('/conversations/nope/agent-messages').set(auth).send({ text: '  ' }).expect(400);
  });
});
