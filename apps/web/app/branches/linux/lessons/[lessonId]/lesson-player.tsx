"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { MentorPanel } from "./mentor-panel";
import styles from "./lesson.module.css";

export type PlayerStep =
  | { kind: "teacher_message" | "task"; text: string }
  | { kind: "student_choice"; label: string }
  | { kind: "command"; text: string; context?: string }
  | { kind: "ticket"; text: string; customer?: string; project?: string; requirements?: string }
  | { kind: "quiz"; text: string; plan?: "A" | "B"; choices?: string[] };

const headings: Record<PlayerStep["kind"], string> = {
  teacher_message: "CYBER.OBARG",
  student_choice: "Ваша реплика",
  command: "Команда",
  ticket: "Заявка",
  task: "Задание",
  quiz: "Проверка знаний",
};

function readPosition(key: string, lastPosition: number) {
  try {
    const saved = Number(window.localStorage.getItem(key));
    if (Number.isInteger(saved) && saved >= 0 && saved <= lastPosition) return saved;
  } catch {
    // The lesson still works if browser storage is unavailable.
  }
  return 0;
}

function subscribeToStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function CommandContent({ text, context }: { text: string; context?: string }) {
  const [result, setResult] = useState<"copied" | "failed">();

  async function copyCommand() {
    setResult(undefined);
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  }

  return (
    <>
      {context && <p className={styles.text}>{context}</p>}
      <pre className={styles.command}><code>{text}</code></pre>
      <div className={styles.copy}>
        <button className={styles.secondary} type="button" onClick={copyCommand}>
          Скопировать команду
        </button>
        <p role="status">
          {result === "copied" && "Команда скопирована."}
          {result === "failed" && "Не удалось скопировать команду. Выделите текст и скопируйте его вручную."}
        </p>
      </div>
    </>
  );
}

function StepContent({ step }: { step: PlayerStep }) {
  switch (step.kind) {
    case "teacher_message":
    case "task":
      return <p className={styles.text}>{step.text}</p>;
    case "student_choice":
      return null;
    case "command":
      return <CommandContent text={step.text} context={step.context} />;
    case "ticket":
      return (
        <dl className={styles.ticket}>
          {step.customer && <div><dt>Заказчик</dt><dd>{step.customer}</dd></div>}
          {step.project && <div><dt>Проект</dt><dd>{step.project}</dd></div>}
          <div><dt>Задача</dt><dd>{step.text}</dd></div>
          {step.requirements && <div><dt>Требования</dt><dd>{step.requirements}</dd></div>}
        </dl>
      );
    case "quiz":
      return (
        <>
          {step.plan && <p className={styles.plan}>План {step.plan}</p>}
          <p className={styles.text}>{step.text}</p>
          {!!step.choices?.length && (
            <ul className={styles.choices}>
              {step.choices.map((choice, index) => <li key={index}>{choice}</li>)}
            </ul>
          )}
        </>
      );
  }
}

export function LessonPlayer({ lessonId, steps, account, courseHref, mentorEnabled, contentVersion }: {
  lessonId: string;
  steps: PlayerStep[];
  account?: { userId: string; position: number };
  courseHref: string;
  mentorEnabled: boolean;
  contentVersion: string | null;
}) {
  const storageKey = `cyber-obarg:lesson-progress:v1:${lessonId}`;
  const savedPosition = useSyncExternalStore(
    subscribeToStorage,
    () => account?.position ?? readPosition(storageKey, steps.length),
    () => account?.position ?? 0,
  );
  const [sessionPosition, setSessionPosition] = useState<number>();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const position = sessionPosition ?? savedPosition;
  const heading = useRef<HTMLHeadingElement>(null);
  const hasNavigated = useRef(false);
  const saveInProgress = useRef(false);
  const step = steps[position];

  useEffect(() => {
    if (hasNavigated.current) heading.current?.focus();
  }, [position]);

  async function moveTo(nextPosition: number) {
    if (saveInProgress.current) return;

    if (account) {
      saveInProgress.current = true;
      setSaving(true);
      setSaveError("");
      try {
        const response = await fetch("/api/progress", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lessonId,
            expectedUserId: account.userId,
            contentVersion,
            position: nextPosition,
            completedStep: nextPosition > position ? position : undefined,
          }),
        });
        if (!response.ok) {
          let message = response.status === 401
            ? "Сеанс закончился. Войдите снова, чтобы сохранить прогресс."
            : "Не удалось сохранить шаг. Попробуйте ещё раз.";
          if (response.status === 409) {
            const conflict = await response.json() as { code?: string };
            if (conflict.code === "account_changed") {
              message = "Аккаунт изменился. Обновите страницу, чтобы продолжить.";
            } else if (conflict.code === "content_changed") {
              message = "Материалы обновились. Обновите страницу, чтобы продолжить.";
            }
          }
          setSaveError(message);
          return;
        }
      } catch {
        setSaveError("Не удалось сохранить шаг. Попробуйте ещё раз.");
        return;
      } finally {
        saveInProgress.current = false;
        setSaving(false);
      }
    } else {
      try {
        window.localStorage.setItem(storageKey, String(nextPosition));
      } catch {
        // Session state keeps navigation working without browser storage.
      }
    }
    hasNavigated.current = true;
    setSessionPosition(nextPosition);
  }

  const status = (
    <>
      {saving && <p className={styles.saveStatus} role="status">Сохраняем шаг…</p>}
      {saveError && <p className={styles.saveStatus} role="alert">{saveError}</p>}
    </>
  );

  if (!step) {
    return (
      <section className={styles.card} aria-labelledby="step-title">
        <h2 id="step-title" ref={heading} tabIndex={-1}>Урок завершён</h2>
        <div className={styles.actions}>
          <Link className={styles.primary} href={courseHref}>Вернуться к карте курса</Link>
          <button className={styles.secondary} type="button" aria-disabled={saving}
            onClick={() => moveTo(position - 1)}>
            К последнему шагу
          </button>
        </div>
        {status}
      </section>
    );
  }

  return (
    <>
      <div className={styles.progress}>
        <span id="step-progress">Шаг {position + 1} из {steps.length}</span>
        <progress aria-labelledby="step-progress" value={position + 1} max={steps.length} />
      </div>
      <section className={styles.card} aria-labelledby="step-title">
        <h2 id="step-title" ref={heading} tabIndex={-1}>{headings[step.kind]}</h2>
        <StepContent key={position} step={step} />
        <div className={styles.actions} role="group" aria-label="Переход между шагами">
          <button className={styles.primary} type="button" aria-disabled={saving}
            onClick={() => moveTo(position + 1)}>
            {step.kind === "student_choice"
              ? step.label
              : position + 1 === steps.length ? "Завершить урок" : "Далее"}
          </button>
          {position > 0 && (
            <button className={styles.secondary} type="button" aria-disabled={saving}
              onClick={() => moveTo(position - 1)}>
              Назад
            </button>
          )}
        </div>
        {status}
      </section>
      {mentorEnabled && <MentorPanel lessonId={lessonId} step={position} userId={account?.userId} />}
    </>
  );
}
