import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUserId } from "../../../auth";
import { branchPercentages, getUnmetPrerequisites } from "../../../lib/branches";
import { getProgressCatalog } from "../../../lib/content/progress-catalog";
import { publishedCourse } from "../../../lib/content/published-course";
import { readProgress } from "../../../lib/db/progress";
import styles from "../linux/page.module.css";

export const dynamic = "force-dynamic";

type BranchParams = { params: Promise<{ branchId: string }> };

export async function generateMetadata({ params }: BranchParams) {
  const { branchId } = await params;
  const { summary } = await publishedCourse(branchId);
  return { title: `${summary.title} · Древо Инженера` };
}

export default async function BranchPage({ params }: BranchParams) {
  const { branchId } = await params;
  const { summary, branch, snapshot } = await publishedCourse(branchId);
  if (summary.prerequisites.length) {
    const userId = await getCurrentUserId();
    const progress = userId ? await readProgress(userId, undefined, await getProgressCatalog(snapshot)) : undefined;
    if (getUnmetPrerequisites(summary.prerequisites, progress && branchPercentages(progress.branches)).length) notFound();
  }

  return (
    <main className={styles.page}>
      <Link className={styles.back} href="/">К дереву направлений</Link>
      <header className={styles.intro}>
        <h1>{summary.title}</h1>
      </header>
      <section id="program" className={styles.sections} aria-labelledby="program-title">
        <h2 id="program-title">Программа</h2>
        <div className={styles.groups}>
          {branch.modules.map((module) => (
            <section className={styles.group} key={module.id}>
              <h3>{module.title}</h3>
              <ul className={styles.lessonList}>
                {module.lessons.map((lesson) => (
                  <li key={lesson.id}>
                    <Link className={styles.lessonLink} href={`/branches/${branchId}/lessons/${lesson.id}`} prefetch={false}>
                      {lesson.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </section>
    </main>
  );
}
