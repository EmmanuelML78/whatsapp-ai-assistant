// Every table, for drizzle-kit and migrations. Each table lives with the feature that owns it.
export { appointments } from '../appointments/infrastructure/postgres/appointments.table.js';
export { conversations, processedMessages } from '../conversations/infrastructure/postgres/conversations.table.js';
