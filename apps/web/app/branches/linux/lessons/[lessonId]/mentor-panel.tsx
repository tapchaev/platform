"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import styles from "./lesson.module.css";

type MentorLevel = 1 | 2 | 3 | 4;
type Hint = {
  answer: string;
  source: { href: string; title: string; step: number; endStep?: number } | null;
};

function CitationLink({ source }: { source: NonNullable<Hint["source"]> }) {
  const { href, title, step, endStep } = source;
  const location = endStep === undefined ? `шаг ${step + 1}` : `шаги ${step + 1}–${endStep + 1}`;
  return <Link className={styles.mapLink} href={href}>{title} · {location}</Link>;
}

const nextLevel: Partial<Record<MentorLevel, MentorLevel>> = { 1: 2, 2: 3, 3: 4 };
const unavailable = "Наставник временно недоступен. Попробуйте ещё раз.";

function MentorForm({ lessonId, step, userId }: { lessonId: string; step: number; userId: string }) {
  const [question, setQuestion] = useState("");
  const [commandOutput, setCommandOutput] = useState("");
  const [level, setLevel] = useState<MentorLevel | undefined>(1);
  const [hintToken, setHintToken] = useState<string>();
  const [hints, setHints] = useState<Hint[]>([]);
  const [solution, setSolution] = useState<Hint>();
  const [remainingDaily, setRemainingDaily] = useState<number>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const activeRequest = useRef<AbortController | null>(null);

  useEffect(() => () => activeRequest.current?.abort(), []);

  function resetHints() {
    setHints([]);
    setSolution(undefined);
    setLevel(1);
    setHintToken(undefined);
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (activeRequest.current || level === undefined || !question.trim()) return;

    const request = new AbortController();
    activeRequest.current = request;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/mentor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expectedUserId: userId, lessonId, step, level,
          question: question.trim(), commandOutput: commandOutput.trim() || undefined, hintToken,
        }),
        signal: request.signal,
      });
      if (!response.ok) {
        const failure = await response.json() as { code?: string; error?: string; remainingDaily?: number };
        if (typeof failure.remainingDaily === "number") setRemainingDaily(failure.remainingDaily);
        if (failure.code === "hint_sequence_required") resetHints();
        if (failure.code === "solution_unavailable") {
          setLevel(undefined);
          setHintToken(undefined);
        }
        setError(failure.error || unavailable);
        return;
      }

      const { answer, source, remainingDaily, nextHintToken } = await response.json() as Hint & {
        remainingDaily: number;
        nextHintToken?: string;
      };
      if (level === 4) setSolution({ answer, source });
      else setHints((current) => [...current, { answer, source }]);
      setRemainingDaily(remainingDaily);
      setHintToken(nextHintToken);
      setLevel(nextHintToken ? nextLevel[level] : undefined);
    } catch {
      if (!request.signal.aborted) setError(unavailable);
    } finally {
      activeRequest.current = null;
      if (!request.signal.aborted) setPending(false);
    }
  }

  const buttonLabel = level === 4
    ? "Показать готовое решение — 3 из дневного лимита"
    : level === undefined ? "Измените вопрос для новой подсказки" : `Подсказка ${level}`;

  return (
    <>
      <form className={styles.mentorForm} onSubmit={submit}>
        <label>
          Вопрос по уроку
          <textarea name="question" required maxLength={500} rows={2} readOnly={pending}
            value={question} onChange={(event) => {
              setQuestion(event.target.value);
              resetHints();
            }} />
        </label>
        <label>
          Вывод команды (необязательно)
          <textarea name="commandOutput" maxLength={1500} rows={2} readOnly={pending}
            aria-describedby="mentor-output-note" value={commandOutput} onChange={(event) => {
              setCommandOutput(event.target.value);
              resetHints();
            }} />
        </label>
        <p id="mentor-output-note" className={styles.mentorNote}>Уберите из вывода пароли, ключи и личные данные.</p>
        <button type="submit" className={styles.secondary} aria-disabled={pending || !question.trim() || level === undefined}>
          {buttonLabel}
        </button>
      </form>
      {error && <p className={styles.mentorNote} role="alert">{error}</p>}
      <div role="status" className={styles.mentorStatus}>
        {pending && (
          <p className={styles.mentorNote}>
            {level === 4 ? "Наставник готовит решение…" : "Наставник готовит подсказку…"}
          </p>
        )}
        {hints.length > 0 && (
          <ol className={styles.mentorHints}>
            {hints.map(({ answer, source }, index) => (
              <li key={index}>
                <p>{answer}</p>
                {source && <CitationLink source={source} />}
              </li>
            ))}
          </ol>
        )}
        {solution && (
          <section aria-labelledby="mentor-solution-title" className={styles.mentorSolution}>
            <h3 id="mentor-solution-title">Готовое решение</h3>
            <p>{solution.answer}</p>
            {solution.source && <CitationLink source={solution.source} />}
          </section>
        )}
        {level === undefined && hints.length === 3 && !solution && !error && (
          <p className={styles.mentorNote}>Для этого вопроса нет подтверждённого готового решения.</p>
        )}
        {remainingDaily !== undefined && <p className={styles.mentorNote}>Подсказок на сегодня: {remainingDaily}</p>}
      </div>
    </>
  );
}

export function MentorPanel({ lessonId, step, userId }: { lessonId: string; step: number; userId?: string }) {
  return (
    <section className={styles.card} aria-labelledby="mentor-title">
      <h2 id="mentor-title">Наставник</h2>
      {userId
        ? <MentorForm key={step} lessonId={lessonId} step={step} userId={userId} />
        : <Link className={styles.mapLink} href="/login">Войдите, чтобы спросить наставника</Link>}
    </section>
  );
}
