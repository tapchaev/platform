import type { Lesson } from "../../../../packages/content/contract";

export const activityTimeZone = "Europe/Moscow";
const moscowDate = new Intl.DateTimeFormat("en", {
  timeZone: activityTimeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const millisecondsPerDay = 86_400_000;
const daysPerArmor = 7;

const ranks = [
  { title: "Новичок", xp: 0 },
  { title: "Практик", xp: 100 },
  { title: "Инженер", xp: 300 },
  { title: "Наставник", xp: 600 },
];

export function getRank(xp: number): { title: string; nextRankXp?: number } {
  const next = ranks.findIndex((rank) => rank.xp > xp);
  if (next === -1) return { title: ranks[ranks.length - 1].title };
  return { title: ranks[Math.max(0, next - 1)].title, nextRankXp: ranks[next].xp };
}

export function getLessonBadge(lesson: Pick<Lesson, "id" | "title" | "steps">, completedSteps: number) {
  if (lesson.steps.length === 0 || completedSteps < lesson.steps.length) return null;
  return { lessonId: lesson.id, title: lesson.title };
}

export function getStreak(activeDates: Iterable<string>, now = new Date()) {
  const parts = moscowDate.formatToParts(now);
  const year = parts.find(({ type }) => type === "year")?.value;
  const month = parts.find(({ type }) => type === "month")?.value;
  const day = parts.find(({ type }) => type === "day")?.value;
  const today = Date.parse(`${year}-${month}-${day}`) / millisecondsPerDay;

  // Convert calendar labels into day numbers, independently of server time.
  const activeDays = [...new Set(activeDates)].map((date) => Date.parse(date) / millisecondsPerDay)
    .filter((date) => date <= today)
    .sort((a, b) => a - b);
  let days = 0;
  let armor: 0 | 1 = 0;
  let lastActiveDay: number | undefined;

  function applyMissedDays(missed: number) {
    if (missed <= 0) return;
    if (missed > 1 || armor === 0) days = 0;
    armor = 0;
  }

  for (const activeDay of activeDays) {
    if (lastActiveDay !== undefined) applyMissedDays(activeDay - lastActiveDay - 1);
    days++;
    if (days % daysPerArmor === 0) armor = 1;
    lastActiveDay = activeDay;
  }

  // Today remains open. Count only missed days that have already ended.
  if (lastActiveDay !== undefined) applyMissedDays(today - lastActiveDay - 1);
  return { days, armor, activeToday: lastActiveDay === today };
}
