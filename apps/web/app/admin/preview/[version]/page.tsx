import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentStaff } from "../../../../lib/admin/authorization";
import { getCandidateSnapshot, readSnapshotBranch } from "../../../../lib/content/snapshots";
import { PublishButton } from "../../publish-button";
import styles from "../../admin.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Предпросмотр сборки · CYBER.OBARG",
  robots: { index: false, follow: false },
};

const stepLabel = {
  teacher_message: "CYBER.OBARG",
  student_choice: "Ответ студента",
  command: "Команда",
  ticket: "Заявка",
  task: "Задание",
  quiz: "Вопрос",
};

type Props = {
  params: Promise<{ version: string }>;
  searchParams: Promise<{ branch?: string | string[]; lesson?: string | string[] }>;
};

export default async function ContentPreviewPage({ params, searchParams }: Props) {
  const staff = await getCurrentStaff("teacher");
  if (!staff) notFound();

  const { version } = await params;
  const { branch: branchId, lesson: lessonId } = await searchParams;
  if (!/^[0-9a-f]{64}$/u.test(version) || Array.isArray(branchId) || Array.isArray(lessonId)) notFound();
  const snapshot = await getCandidateSnapshot(version).catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") notFound();
    throw error;
  });

  const courses = snapshot.manifest.branches.filter(({ contentRef }) => contentRef);
  const summary = branchId === undefined ? undefined : courses.find(({ id }) => id === branchId);
  const course = summary ? await readSnapshotBranch(snapshot, summary.id) : undefined;
  if (branchId !== undefined && !course) notFound();
  const lesson = course?.modules.flatMap(({ lessons }) => lessons).find(({ id }) => id === lessonId);
  if (lessonId !== undefined && !lesson) notFound();

  const pathname = `/admin/preview/${version}`;

  return (
    <main className={styles.page}>
      <Link href="/admin">К управлению ветками</Link>
      <h1>Предпросмотр сборки</h1>
      <p className={styles.hint}>Версия <code>{version}</code></p>
      <nav className={styles.panel} aria-labelledby="preview-branches">
        <h2 id="preview-branches">Ветки в сборке</h2>
        <ul>
          {courses.map(({ id, title }) => (
            <li key={id}><Link href={{ pathname, query: { branch: id } }} aria-current={id === branchId ? "page" : undefined}>{title}</Link></li>
          ))}
        </ul>
      </nav>

      {course && summary && (
        <nav className={styles.panel} aria-labelledby="preview-course">
          <h2 id="preview-course">{summary.title}</h2>
          {course.modules.map(({ id, title, lessons }) => (
            <div key={id}>
              <h3>{title}</h3>
              <ul>
                {lessons.map(({ id, title }) => (
                  <li key={id}><Link href={{ pathname, query: { branch: course.id, lesson: id } }} aria-current={id === lessonId ? "page" : undefined}>{title}</Link></li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      )}

      {lesson && (
        <section aria-labelledby="preview-lesson">
          <h2 id="preview-lesson">{lesson.title}</h2>
          <ol className={styles.steps}>
            {lesson.steps.map((step) => (
              <li key={step.id}>
                <strong>{stepLabel[step.kind]}</strong>
                {step.kind === "teacher_message" && <p>{step.text}</p>}
                {step.kind === "student_choice" && <p>{step.label}</p>}
                {step.kind === "command" && (
                  <>
                    {step.context && <p>{step.context}</p>}
                    <pre><code>{step.command}</code></pre>
                  </>
                )}
                {step.kind === "ticket" && <p>{[step.customer, step.project, step.task, step.requirements].filter(Boolean).join(" · ")}</p>}
                {step.kind === "task" && <p>{step.instructions}</p>}
                {step.kind === "quiz" && (
                  <>
                    <p>{step.question}</p>
                    {step.choices?.length ? <ul>{step.choices.map((choice, index) => <li key={index}>{choice}</li>)}</ul> : null}
                  </>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
      {staff.role === "admin" && <PublishButton version={version} />}
    </main>
  );
}
