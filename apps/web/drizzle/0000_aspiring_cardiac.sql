CREATE TABLE "lesson_positions" (
	"user_id" uuid NOT NULL,
	"lesson_id" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "lesson_positions_user_id_lesson_id_pk" PRIMARY KEY("user_id","lesson_id"),
	CONSTRAINT "lesson_positions_position_nonnegative" CHECK ("lesson_positions"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "step_completions" (
	"user_id" uuid NOT NULL,
	"lesson_id" text NOT NULL,
	"step" integer NOT NULL,
	"xp" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "step_completions_user_id_lesson_id_step_pk" PRIMARY KEY("user_id","lesson_id","step"),
	CONSTRAINT "step_completions_step_nonnegative" CHECK ("step_completions"."step" >= 0),
	CONSTRAINT "step_completions_xp_positive" CHECK ("step_completions"."xp" > 0)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "lesson_positions" ADD CONSTRAINT "lesson_positions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "step_completions" ADD CONSTRAINT "step_completions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;