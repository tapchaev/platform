import { randomUUID } from "node:crypto";
import { mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { expect, test } from "@playwright/test";
import postgres from "postgres";

async function readOptional(path: string) {
  try {
    return await readFile(path);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
    throw error;
  }
}

test("publishes a branch built from files and retains it after invalid input", async ({ page }, testInfo) => {
  const { RUN_ADMIN_E2E, CONTENT_SOURCE_REPO, CONTENT_BUILD_DIR, DATABASE_URL } = process.env;
  test.skip(RUN_ADMIN_E2E !== "1" || !CONTENT_SOURCE_REPO || !CONTENT_BUILD_DIR || !DATABASE_URL,
    "Set RUN_ADMIN_E2E=1 and configure a separate test DB and content directories.");
  test.skip(testInfo.project.name !== "1440px", "One worker owns the shared publication pointer.");
  test.setTimeout(60_000);

  const database = new URL(DATABASE_URL!);
  if (!["127.0.0.1", "localhost"].includes(database.hostname) || database.port !== "5434") {
    throw new Error("Admin E2E requires the dedicated test PostgreSQL on loopback:5434.");
  }
  const projectRepo = await realpath(resolve(process.cwd(), "../.."));
  const sourceRepo = await realpath(resolve(projectRepo, CONTENT_SOURCE_REPO!));
  const output = resolve(projectRepo, CONTENT_BUILD_DIR!);
  if (sourceRepo === projectRepo || output === join(projectRepo, "content/build")) {
    throw new Error("Admin E2E requires isolated source and build directories.");
  }

  const sql = postgres(DATABASE_URL!, { max: 1 });
  const suffix = randomUUID();
  const email = `editor-${suffix}@example.test`;
  const branchId = `sample-${suffix}`;
  const title = `Тестовая ветка ${suffix}`;
  const lessonTitle = "Тестовый урок";
  const lessonText = "Этот урок добавлен только из файлов.";
  const branch = join(sourceRepo, "content/sources", branchId);
  const config = join(sourceRepo, "content/branches.json");
  const pointer = join(output, "published.json");

  const [previousConfig, previousPointer] = await Promise.all([readFile(config), readOptional(pointer)]);
  let branchCreated = false;
  try {
    await page.goto("/register");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Пароль").fill("Test passphrase for content 42");
    await page.getByRole("button", { name: "Создать аккаунт" }).press("Enter");
    await expect(page.getByRole("button", { name: "Выйти" })).toBeVisible();
    const updated = await sql`update users set role = 'teacher' where email = ${email} returning id`;
    expect(updated).toHaveLength(1);

    await mkdir(branch);
    branchCreated = true;
    await writeFile(join(branch, "lessons.txt"),
      `${title}\n📚 Lesson: ${lessonTitle} (1 of 1)\nУЧИТЕЛЬ\n${lessonText}\n`);
    await writeFile(config, JSON.stringify({
      ...JSON.parse(previousConfig.toString("utf8")),
      [branchId]: { title, prerequisiteGroups: [] },
    }));

    await page.goto("/admin");
    await page.getByRole("button", { name: "Собрать из файлов" }).click();
    await page.getByRole("link", { name: "Предпросмотр" }).click();
    await page.getByRole("link", { name: title }).click();
    await page.getByRole("link", { name: lessonTitle }).click();
    await expect(page.getByText(lessonText)).toBeVisible();
    await expect(page.getByRole("button", { name: "Опубликовать" })).toHaveCount(0);
    expect((await page.request.get(`/branches/${branchId}`)).status()).toBe(404);
    expect(await readOptional(pointer)).toEqual(previousPointer);

    await sql`update users set role = 'admin' where email = ${email}`;
    await page.reload();
    await page.getByRole("button", { name: "Опубликовать" }).click();
    await expect(page.getByText("Версия опубликована.")).toBeVisible();
    const published = await readFile(pointer);

    await page.goto("/");
    const publicLink = page.getByRole("navigation", { name: "Направления", exact: true })
      .getByRole("link", { name: new RegExp(title) });
    await publicLink.click();
    await page.getByRole("link", { name: lessonTitle }).click();
    await expect(page.getByText(lessonText)).toBeVisible();

    await writeFile(join(branch, "lessons.txt"), "Материалы без заголовков уроков");
    await page.goto("/admin");
    await page.getByRole("button", { name: "Собрать из файлов" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Сборка не прошла проверку");
    expect(await readFile(pointer)).toEqual(published);

    await page.goto(`/branches/${branchId}/lessons/${branchId}-1`);
    await expect(page.getByText(lessonText)).toBeVisible();
  } finally {
    try {
      await Promise.all([
        writeFile(config, previousConfig),
        previousPointer ? writeFile(pointer, previousPointer) : rm(pointer, { force: true }),
        branchCreated && rm(branch, { recursive: true, force: true }),
        sql`delete from users where email = ${email}`,
      ]);
    } finally {
      await sql.end();
    }
  }
});
