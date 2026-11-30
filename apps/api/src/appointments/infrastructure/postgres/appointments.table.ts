import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const appointments = pgTable('appointments', {
  id: text().primaryKey(),
  customerPhone: text('customer_phone').notNull(),
  customerName: text('customer_name').notNull(),
  // One chair: the unique start is what makes concurrent bookings of the same slot impossible.
  start: timestamp({ withTimezone: true, mode: 'date' }).notNull().unique('appointments_start_unique'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
});
