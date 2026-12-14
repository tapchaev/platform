import { and, eq, sql } from "drizzle-orm";
import linux from "../../../../content/build/linux.json";
import type { Branch } from "../../../../packages/content/contract";
import { createProgressCatalog, type ProgressCatalog } from "../content/progress-catalog";
import { getDatabase } from ".";
import { activityTimeZone, getLessonBadge, getRank, getStreak } from "./motivation";
import { branchPercent, stepXp, type ProgressUpdate } from "./progress-rules";
import { lessonPositions, stepCompletions } from "./schema";

const linuxCatalog = createProgressCatalog([linux as Branch]);

export function getLessonStepCount(lessonId: string, catalog = linuxCatalog): number | undefined {
  return catalog.lessons.get(lessonId)?.lesson.steps.length;
}

export async function readProgress(userId: string, lessonId?: string, catalog: ProgressCatalog = linuxCatalog) {
  const activityDate = sql`to_char(timezone(${activityTimeZone}, ${stepCompletions.createdAt}), 'YYYY-MM-DD')`;
  const rows = await getDatabase().select({
    lessonId: lessonPositions.lessonId,
    position: lessonPositions.position,
    completedSteps: sql<number>`count(${stepCompletions.step})`.mapWith(Number),
    xp: sql<number>`coalesce(sum(${stepCompletions.xp}), 0)`.mapWith(Number),
    activeDates: sql<string[]>`coalesce(
      json_agg(distinct ${activityDate}) filter (where ${stepCompletions.createdAt} is not null),
      '[]'::json
    )`,
  }).from(lessonPositions).leftJoin(stepCompletions, and(
    eq(lessonPositions.userId, stepCompletions.userId),
    eq(lessonPositions.lessonId, stepCompletions.lessonId),
  )).where(eq(lessonPositions.userId, userId))
    .groupBy(lessonPositions.lessonId, lessonPositions.position);

  let xp = 0;
  const completions = new Map<string, { steps: number; lessons: number }>();
  const activeDates = new Set<string>();
  const earnedBadges = new Map<string, NonNullable<ReturnType<typeof getLessonBadge>>>();
  let lesson = lessonId === undefined ? undefined : { position: 0, completed: false };

  for (const row of rows) {
    const entry = catalog.lessons.get(row.lessonId);
    if (!entry) continue;

    const { branchId, lesson: courseLesson } = entry;
    const stepCount = courseLesson.steps.length;
    xp += row.xp;
    const completed = completions.get(branchId) ?? { steps: 0, lessons: 0 };
    completed.steps += Math.min(row.completedSteps, stepCount);
    for (const date of row.activeDates) activeDates.add(date);
    const badge = getLessonBadge(courseLesson, row.completedSteps);
    if (badge) {
      earnedBadges.set(row.lessonId, badge);
      completed.lessons++;
    }
    completions.set(branchId, completed);
    if (row.lessonId === lessonId) {
      lesson = { position: Math.min(row.position, stepCount), completed: badge !== null };
    }
  }

  const branches = Object.fromEntries([...catalog.branchTotals].map(([id, totals]) => {
    const completed = completions.get(id);
    return [id, {
      completedLessons: completed?.lessons ?? 0,
      totalLessons: totals.lessons,
      percent: branchPercent(completed?.steps ?? 0, totals.steps),
      started: !!completed?.steps,
    }];
  }));
  return {
    xp,
    branches,
    linux: branches.linux ?? { completedLessons: 0, totalLessons: 0, percent: 0, started: false },
    motivation: {
      streak: getStreak(activeDates),
      rank: getRank(xp),
      badges: [...catalog.lessons.keys()].flatMap((id) => earnedBadges.get(id) ?? []),
    },
    lesson,
  };
}

export async function saveProgress(
  userId: string, { lessonId, position, completedStep }: ProgressUpdate, catalog = linuxCatalog,
) {
  const steps = catalog.lessons.get(lessonId)?.lesson.steps;
  if (
    !steps ||
    !Number.isInteger(position) ||
    position < 0 ||
    position > steps.length ||
    (completedStep !== undefined && (position === 0 || completedStep !== position - 1))
  ) {
    return false;
  }

  return getDatabase().transaction(async (transaction) => {
    // A student can revisit earlier steps, but cannot skip unfinished ones.
    const requiredPriorStep = (completedStep ?? position) - 1;
    if (requiredPriorStep >= 0) {
      const [prior] = await transaction.select({ step: stepCompletions.step })
        .from(stepCompletions).where(and(
          eq(stepCompletions.userId, userId),
          eq(stepCompletions.lessonId, lessonId),
          eq(stepCompletions.step, requiredPriorStep),
        )).limit(1);
      if (!prior) return false;
    }

    await transaction.insert(lessonPositions).values({ userId, lessonId, position })
      .onConflictDoUpdate({ target: [lessonPositions.userId, lessonPositions.lessonId], set: { position } });

    if (completedStep !== undefined) {
      await transaction.insert(stepCompletions)
        .values({ userId, lessonId, step: completedStep, xp: stepXp(steps[completedStep].kind) })
        .onConflictDoNothing({ target: [stepCompletions.userId, stepCompletions.lessonId, stepCompletions.step] });
    }
    return true;
  });
}
