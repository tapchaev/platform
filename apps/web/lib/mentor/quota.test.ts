import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { users } from "../db/schema";
import { createMentorQuota, type MentorQuotaCost, type MentorQuotaResult } from "./quota";

it("rejects unsupported reservation costs before opening a transaction", async () => {
  const transaction = vi.fn();
  const quota = createMentorQuota({ transaction } as unknown as PostgresJsDatabase);

  await expect(quota.consume(randomUUID(), -1 as MentorQuotaCost)).rejects.toThrow(RangeError);
  expect(transaction).not.toHaveBeenCalled();
});

const runDatabaseTests = process.env.MENTOR_QUOTA_DB_TEST === "1";
const schema = `mentor_quota_test_${randomUUID().replaceAll("-", "")}`;
const initialClock = "2040-01-10T20:55:00Z";
const minuteMs = 60_000;

function reservationId(result: MentorQuotaResult) {
  if (!("reservationId" in result)) throw new Error("Expected a new reservation");
  return result.reservationId;
}

describe.skipIf(!runDatabaseTests)("mentor quota in PostgreSQL", () => {
  let admin: ReturnType<typeof postgres> | undefined;
  let client: ReturnType<typeof postgres> | undefined;
  let quota: ReturnType<typeof createMentorQuota>;
  let testUsers: string[];
  let now: Date;
  let schemaCreated = false;

  beforeAll(async () => {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is required for mentor quota database tests");
    admin = postgres(url, { max: 1 });
    await admin`create schema ${admin(schema)}`;
    schemaCreated = true;
    client = postgres(url, { max: 12, connection: { search_path: schema } });

    for (const migration of [
      "0000_aspiring_cardiac.sql",
      "0001_mentor_quota.sql",
      "0002_mentor_solution_replay.sql",
      "0004_mentor_reservation_lease.sql",
    ]) {
      const source = await readFile(new URL(`../../drizzle/${migration}`, import.meta.url), "utf8");
      for (const statement of source.replaceAll('"public".', `"${schema}".`).split("--> statement-breakpoint")) {
        await client.unsafe(statement);
      }
    }

    const database = drizzle(client);
    const rows = await database.insert(users).values(Array.from({ length: 11 }, (_, index) => ({
      email: `${index}@example.test`,
      passwordHash: "fixture",
    }))).returning({ id: users.id });
    testUsers = rows.map(({ id }) => id);
    quota = {
      consume: (userId, cost, key) =>
        createMentorQuota(database, sql`${now.toISOString()}::timestamptz`).consume(userId, cost, key),
      refund: (id) => createMentorQuota(database).refund(id),
      commit: (id, solution) => createMentorQuota(database, sql`${now.toISOString()}::timestamptz`).commit(id, solution),
    };
  }, 15_000);

  beforeEach(async () => {
    now = new Date(initialClock);
    await client!`truncate mentor_quota, mentor_quota_reservations`;
  });

  afterAll(async () => {
    try {
      await client?.end();
      if (schemaCreated && admin) await admin`drop schema ${admin(schema)} cascade`;
    } finally {
      await admin?.end();
    }
  });

  function advanceMs(ms: number) {
    now = new Date(now.getTime() + ms);
  }

  function advanceMinutes(minutes: number) {
    advanceMs(minutes * minuteMs);
  }

  async function spend(user: string, cost: MentorQuotaCost) {
    const result = await quota.consume(user, cost);
    if ("reservationId" in result) expect(await quota.commit(result.reservationId)).toBe(true);
    return result;
  }

  const solution = { answer: "Проверка синтаксиса.", source: { href: "/lesson", title: "Урок", step: 0 } };

  it("serializes concurrent reservations and charges each request one minute unit", async () => {
    const user = testUsers[0];
    const expensive = await Promise.all(Array.from({ length: 10 }, () => spend(user, 3)));
    expect(expensive.filter((result) => result.allowed)).toHaveLength(5);
    expect(expensive.filter((result) => !result.allowed)).toEqual(Array(5).fill({
      allowed: false, remainingDaily: 5, limit: "user_minute",
    }));

    expect(await quota.consume(user, 1)).toEqual({
      allowed: false, remainingDaily: 5, limit: "user_minute",
    });
    advanceMinutes(1);
    expect(await quota.consume(user, 3)).toMatchObject({ allowed: true, remainingDaily: 2 });
    expect(await quota.consume(user, 3, "new-solution")).toEqual({
      allowed: false, remainingDaily: 2, limit: "user_day",
    });
    expect(await quota.consume(user, 1)).toMatchObject({ allowed: true, remainingDaily: 1 });
  });

  it("enforces the global minute cap across simultaneous callers", async () => {
    const attempts = await Promise.all(testUsers.slice(0, 10).flatMap((id) =>
      Array.from({ length: 4 }, () => quota.consume(id, 1))));
    expect(attempts.filter((result) => result.allowed)).toHaveLength(20);
    expect(attempts.filter((result) => !result.allowed).map((result) => result.limit))
      .toEqual(Array(20).fill("global_minute"));
  });

  it("resets the user daily cap at midnight in Moscow", async () => {
    const user = testUsers[0];
    for (let minute = 0; minute < 4; minute++) {
      const attempts = await Promise.all(Array.from({ length: 5 }, () => spend(user, 1)));
      expect(attempts.every((result) => result.allowed)).toBe(true);
      advanceMinutes(1);
    }
    expect(await quota.consume(user, 1)).toEqual({ allowed: false, remainingDaily: 0, limit: "user_day" });
    advanceMinutes(1);
    expect(await quota.consume(user, 3)).toMatchObject({ allowed: true, remainingDaily: 17 });
  });

  it("enforces the global daily cap without spending another user's allowance", async () => {
    advanceMinutes(-60);
    for (let minute = 0; minute < 10; minute++) {
      const attempts = await Promise.all(testUsers.slice(0, 10).flatMap((id) =>
        Array.from({ length: 2 }, () => spend(id, 1))));
      expect(attempts.every((result) => result.allowed)).toBe(true);
      advanceMinutes(1);
    }
    expect(await quota.consume(testUsers[0], 1)).toMatchObject({ allowed: false, limit: "user_day" });
    expect(await quota.consume(testUsers[10], 3)).toEqual({
      allowed: false, remainingDaily: 20, limit: "global_day",
    });
    expect(await quota.consume(testUsers[10], 1)).toEqual({
      allowed: false, remainingDaily: 20, limit: "global_day",
    });
  }, 15_000);

  it("refunds once, preserves minute pressure, and does not refund a committed charge", async () => {
    const user = testUsers[0];
    const failed = reservationId(await quota.consume(user, 3));
    await Promise.all([quota.refund(failed), quota.refund(failed)]);
    const paid = reservationId(await quota.consume(user, 1));
    await quota.commit(paid);
    await quota.refund(paid);
    for (let attempt = 0; attempt < 3; attempt++) {
      await quota.refund(reservationId(await quota.consume(user, 1)));
    }
    expect(await quota.consume(user, 3)).toEqual({
      allowed: false, remainingDaily: 19, limit: "user_minute",
    });
    advanceMinutes(1);
    expect(await quota.consume(user, 1)).toMatchObject({ allowed: true, remainingDaily: 18 });

    const [global] = await client!`select daily_units from mentor_quota where user_id is null`;
    expect(global.daily_units).toBe(2);
  });

  it("charges a solution once across concurrent requests and a replay after midnight", async () => {
    const user = testUsers[0];
    advanceMinutes(4);
    for (let hint = 0; hint < 3; hint++) {
      expect(await quota.consume(user, 1)).toMatchObject({ allowed: true });
    }
    const key = "test-solution-key";
    const attempts = await Promise.all(Array.from({ length: 8 }, () => quota.consume(user, 3, key)));
    const created = attempts.filter((result) => "reservationId" in result);
    expect(created).toHaveLength(1);
    expect(attempts.filter((result) => "solution" in result)).toEqual(Array(7).fill({
      allowed: true, remainingDaily: 14, solution: null,
    }));
    const id = reservationId(created[0]);
    expect(await quota.commit(id, solution)).toBe(true);
    await quota.refund(id);
    expect(await quota.consume(user, 3, key)).toEqual({ allowed: true, remainingDaily: 14, solution });
    expect(await quota.consume(user, 1)).toMatchObject({ allowed: true, remainingDaily: 13 });
    expect(await quota.consume(user, 1)).toMatchObject({ allowed: false, limit: "user_minute" });

    advanceMinutes(1);
    expect(await quota.consume(user, 1)).toMatchObject({ allowed: true, remainingDaily: 19 });
    expect(await quota.consume(user, 3, key)).toEqual({ allowed: true, remainingDaily: 19, solution });
  });

  it("does not apply an expired refund to the next day", async () => {
    const user = testUsers[0];
    const old = reservationId(await quota.consume(user, 3));
    advanceMinutes(5);
    expect(await quota.consume(user, 1)).toMatchObject({ allowed: true, remainingDaily: 19 });
    await quota.refund(old);
    expect(await quota.consume(user, 1)).toMatchObject({ allowed: true, remainingDaily: 18 });
  });

  it("reclaims a crashed solution after the lease and rejects a concurrent late commit", async () => {
    const user = testUsers[0];
    const key = "crashed-solution";
    const old = reservationId(await quota.consume(user, 3, key));
    advanceMs(29_999);
    expect(await quota.consume(user, 3, key)).toEqual({ allowed: true, remainingDaily: 17, solution: null });
    advanceMs(1);

    const [restarted, lateCommit] = await Promise.all([
      quota.consume(user, 3, key),
      quota.commit(old, solution),
    ]);
    expect(lateCommit).toBe(false);
    expect(restarted).toMatchObject({ allowed: true, remainingDaily: 17 });
    const next = reservationId(restarted);
    expect(next).not.toBe(old);
    await quota.refund(old);
    expect(await quota.commit(next, solution)).toBe(true);
    expect(await quota.consume(user, 3, key)).toEqual({ allowed: true, remainingDaily: 17, solution });
    const counters = await client!`select daily_units, minute_units from mentor_quota`;
    expect(counters).toEqual(Array(2).fill({ daily_units: 3, minute_units: 2 }));
  });

  it("returns expired units for other keys and owners on the next request", async () => {
    const user = testUsers[0];
    const other = testUsers[1];
    const expired = reservationId(await quota.consume(user, 3, "unused-solution"));
    expect(await spend(user, 1)).toMatchObject({ allowed: true, remainingDaily: 16 });
    const otherExpired = reservationId(await quota.consume(other, 3, "other-unused-solution"));
    advanceMs(30_000);
    expect(await spend(other, 1)).toMatchObject({ allowed: true, remainingDaily: 19 });
    await Promise.all([quota.refund(expired), quota.refund(otherExpired)]);

    const counters = await client!`select user_id, daily_units, minute_units from mentor_quota`;
    expect(counters).toEqual(expect.arrayContaining([
      { user_id: user, daily_units: 1, minute_units: 2 },
      { user_id: other, daily_units: 1, minute_units: 2 },
      { user_id: null, daily_units: 2, minute_units: 4 },
    ]));
  });
});
