import { appointmentRepositoryContract } from './appointment-repository.contract.js';
import { InMemoryAppointmentRepository } from './in-memory-appointment.repository.js';
import { PostgresAppointmentRepository } from './postgres/postgres-appointment.repository.js';
import { createTestDatabase } from '../../database/testing.js';

appointmentRepositoryContract('InMemoryAppointmentRepository', async () => new InMemoryAppointmentRepository());
appointmentRepositoryContract('PostgresAppointmentRepository', async () => new PostgresAppointmentRepository(await createTestDatabase()));
