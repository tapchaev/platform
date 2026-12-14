import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentStaff } from "../../lib/admin/authorization";
import { ContentForm } from "./content-form";
import styles from "./admin.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Управление ветками · CYBER.OBARG",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const staff = await getCurrentStaff("teacher");
  if (!staff) notFound();

  return (
    <main className={styles.page}>
      <Link href="/">К дереву направлений</Link>
      <h1>Управление ветками</h1>
      <ContentForm canPublish={staff.role === "admin"} />
    </main>
  );
}
