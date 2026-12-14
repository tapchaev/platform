import { and, eq, gt, isNotNull, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { getDatabase } from "../db";
import { activityTimeZone } from "../db/motivation";
import { mentorQuota, mentorQuotaReservations } from "../db/schema";

export type MentorQuotaCost = 1 | 3;
export type MentorQuotaLimit = "user_day" | "global_day" | "user_minute" | "global_minute";
export type MentorQuotaResult =
  | { allowed: true; remainingDaily: number; reservationId: string }
  | { allowed: true; remainingDaily: number; solution: SolutionResult | null }
  | { allowed: false; remainingDaily: number; limit: MentorQuotaLimit };

type SolutionResult = NonNullable<(typeof mentorQuotaReservations.$inferSelect)["solutionResult"]>;

const userDailyLimit = 20;
const globalDailyLimit = 200;
const userMinuteLimit = 5;
const globalMinuteLimit = 20;
const reservationLeaseSeconds = 30;

// Serialize quota checks, expiry, commits, and refunds across server processes.
const quotaLock = sql`select pg_advisory_xact_lock(740051, 1)`;

function ownerFilter(userId: string) {
  return or(eq(mentorQuota.userId, userId), isNull(mentorQuota.userId));
}

export function createMentorQuota(database: PostgresJsDatabase, clock: SQL = sql`clock_timestamp()`) {
  return {
    async consume(userId: string, cost: MentorQuotaCost, solutionKey?: string): Promise<MentorQuotaResult> {
      if (cost !== 1 && cost !== 3) throw new RangeError("Invalid mentor quota cost");

      return database.transaction(async (transaction) => {
        await transaction.execute(quotaLock);
        const [period] = await transaction.execute<{ day: number; minute: number; reservedAt: string }>(sql`
          select
            (stamp at time zone ${activityTimeZone})::date - date '1970-01-01' as day,
            floor(extract(epoch from stamp) / 60)::integer as minute,
            stamp::text as "reservedAt"
          from (select ${clock} as stamp) as quota_clock
        `);
        const { day, minute, reservedAt } = period;
        const leaseStart = sql`${reservedAt}::timestamptz - ${reservationLeaseSeconds} * interval '1 second'`;
        // Expired attempts still count toward the minute limits.
        await transaction.execute(sql`
          with expired as (
            delete from ${mentorQuotaReservations}
            where ${mentorQuotaReservations.solutionResult} is null
              and ${mentorQuotaReservations.reservedAt} <= ${leaseStart}
            returning user_id, day, cost
          ), refunds as (
            select user_id, day, sum(cost)::integer as units
            from expired group by grouping sets ((user_id, day), (day))
          )
          update ${mentorQuota} as quota
          set daily_units = quota.daily_units - refunds.units
          from refunds
          where quota.day = refunds.day and quota.user_id is not distinct from refunds.user_id
        `);
        const usage = await transaction.select().from(mentorQuota).where(ownerFilter(userId));
        const user = usage.find((row) => row.userId !== null);
        const global = usage.find((row) => row.userId === null);

        const userDaily = user?.day === day ? user.dailyUnits : 0;
        const globalDaily = global?.day === day ? global.dailyUnits : 0;
        const userMinute = user?.minute === minute ? user.minuteUnits : 0;
        const globalMinute = global?.minute === minute ? global.minuteUnits : 0;
        const remainingDaily = userDailyLimit - userDaily;
        if (solutionKey) {
          const [previous] = await transaction.select({ solution: mentorQuotaReservations.solutionResult })
            .from(mentorQuotaReservations).where(and(
              eq(mentorQuotaReservations.userId, userId),
              eq(mentorQuotaReservations.solutionKey, solutionKey),
            ));
          if (previous) return { allowed: true, remainingDaily, solution: previous.solution };
        }

        const limits = [
          ["user_day", remainingDaily, cost],
          ["global_day", globalDailyLimit - globalDaily, cost],
          ["user_minute", userMinuteLimit - userMinute, 1],
          ["global_minute", globalMinuteLimit - globalMinute, 1],
        ] as const;
        const exceeded = limits.find(([, remaining, required]) => remaining < required);
        if (exceeded) return { allowed: false, remainingDaily, limit: exceeded[0] };

        await transaction.insert(mentorQuota).values([
          { userId: null, day, minute, dailyUnits: globalDaily + cost, minuteUnits: globalMinute + 1 },
          { userId, day, minute, dailyUnits: userDaily + cost, minuteUnits: userMinute + 1 },
        ]).onConflictDoUpdate({
          target: mentorQuota.userId,
          set: {
            day: sql`excluded.day`,
            minute: sql`excluded.minute`,
            dailyUnits: sql`excluded.daily_units`,
            minuteUnits: sql`excluded.minute_units`,
          },
        });
        // A one-hour solution token can remain valid after midnight in Moscow.
        await transaction.delete(mentorQuotaReservations).where(and(
          lt(mentorQuotaReservations.day, day - 1), isNotNull(mentorQuotaReservations.solutionResult),
        ));
        const [reservation] = await transaction.insert(mentorQuotaReservations)
          .values({ userId, day, cost, solutionKey, reservedAt: sql`${reservedAt}::timestamptz` })
          .returning({ id: mentorQuotaReservations.id });
        return { allowed: true, remainingDaily: remainingDaily - cost, reservationId: reservation.id };
      });
    },

    async commit(reservationId: string, solution?: SolutionResult) {
      return database.transaction(async (transaction) => {
        await transaction.execute(quotaLock);
        const active = and(
          eq(mentorQuotaReservations.id, reservationId),
          isNull(mentorQuotaReservations.solutionResult),
          gt(mentorQuotaReservations.reservedAt, sql`${clock} - ${reservationLeaseSeconds} * interval '1 second'`),
        );
        const rows = solution
          ? await transaction.update(mentorQuotaReservations).set({ solutionResult: solution })
            .where(and(active, isNotNull(mentorQuotaReservations.solutionKey))).returning({ id: mentorQuotaReservations.id })
          : await transaction.delete(mentorQuotaReservations)
            .where(and(active, isNull(mentorQuotaReservations.solutionKey))).returning({ id: mentorQuotaReservations.id });
        return rows.length === 1;
      });
    },

    async refund(reservationId: string) {
      await database.transaction(async (transaction) => {
        await transaction.execute(quotaLock);
        const [reservation] = await transaction.delete(mentorQuotaReservations)
          .where(and(eq(mentorQuotaReservations.id, reservationId), isNull(mentorQuotaReservations.solutionResult)))
          .returning();
        if (!reservation) return;

        // Failed provider attempts still count toward the minute limits.
        await transaction.update(mentorQuota).set({ dailyUnits: sql`${mentorQuota.dailyUnits} - ${reservation.cost}` })
          .where(and(ownerFilter(reservation.userId), eq(mentorQuota.day, reservation.day)));
      });
    },
  };
}

export function consumeMentorQuota(userId: string, cost: MentorQuotaCost = 1, solutionKey?: string) {
  return createMentorQuota(getDatabase()).consume(userId, cost, solutionKey);
}

export function commitMentorQuota(reservationId: string, solution?: SolutionResult) {
  return createMentorQuota(getDatabase()).commit(reservationId, solution);
}

export function refundMentorQuota(reservationId: string) {
  return createMentorQuota(getDatabase()).refund(reservationId);
}
