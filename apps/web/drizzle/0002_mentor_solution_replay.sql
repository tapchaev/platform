ALTER TABLE "mentor_quota_reservations" ADD COLUMN "solution_key" text;--> statement-breakpoint
ALTER TABLE "mentor_quota_reservations" ADD COLUMN "solution_result" jsonb;--> statement-breakpoint
ALTER TABLE "mentor_quota_reservations" ADD CONSTRAINT "mentor_quota_reservations_solution_key_unique" UNIQUE("solution_key");