import { Module } from '@nestjs/common';
import { sampleClinic } from './sample-clinic.js';

export const CLINIC_PROFILE = Symbol('CLINIC_PROFILE');

@Module({
  providers: [{ provide: CLINIC_PROFILE, useValue: sampleClinic }],
  exports: [CLINIC_PROFILE],
})
export class ClinicModule {}
