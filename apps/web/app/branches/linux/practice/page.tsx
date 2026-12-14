import type { Metadata } from "next";
import Link from "next/link";
import "@xterm/xterm/css/xterm.css";
import { PracticeLab } from "./practice-lab";
import styles from "./practice.module.css";

export const metadata: Metadata = {
  title: "Практика Linux · Древо Инженера",
  description: "Пять заданий по Linux в браузерном терминале с проверкой состояния.",
};

export default function LinuxPracticePage() {
  return (
    <main className={styles.page}>
      <Link className={styles.back} href="/branches/linux#practice">
        К курсу Linux
      </Link>
      <header className={styles.intro}>
        <h1>Практика Linux</h1>
        <p>Учебная симуляция в браузере. Команды меняют только состояние задания.</p>
      </header>
      <PracticeLab />
    </main>
  );
}
