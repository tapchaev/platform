CREATE TABLE "mentor_quota" (
	"user_id" uuid,
	"day" integer NOT NULL,
	"daily_units" integer NOT NULL,
	"minute" integer NOT NULL,
	"minute_units" integer NOT NULL,
	CONSTRAINT "mentor_quota_owner" UNIQUE NULLS NOT DISTINCT("user_id"),
	CONSTRAINT "mentor_quota_daily_units_range" CHECK ("mentor_quota"."daily_units" between 0 and 200),
	CONSTRAINT "mentor_quota_minute_units_range" CHECK ("mentor_quota"."minute_units" between 0 and 20)
);
--> statement-breakpoint
CREATE TABLE "mentor_quota_reservations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"day" integer NOT NULL,
	"cost" integer NOT NULL,
	CONSTRAINT "mentor_quota_reservations_cost" CHECK ("mentor_quota_reservations"."cost" in (1, 3))
);
--> statement-breakpoint
ALTER TABLE "mentor_quota" ADD CONSTRAINT "mentor_quota_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mentor_quota_reservations" ADD CONSTRAINT "mentor_quota_reservations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mentor_quota_reservations_day" ON "mentor_quota_reservations" USING btree ("day");