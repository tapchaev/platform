"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { PublishButton } from "./publish-button";
import styles from "./admin.module.css";

export function ContentForm({ canPublish }: { canPublish: boolean }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [candidate, setCandidate] = useState<{ version: string; branchId?: string }>();

  async function build(form?: FormData) {
    setPending(true);
    setError(undefined);
    setCandidate(undefined);
    try {
      const response = await fetch("/api/admin/content/build", { method: "POST", body: form });
      const result = await response.json() as { version?: string; error?: string };
      if (!response.ok || !result.version) throw new Error(result.error ?? "Не удалось собрать материалы.");
      const branchId = form?.get("branchId");
      setCandidate({ version: result.version, branchId: typeof branchId === "string" ? branchId : undefined });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Не удалось собрать материалы.");
    } finally {
      setPending(false);
    }
  }

  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void build(new FormData(event.currentTarget));
  }

  return (
    <>
      <form className={styles.form} onSubmit={upload}>
        <h2>Загрузка материалов</h2>
        <label>
          Идентификатор ветки
          <input name="branchId" required pattern="[a-z](?:[a-z0-9\-]{0,62}[a-z0-9])?" maxLength={64} placeholder="networks" />
        </label>
        <label>
          Название ветки
          <input name="title" required maxLength={120} />
        </label>
        <label>
          Пререквизиты
          <input name="prerequisites" maxLength={2000} aria-describedby="prerequisites-hint" />
        </label>
        <p id="prerequisites-hint" className={styles.hint}>
          Перечислите идентификаторы через запятую. Варианты в одной группе разделяйте знаком |, например linux, python|golang.
        </p>
        <label>
          Материалы (.txt)
          <input name="file" type="file" accept=".txt,text/plain" required aria-describedby="materials-hint" />
        </label>
        <p id="materials-hint" className={styles.hint}>Файл UTF-8 до 3 МиБ с заголовками вида «📚 Lesson: Название (1 of 1)».</p>
        <button className={styles.button} type="submit" disabled={pending}>Загрузить и собрать</button>
      </form>

      <section className={styles.panel} aria-labelledby="rebuild-title">
        <h2 id="rebuild-title">Материалы в каталоге проекта</h2>
        <button className={styles.button} type="button" onClick={() => build()} disabled={pending}>
          Собрать из файлов
        </button>
      </section>
      {pending && <p role="status">Собираем материалы…</p>}
      {error && <p role="alert">{error}</p>}
      {candidate && (
        <section className={styles.panel} aria-labelledby="candidate-title">
          <h2 id="candidate-title">Сборка готова</h2>
          <p>Проверьте уроки перед публикацией.</p>
          <Link href={{
            pathname: `/admin/preview/${candidate.version}`,
            query: candidate.branchId ? { branch: candidate.branchId } : undefined,
          }}>Предпросмотр</Link>
          {canPublish && <PublishButton key={candidate.version} version={candidate.version} />}
        </section>
      )}
    </>
  );
}
