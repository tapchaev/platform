import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUserId } from "../../../auth";
import { branchPercentages, getUnmetPrerequisites } from "../../../lib/branches";
import { getProgressCatalog } from "../../../lib/content/progress-catalog";
import { publishedCourse } from "../../../lib/content/published-course";
import { readProgress } from "../../../lib/db/progress";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Linux · Древо Инженера",
  description: "Карта курса Linux: первый урок, программа, практика и итоговые тесты.",
};
export const dynamic = "force-dynamic";

function LessonLink({ id, title }: { id: string; title: string }) {
  return (
    <Link
      className={styles.lessonLink}
      href={`/branches/linux/lessons/${id}`}
      prefetch={false}
    >
      {title}
    </Link>
  );
}

export default async function LinuxPage() {
  const { snapshot, summary, branch } = await publishedCourse("linux");
  if (summary.prerequisites.length) {
    const userId = await getCurrentUserId();
    const progress = userId ? await readProgress(userId, undefined, await getProgressCatalog(snapshot)) : undefined;
    if (getUnmetPrerequisites(summary.prerequisites, progress && branchPercentages(progress.branches)).length) notFound();
  }
  const firstLesson = branch.modules.find(({ id }) => id === "linux-introduction")?.lessons[0];
  if (!firstLesson) notFound();
  const groups = branch.modules.filter(({ id }) => id !== "linux-introduction" && id !== "linux-tests");
  const tests = branch.modules.find(({ id }) => id === "linux-tests")?.lessons ?? [];

  return (
    <main className={styles.page}>
      <Link className={styles.back} href="/">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M13.5 8h-10m4-4-4 4 4 4" />
        </svg>
        К дереву направлений
      </Link>
      <header className={styles.intro}>
        <h1>Linux</h1>
        <p>Работа в терминале, устройство системы и настройка сервисов.</p>
      </header>

      <div className={styles.route}>
        <nav className={styles.contents} aria-label="Разделы курса">
          <ul>
            <li><a href="#first-lesson">Первый урок</a></li>
            <li><a href="#program">Программа</a></li>
            <li><a href="#practice">Практика</a></li>
            <li><a href="#tests">Итоговые тесты</a></li>
          </ul>
        </nav>

        <div className={styles.sections}>
          <section aria-labelledby="first-lesson">
            <h2 id="first-lesson" tabIndex={-1}>Первый урок</h2>
            <p className={styles.firstLesson}><LessonLink {...firstLesson} /></p>
          </section>

          <section aria-labelledby="program">
            <h2 id="program" tabIndex={-1}>Программа</h2>
            <div className={styles.groups}>
              {groups.map(({ id, lessons: [first, ...rest] }, index) => (
                <div className={styles.group} key={id}>
                  <p className={styles.groupStart}><LessonLink {...first} /></p>
                  {rest.length > 0 && (
                    <details open={index === 0}>
                      <summary>
                        Другие уроки группы
                        <span className={styles.visuallyHidden}> «{first.title}»</span>
                      </summary>
                      <ul className={styles.lessonList}>
                        {rest.map((lesson) => (
                          <li key={lesson.id}><LessonLink {...lesson} /></li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section aria-labelledby="practice">
            <h2 id="practice" tabIndex={-1}>Практика</h2>
            <p>Пять заданий в учебном терминале с проверкой результата.</p>
            <Link className={styles.practiceLink} href="/branches/linux/practice" prefetch={false}>
              Открыть практику
            </Link>
          </section>

          <section aria-labelledby="tests">
            <h2 id="tests" tabIndex={-1}>Итоговые тесты</h2>
            <ul className={styles.tests}>
              {tests.map((lesson) => (
                <li key={lesson.id}><LessonLink {...lesson} /></li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}
