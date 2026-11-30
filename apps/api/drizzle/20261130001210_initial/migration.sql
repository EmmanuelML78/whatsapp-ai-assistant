CREATE TABLE "appointments" (
	"id" text PRIMARY KEY,
	"customer_phone" text NOT NULL,
	"customer_name" text NOT NULL,
	"start" timestamp with time zone NOT NULL CONSTRAINT "appointments_start_unique" UNIQUE,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conversations" (
	"id" text PRIMARY KEY,
	"customer_phone" text NOT NULL CONSTRAINT "conversations_customer_phone_unique" UNIQUE,
	"status" text NOT NULL,
	"handoff_reason" text,
	"messages" jsonb NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"last_activity_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "processed_messages" (
	"id" text PRIMARY KEY,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "conversations_last_activity_idx" ON "conversations" ("last_activity_at");