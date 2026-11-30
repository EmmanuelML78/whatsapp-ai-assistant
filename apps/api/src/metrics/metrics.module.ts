import { Controller, Get, Module, UseGuards } from '@nestjs/common';
import { GetMetrics, type Metrics } from './application/get-metrics.js';
import { APPOINTMENT_REPOSITORY, type AppointmentRepository } from '../appointments/application/ports/appointment-repository.port.js';
import { AppointmentsModule } from '../appointments/appointments.module.js';
import { CONVERSATION_REPOSITORY, type ConversationRepository } from '../conversations/application/ports/conversation-repository.port.js';
import { ConversationsModule } from '../conversations/conversations.module.js';
import { AdminAuthModule, AdminTokenGuard } from '../shared/infrastructure/admin-token.guard.js';
import { RUNTIME, type Runtime } from '../shared/application/runtime.port.js';
import { RuntimeModule } from '../shared/runtime.module.js';

@Controller('metrics')
@UseGuards(AdminTokenGuard)
export class MetricsController {
  constructor(private readonly getMetrics: GetMetrics) {}

  @Get()
  get(): Promise<Metrics> {
    return this.getMetrics.execute();
  }
}

@Module({
  imports: [ConversationsModule, AppointmentsModule, RuntimeModule, AdminAuthModule],
  controllers: [MetricsController],
  providers: [
    {
      provide: GetMetrics,
      inject: [CONVERSATION_REPOSITORY, APPOINTMENT_REPOSITORY, RUNTIME],
      useFactory: (c: ConversationRepository, a: AppointmentRepository, r: Runtime) => new GetMetrics(c, a, r),
    },
  ],
})
export class MetricsModule {}
