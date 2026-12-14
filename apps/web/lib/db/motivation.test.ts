import { describe, expect, it } from "vitest";
import type { Lesson, Step } from "../../../../packages/content/contract";
import { getLessonBadge, getRank, getStreak } from "./motivation";

const firstWeek = [
  "2026-12-01",
  "2026-12-02",
  "2026-12-03",
  "2026-12-04",
  "2026-12-05",
  "2026-12-06",
  "2026-12-07",
];

describe("streak", () => {
  it("starts empty and counts each active date only once", () => {
    const now = new Date("2026-12-02T12:00:00Z");
    expect(getStreak([], now)).toEqual({ days: 0, armor: 0, activeToday: false });
    expect(getStreak(["2026-12-02", "2026-12-01", "2026-12-02"], now))
      .toEqual({ days: 2, armor: 0, activeToday: true });
  });

  it("starts the new calendar day at midnight in Moscow", () => {
    const activeDates = ["2026-12-01", "2026-12-02"];
    expect(getStreak(activeDates, new Date("2026-12-02T20:59:59Z")))
      .toEqual({ days: 2, armor: 0, activeToday: true });
    expect(getStreak(activeDates, new Date("2026-12-02T21:00:00Z")))
      .toEqual({ days: 2, armor: 0, activeToday: false });
    expect(getStreak(activeDates, new Date("2026-12-03T21:00:00Z")))
      .toEqual({ days: 0, armor: 0, activeToday: false });
  });

  it("earns armor on the seventh day and uses it after one missed day ends", () => {
    expect(getStreak(firstWeek, new Date("2026-12-06T12:00:00Z")))
      .toEqual({ days: 6, armor: 0, activeToday: true });
    expect(getStreak(firstWeek, new Date("2026-12-08T20:59:59Z")))
      .toEqual({ days: 7, armor: 1, activeToday: false });
    expect(getStreak(firstWeek, new Date("2026-12-08T21:00:00Z")))
      .toEqual({ days: 7, armor: 0, activeToday: false });
    expect(getStreak([...firstWeek, "2026-12-09"], new Date("2026-12-09T12:00:00Z")))
      .toEqual({ days: 8, armor: 0, activeToday: true });
  });

  it("replenishes armor at the next seven active days after use", () => {
    const dates = [...firstWeek, ...[
      "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15",
    ]];
    expect(getStreak(dates, new Date("2026-12-15T12:00:00Z")))
      .toEqual({ days: 14, armor: 1, activeToday: true });
  });

  it("holds at most one armor charge and resets after two missed days", () => {
    const dates = [...firstWeek, ...[
      "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14",
    ]];
    expect(getStreak(dates, new Date("2026-12-14T12:00:00Z")))
      .toEqual({ days: 14, armor: 1, activeToday: true });
    expect(getStreak(dates, new Date("2026-12-17T12:00:00Z")))
      .toEqual({ days: 0, armor: 0, activeToday: false });
    expect(getStreak([...dates, "2026-12-17"], new Date("2026-12-17T12:00:00Z")))
      .toEqual({ days: 1, armor: 0, activeToday: true });
  });
});

describe("ranks", () => {
  it.each([
    [0, "Новичок", 100],
    [99, "Новичок", 100],
    [100, "Практик", 300],
    [299, "Практик", 300],
    [300, "Инженер", 600],
    [599, "Инженер", 600],
    [600, "Наставник", undefined],
    [601, "Наставник", undefined],
  ])("returns the applicable rank and next XP threshold at %i XP", (xp, title, nextRankXp) => {
    expect(getRank(xp)).toEqual({ title, nextRankXp });
  });
});

describe("lesson badges", () => {
  it("uses the lesson title and awards a badge only when all steps are complete", () => {
    const step: Step = {
      id: "step-1",
      kind: "teacher_message",
      sourceSpan: { path: "test.txt", startLine: 1, endLine: 1 },
      sourceText: "Массив RAID",
      text: "Массив RAID",
    };
    const lesson: Pick<Lesson, "id" | "title" | "steps"> = {
      id: "linux-raid",
      title: "Настройка RAID",
      steps: [step, { ...step, id: "step-2" }],
    };
    expect(getLessonBadge(lesson, 1)).toBeNull();
    expect(getLessonBadge(lesson, 2)).toEqual({ lessonId: "linux-raid", title: "Настройка RAID" });
    expect(getLessonBadge({ ...lesson, steps: [] }, 0)).toBeNull();
  });
});
