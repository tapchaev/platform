import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUserId } from "../../auth";
import { LessonPlayer } from "../../app/branches/linux/lessons/[lessonId]/lesson-player";
import styles from "../../app/branches/linux/lessons/[lessonId]/lesson.module.css";
import { branchPercentages, getUnmetPrerequisites } from "../branches";
import { readProgress } from "../db/progress";
import { getProgressCatalog } from "./progress-catalog";
import { toPlayerStep } from "./player-steps";
import { getPublishedSnapshot, readSnapshotBranch, usesBundledLinux } from "./snapshots";

export async function publishedCourse(branchId: string) {
  const snapshot = await getPublishedSnapshot();
  const summary = snapshot.manifest.branches.find(({ id }) => id === branchId);
  if (!summary?.contentRef) notFound();
  const branch = await readSnapshotBranch(snapshot, branchId);
  if (!branch) notFound();
  return { snapshot, summary, branch };
}

export async function publishedLessonMetadata(branchId: string, lessonId: string) {
  const { summary, branch } = await publishedCourse(branchId);
  const lesson = branch.modules.flatMap(({ lessons }) => lessons).find(({ id }) => id === lessonId);
  return lesson ? { title: `${lesson.title} · ${summary.title} · Древо Инженера` } : {};
}

export async function PublishedLesson({ branchId, lessonId }: { branchId: string; lessonId: string }) {
  const { snapshot, summary, branch } = await publishedCourse(branchId);
  const lesson = branch.modules.flatMap(({ lessons }) => lessons).find(({ id }) => id === lessonId);
  if (!lesson?.steps.length) notFound();
  const userId = await getCurrentUserId();
  const progress = userId ? await readProgress(userId, lessonId, await getProgressCatalog(snapshot)) : undefined;
  if (getUnmetPrerequisites(summary.prerequisites, progress && branchPercentages(progress.branches)).length) notFound();
  const account = userId ? { userId, position: progress?.lesson?.position ?? 0 } : undefined;
  const coursePath = `/branches/${branchId}`;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link className={styles.mapLink} href={coursePath}>К карте {summary.title}</Link>
        <h1>{lesson.title}</h1>
      </header>
      <LessonPlayer key={`${lesson.id}:${userId ?? "guest"}:${snapshot.version ?? "bundled"}`}
        lessonId={lesson.id} steps={lesson.steps.map(toPlayerStep)} account={account}
        courseHref={`${coursePath}#program`} contentVersion={snapshot.version}
        mentorEnabled={branchId === "linux" && usesBundledLinux(snapshot)} />
    </main>
  );
}
