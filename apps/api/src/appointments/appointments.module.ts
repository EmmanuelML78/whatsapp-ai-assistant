import { Controller, Get, Inject, Module } from '@nestjs/common';
import { BookAppointment } from './application/book-appointment.js';
import { APPOINTMENT_REPOSITORY, type AppointmentRepository } from './application/ports/appointment-repository.port.js';
import { SchedulePolicy } from './domain/schedule-policy.js';
import { InMemoryAppointmentRepository } from './infrastructure/in-memory-appointment.repository.js';
import { CLINIC_PROFILE, ClinicModule } from '../clinic/clinic.module.js';
import type { ClinicProfile } from '../clinic/clinic-profile.js';
import { RuntimeModule } from '../shared/runtime.module.js';
import { RUNTIME, type Runtime } from '../shared/application/runtime.port.js';

@Controller('appointments')
export class AppointmentsController {
  constructor(@Inject(APPOINTMENT_REPOSITORY) private readonly appointments: AppointmentRepository) {}

  @Get()
  list() {
    return this.appointments.findAll();
  }
}

@Module({
  imports: [ClinicModule, RuntimeModule],
  controllers: [AppointmentsController],
  providers: [
    { provide: APPOINTMENT_REPOSITORY, useClass: InMemoryAppointmentRepository },
    {
      provide: BookAppointment,
      inject: [APPOINTMENT_REPOSITORY, CLINIC_PROFILE, RUNTIME],
      useFactory: (repo: AppointmentRepository, clinic: ClinicProfile, runtime: Runtime) =>
        new BookAppointment(repo, new SchedulePolicy(clinic.schedule), runtime),
    },
  ],
  exports: [BookAppointment],
})
export class AppointmentsModule {}
