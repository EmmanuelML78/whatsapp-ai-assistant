import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { DatabaseConnection } from '../src/database/database.module.js';
import type { Database } from '../src/database/database.js';
import { createTestDatabase } from '../src/database/testing.js';
import { RUNTIME, type Runtime } from '../src/shared/application/runtime.port.js';

describe('Postgres persistence (e2e)', () => {
  let seq = 0;
  const runtime: Runtime = { now: () => new Date('2026-11-30T13:00:00Z'), nextId: () => `id-${++seq}` };

  async function startApp(db: Database): Promise<INestApplication> {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(RUNTIME)
      .useValue(runtime)
      .overrideProvider(DatabaseConnection)
      .useValue(new DatabaseConnection(db))
      .compile();
    const app = moduleRef.createNestApplication({ logger: false });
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
    const appointments = await request(second.getHttpServer()).get('/appointments').expect(200);
    expect(appointments.body).toEqual([expect.objectContaining({ customerName: 'Ana Gómez', start: '2026-12-01T14:30:00.000Z' })]);

    const conversations = await request(second.getHttpServer()).get('/conversations').expect(200);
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
});
