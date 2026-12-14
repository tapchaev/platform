CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;
--> statement-breakpoint
CREATE TABLE "mentor_chunks" (
	"id" text PRIMARY KEY NOT NULL,
	"content_digest" text NOT NULL,
	"lesson_id" text NOT NULL,
	"title" text NOT NULL,
	"step" integer NOT NULL,
	"text" text NOT NULL,
	"embedding" vector(384) NOT NULL,
	CONSTRAINT "mentor_chunks_step_nonnegative" CHECK ("mentor_chunks"."step" >= 0)
);
--> statement-breakpoint
CREATE INDEX "mentor_chunks_embedding_cosine" ON "mentor_chunks" USING hnsw ("embedding" vector_cosine_ops);
