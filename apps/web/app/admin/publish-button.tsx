"use client";

import { useState } from "react";
import styles from "./admin.module.css";

export function PublishButton({ version }: { version: string }) {
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; message: string }>();

  async function publish() {
    setPending(true);
    setNotice(undefined);
    try {
      const response = await fetch("/api/admin/content/publish", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ version }),
      });
      if (!response.ok) {
        const { error } = await response.json() as { error?: string };
        throw new Error(error ?? "Не удалось опубликовать сборку.");
      }
      setNotice({ ok: true, message: "Версия опубликована." });
    } catch (error) {
      setNotice({ ok: false, message: error instanceof Error ? error.message : "Не удалось опубликовать сборку." });
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <button className={styles.button} type="button" onClick={publish} disabled={pending}>
        {pending ? "Публикуем…" : "Опубликовать"}
      </button>
      {notice && <p role={notice.ok ? "status" : "alert"}>{notice.message}</p>}
    </div>
  );
}
