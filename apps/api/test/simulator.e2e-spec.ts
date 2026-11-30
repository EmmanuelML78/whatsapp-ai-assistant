import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { RUNTIME, type Runtime } from '../src/shared/application/runtime.port.js';
import { ADMIN_TOKEN } from '../src/shared/infrastructure/admin-token.guard.js';
import { sampleClinic } from '../src/clinic/sample-clinic.js';

describe('Simulator (e2e)', () => {
  let app: INestApplication;
  let seq = 0;
  const fixedRuntime: Runtime = { now: () => new Date('2026-11-30T13:00:00Z'), nextId: () => `id-${++seq}` };

  beforeEach(async () => {
    seq = 0;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ADMIN_TOKEN)
      .useValue('test-admin-token')
      .overrideProvider(RUNTIME)
      .useValue(fixedRuntime)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('answers a customer message and exposes the conversation', async () => {
    const reply = await request(app.getHttpServer())
      .post('/simulator/messages')
      .send({ from: '573001112233', text: '¿Dónde están ubicados?' })
      .expect(200);

    expect(reply.body).toEqual({ conversationId: 'id-1', status: 'bot', reply: sampleClinic.faq[1].answer });

    const list = await request(app.getHttpServer()).get('/conversations').set('authorization', 'Bearer test-admin-token').expect(200);
    expect(list.body).toEqual([
      expect.objectContaining({
        id: 'id-1',
        customerPhone: '573001112233',
        status: 'bot',
        messages: [
          { author: 'customer', text: '¿Dónde están ubicados?', at: '2026-11-30T13:00:00.000Z' },
          { author: 'bot', text: sampleClinic.faq[1].answer, at: '2026-11-30T13:00:00.000Z' },
        ],
      }),
    ]);
  });

  it('books an appointment and lists it', async () => {
    await request(app.getHttpServer())
      .post('/simulator/messages')
      .send({ from: '573001112233', text: 'cita 2026-12-01 09:30, mi nombre es Ana Gómez' })
      .expect(200);

    const appointments = await request(app.getHttpServer()).get('/appointments').set('authorization', 'Bearer test-admin-token').expect(200);
    expect(appointments.body).toEqual([
      expect.objectContaining({ customerName: 'Ana Gómez', start: '2026-12-01T14:30:00.000Z' }),
    ]);
  });

  it('rejects an invalid body with 400', async () => {
    await request(app.getHttpServer()).post('/simulator/messages').send({ from: '', text: 42 }).expect(400);
  });
});
