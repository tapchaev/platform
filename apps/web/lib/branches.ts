import type { Manifest } from "../../../packages/content/contract";

export type BranchId = string;

export type PrerequisiteGroup = Readonly<{
  anyOf: readonly BranchId[];
}>;

export type Branch = Readonly<{
  id: BranchId;
  title: string;
  contentReady: boolean;
  prerequisiteGroups: readonly PrerequisiteGroup[];
}>;

export type BranchProgress = Readonly<Partial<Record<BranchId, number>>>;

export type BranchState =
  | { kind: "locked"; reason: "no_content"; label: "Скоро" }
  | {
      kind: "locked";
      reason: "prerequisites";
      label: "Закрыта";
      unmetGroups: readonly PrerequisiteGroup[];
    }
  | { kind: "available"; label: "Доступна" }
  | { kind: "in_progress"; label: "В процессе"; percent: number }
  | { kind: "completed"; label: "Пройдена" };

export function branchesFromManifest(manifest: Manifest): Branch[] {
  return manifest.branches.map(({ id, title, prerequisites, contentRef }) => ({
    id,
    title,
    contentReady: contentRef !== undefined,
    prerequisiteGroups: prerequisites,
  }));
}

function getPercent(progress: BranchProgress, id: BranchId): number {
  const percent = Object.hasOwn(progress, id) ? progress[id] ?? 0 : 0;
  return Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0;
}

export function branchPercentages(states: Readonly<Record<string, { percent: number }>>): BranchProgress {
  return Object.fromEntries(Object.entries(states).map(([id, state]) => [id, state.percent]));
}

export function getUnmetPrerequisites(groups: readonly PrerequisiteGroup[], progress: BranchProgress = {}) {
  return groups.filter(({ anyOf }) => !anyOf.some((id) => getPercent(progress, id) === 100));
}

export function getBranchState(branch: Branch, progress: BranchProgress = {}): BranchState {
  if (!branch.contentReady) {
    return { kind: "locked", reason: "no_content", label: "Скоро" };
  }

  const unmetGroups = getUnmetPrerequisites(branch.prerequisiteGroups, progress);
  if (unmetGroups.length > 0) {
    return { kind: "locked", reason: "prerequisites", label: "Закрыта", unmetGroups };
  }

  const percent = getPercent(progress, branch.id);
  if (percent === 100) {
    return { kind: "completed", label: "Пройдена" };
  }
  if (percent > 0) {
    return { kind: "in_progress", label: "В процессе", percent };
  }
  return { kind: "available", label: "Доступна" };
}
