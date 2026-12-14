import { sql } from "drizzle-orm";
import { check, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, unique, uuid, vector } from "drizzle-orm/pg-core";

export const userRole = pgEnum("user_role", ["student", "teacher", "admin"]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: userRole("role").default("student").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const lessonPositions = pgTable("lesson_positions", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  lessonId: text("lesson_id").notNull(),
  position: integer("position").default(0).notNull(),
}, (table) => [
  primaryKey({ columns: [table.userId, table.lessonId] }),
  check("lesson_positions_position_nonnegative", sql`${table.position} >= 0`),
]);

// Each completed step is one immutable XP event. Its primary key is the
// idempotency key and prevents double rewards even across server processes.
export const stepCompletions = pgTable("step_completions", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  lessonId: text("lesson_id").notNull(),
  step: integer("step").notNull(),
  xp: integer("xp").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.userId, table.lessonId, table.step] }),
  check("step_completions_step_nonnegative", sql`${table.step} >= 0`),
  check("step_completions_xp_positive", sql`${table.xp} > 0`),
]);

export const mentorQuota = pgTable("mentor_quota", {
  // The NULL owner represents the global quota.
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  day: integer("day").notNull(),
  dailyUnits: integer("daily_units").notNull(),
  minute: integer("minute").notNull(),
  minuteUnits: integer("minute_units").notNull(),
}, (table) => [
  unique("mentor_quota_owner").on(table.userId).nullsNotDistinct(),
  check("mentor_quota_daily_units_range", sql`${table.dailyUnits} between 0 and 200`),
  check("mentor_quota_minute_units_range", sql`${table.minuteUnits} between 0 and 20`),
]);

export const mentorQuotaReservations = pgTable("mentor_quota_reservations", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  day: integer("day").notNull(),
  cost: integer("cost").notNull(),
  reservedAt: timestamp("reserved_at", { withTimezone: true }).defaultNow().notNull(),
  solutionKey: text("solution_key").unique(),
  solutionResult: jsonb("solution_result").$type<{
    answer: string;
    source: { href: string; title: string; step: number; endStep?: number };
  }>(),
}, (table) => [
  index("mentor_quota_reservations_day").on(table.day),
  check("mentor_quota_reservations_cost", sql`${table.cost} in (1, 3)`),
]);

export const mentorChunkDimensions = 384;

export const mentorChunks = pgTable("mentor_chunks", {
  id: text("id").primaryKey(),
  contentDigest: text("content_digest").notNull(),
  lessonId: text("lesson_id").notNull(),
  title: text("title").notNull(),
  step: integer("step").notNull(),
  text: text("text").notNull(),
  embedding: vector("embedding", { dimensions: mentorChunkDimensions }).notNull(),
}, (table) => [
  check("mentor_chunks_step_nonnegative", sql`${table.step} >= 0`),
  index("mentor_chunks_embedding_cosine").using("hnsw", table.embedding.op("vector_cosine_ops")),
]);
