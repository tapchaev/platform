import type { Step } from "../../../../packages/content/contract";

export type ProgressUpdate = {
  lessonId: string;
  position: number;
  completedStep?: number;
};

export function parseProgressOwner(value: unknown): string | null {
  if (typeof value !== "string" || value.length !== 36) return null;
  const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  return uuid.test(value) ? value.toLowerCase() : null;
}

export function parseProgressUpdate(input: Record<string, unknown> | null, stepCount: number): ProgressUpdate | null {
  if (!input || typeof input.lessonId !== "string") return null;

  const { lessonId, position, completedStep } = input;
  if (typeof position !== "number" || !Number.isInteger(position) || position < 0 || position > stepCount) {
    return null;
  }
  if (
    completedStep !== undefined &&
    (typeof completedStep !== "number" || position === 0 || completedStep !== position - 1)
  ) {
    return null;
  }

  return { lessonId, position, completedStep };
}

export function branchPercent(completedSteps: number, totalSteps: number): number {
  if (completedSteps === 0 || totalSteps === 0) return 0;
  if (completedSteps >= totalSteps) return 100;
  return Math.max(1, Math.floor(completedSteps * 100 / totalSteps));
}

export function stepXp(kind: Step["kind"]): number {
  switch (kind) {
    case "ticket":
    case "task":
    case "quiz":
      return 3;
    case "command":
    case "student_choice":
      return 2;
    case "teacher_message":
      return 1;
  }
}
