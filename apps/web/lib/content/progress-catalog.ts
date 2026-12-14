import type { Branch, Lesson } from "../../../../packages/content/contract";
import { readSnapshotBranch, type ContentSnapshot } from "./snapshots";

export function createProgressCatalog(branches: readonly Branch[]) {
  const lessons = new Map<string, { branchId: string; lesson: Lesson }>();
  const branchTotals = new Map<string, { lessons: number; steps: number }>();
  for (const branch of branches) {
    const totals = { lessons: 0, steps: 0 };
    for (const { lessons: moduleLessons } of branch.modules) {
      for (const lesson of moduleLessons) {
        if (lesson.steps.length === 0) continue;
        if (lessons.has(lesson.id)) throw new Error("Duplicate published lesson ID");
        lessons.set(lesson.id, { branchId: branch.id, lesson });
        totals.lessons++;
        totals.steps += lesson.steps.length;
      }
    }
    branchTotals.set(branch.id, totals);
  }
  return { lessons, branchTotals };
}

export type ProgressCatalog = ReturnType<typeof createProgressCatalog>;

export async function getProgressCatalog(snapshot: ContentSnapshot) {
  const branches = await Promise.all(snapshot.manifest.branches
    .filter(({ contentRef }) => !!contentRef)
    .map(({ id }) => readSnapshotBranch(snapshot, id)));
  return createProgressCatalog(branches.filter((branch) => branch !== undefined));
}
