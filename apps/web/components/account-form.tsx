"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { signIn } from "next-auth/react";
import styles from "./account-form.module.css";

export function AccountForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const registering = mode === "register";
  const title = registering ? "Создать аккаунт" : "Войти";
  const [email, setEmail] = useState("");
  const [error, submit, pending] = useActionState(async (_: string, data: FormData) => {
    const submittedEmail = String(data.get("email") ?? "");
    const password = String(data.get("password") ?? "");

    try {
      if (registering) {
        const response = await fetch("/api/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: submittedEmail, password }),
        });
        if (!response.ok) {
          const result = await response.json() as { error?: string };
          return result.error ?? "Не удалось создать аккаунт.";
        }
      }

      const result = await signIn("credentials", {
        email: submittedEmail, password, redirect: false, redirectTo: "/",
      });
      if (!result?.ok || result.error) {
        return registering
          ? "Аккаунт создан. Войдите с указанным email и паролем."
          : "Не удалось войти. Проверьте email и пароль.";
      }
    } catch {
      return "Сервис недоступен. Попробуйте ещё раз.";
    }

    router.replace("/");
    router.refresh();
    return "";
  }, "");

  return (
    <main className={styles.page}>
      <Link className={styles.link} href="/">К Древу Инженера</Link>
      <section className={styles.card} aria-labelledby="account-title">
        <h1 id="account-title">{title}</h1>
        <form className={styles.form} action={submit}>
          <label>
            Email
            <input name="email" type="email" autoComplete="email" required maxLength={254}
              value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <div className={styles.password}>
            <label htmlFor="account-password">Пароль</label>
            <input id="account-password" name="password" type="password"
              autoComplete={registering ? "new-password" : "current-password"} required
              minLength={registering ? 12 : undefined} maxLength={128}
              aria-describedby={registering ? "password-hint" : undefined} />
            {registering && <span className={styles.hint} id="password-hint">От 12 до 128 символов</span>}
          </div>
          <button type="submit" disabled={pending}>{title}</button>
          {error && <p role="alert">{error}</p>}
        </form>
        {registering ? (
          <p>Уже есть аккаунт? <Link className={styles.link} href="/login">Войти</Link></p>
        ) : (
          <p>Впервые здесь? <Link className={styles.link} href="/register">Создать аккаунт</Link></p>
        )}
      </section>
    </main>
  );
}
