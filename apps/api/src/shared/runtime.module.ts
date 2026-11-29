import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { RUNTIME, type Runtime } from './application/runtime.port.js';

const systemRuntime: Runtime = { now: () => new Date(), nextId: () => randomUUID() };

@Module({
  providers: [{ provide: RUNTIME, useValue: systemRuntime }],
  exports: [RUNTIME],
})
export class RuntimeModule {}
