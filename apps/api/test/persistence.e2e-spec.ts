import { createHmac } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { WHATSAPP_CONFIG, type WhatsAppConfig } from '../src/conversations/infrastructure/whatsapp/whatsapp-config.js';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { DatabaseConnection } from '../src/database/database.module.js';
import type { Database } from '../src/database/database.js';
import { createTestDatabase } from '../src/database/testing.js';
import { RUNTIME, type Runtime } from '../src/shared/application/runtime.port.js';
import { ADMIN_TOKEN } from '../src/shared/infrastructure/admin-token.guard.js';

describe('Postgres persistence (e2e)', () => {
  let seq = 0;
  const runtime: Runtime = { now: () => new Date('2026-11-30T13:00:00Z'), nextId: () => `id-${++seq}` };

  async function startApp(db: Database, whatsapp?: WhatsAppConfig): Promise<INestApplication> {
    let builder = Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ADMIN_TOKEN)
      .useValue('test-admin-token')
      .overrideProvider(RUNTIME)
      .useValue(runtime)
      .overrideProvider(DatabaseConnection)
      .useValue(new DatabaseConnection(db));
    if (whatsapp) builder = builder.overrideProvider(WHATSAPP_CONFIG).useValue(whatsapp);
    const moduleRef = await builder.compile();
    const app = moduleRef.createNestApplication({ logger: false, rawBody: true });
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    return app;
  }

  it('keeps conversations and appointments across an app restart', async () => {
    const db = await createTestDatabase();

    const first = await startApp(db);
    await request(first.getHttpServer())
      .post('/simulator/messages')
      .send({ from: '573001112233', text: 'cita 2026-12-01 09:30, mi nombre es Ana Gómez' })
      .expect(200);
    await first.close();

    const second = await startApp(db);
    const appointments = await request(second.getHttpServer()).get('/appointments').set('authorization', 'Bearer test-admin-token').expect(200);
    expect(appointments.body).toEqual([expect.objectContaining({ customerName: 'Ana Gómez', start: '2026-12-01T14:30:00.000Z' })]);

    const conversations = await request(second.getHttpServer()).get('/conversations').set('authorization', 'Bearer test-admin-token').expect(200);
    expect(conversations.body).toEqual([expect.objectContaining({ customerPhone: '573001112233', status: 'bot' })]);
    expect(conversations.body[0].messages).toHaveLength(2);

    // The same slot stays taken after the restart.
    const retry = await request(second.getHttpServer())
      .post('/simulator/messages')
      .send({ from: '573009998877', text: 'cita 2026-12-01 09:30, mi nombre es Luis Pérez' })
      .expect(200);
    expect(retry.body.reply).toContain('no está disponible');
    await second.close();
  });

  it('ignores a WhatsApp redelivery after an app restart', async () => {
    const db = await createTestDatabase();
    const raw = JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [{ id: 'w', changes: [{ field: 'messages', value: { messages: [{ id: 'wamid.R1', from: '573005550000', type: 'text', text: { body: 'Hola' } }] } }] }],
    });
    const signature = `sha256=${createHmac('sha256', 'app-secret').update(raw).digest('hex')}`;
    const deliver = async () => {
      const app = await startApp(db, { verifyToken: 'v', appSecret: 'app-secret', graphVersion: 'v27.0' });
      await request(app.getHttpServer())
        .post('/webhooks/whatsapp')
        .set('content-type', 'application/json')
        .set('x-hub-signature-256', signature)
        .send(raw)
        .expect(200);
      const list = await request(app.getHttpServer()).get('/conversations').set('authorization', 'Bearer test-admin-token').expect(200);
      await app.close();
      return list.body;
    };

    const before = await deliver();
    const after = await deliver();
    expect(before[0].messages).toHaveLength(2);
    expect(after[0].messages).toHaveLength(2);
  });
});
