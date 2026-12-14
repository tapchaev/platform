import { randomUUID } from "node:crypto";
import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import linux from "../../../content/build/linux.json";

test("restores account progress after login and awards XP only once per step", async ({ page }) => {
  const lessonUrl = "/branches/linux/lessons/linux-1";
  const email = `learner-${randomUUID()}@example.test`;
  const password = "Test passphrase for Linux lessons 42";
  const progress = page.getByRole("progressbar");
  const advance = page.getByRole("group", { name: "Переход между шагами" }).getByRole("button").first();
  const xp = page.getByRole("banner").getByText(/^[0-9\s]+ XP$/);
  const achievements = page.getByRole("region", { name: "Личные достижения" });
  const streak = achievements.getByRole("definition").filter({ hasText: /^1$/ });

  await page.goto(lessonUrl);
  await advance.press("Enter");
  await expect(progress).toHaveAttribute("value", "2");

  await page.goto("/");
  await page.getByRole("link", { name: "Войти", exact: true }).press("Enter");
  await page.getByRole("link", { name: "Создать аккаунт" }).press("Enter");
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter(({ impact }) => impact === "serious" || impact === "critical").map(({ id }) => id))
    .toEqual([]);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Пароль").fill(password);
  await page.getByRole("button", { name: "Создать аккаунт" }).press("Enter");
  await expect(xp).toHaveText("0 XP");
  await expect(achievements.getByText("Новичок", { exact: true })).toBeVisible();
  await expect(achievements.getByText("Следующий ранг при 100 XP")).toBeVisible();
  await expect(achievements.getByRole("heading", { name: "Бейджи за пройденные уроки (0)" })).toBeVisible();

  await page.getByRole("link", { name: "Начать с Linux" }).press("Enter");
  await page.getByRole("region", { name: "Первый урок" })
    .getByRole("link", { name: /Установка Wordpress/i }).press("Enter");
  await expect(progress).toHaveAttribute("value", "1");

  await page.route("**/api/progress", (route) => route.fulfill({ status: 503 }), { times: 1 });
  await advance.press("Enter");
  await expect(page.getByRole("region", { name: "CYBER.OBARG" }).getByRole("alert"))
    .toHaveText("Не удалось сохранить шаг. Попробуйте ещё раз.");
  await expect(progress).toHaveAttribute("value", "1");
  await advance.press("Enter");
  await expect(progress).toHaveAttribute("value", "2");

  await page.getByRole("link", { name: "К карте Linux" }).press("Enter");
  await page.getByRole("link", { name: "К дереву направлений" }).press("Enter");
  await expect(xp).toHaveText(/^[1-9][0-9\s]* XP$/);
  const earnedXp = (await xp.innerText()).trim();
  await expect(streak).toBeVisible();
  await expect(achievements.getByText("0 / 1", { exact: true })).toBeVisible();
  const accountAudit = await new AxeBuilder({ page }).analyze();
  expect(accountAudit.violations.filter(({ impact }) => impact === "serious" || impact === "critical")
    .map(({ id }) => id)).toEqual([]);
  await expect(page.getByRole("navigation", { name: "Направления", exact: true })
    .getByRole("link", { name: /Linux.*В процессе/ })).toBeVisible();
  await page.getByRole("button", { name: "Выйти" }).press("Enter");
  await expect(page.getByRole("link", { name: "Войти", exact: true })).toBeVisible();
  await expect(xp).toHaveCount(0);
  await expect(achievements).toHaveCount(0);

  await page.goto(lessonUrl);
  await expect(progress).toHaveAttribute("value", "2");
  await advance.press("Enter");
  await expect(progress).toHaveAttribute("value", "3");

  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Пароль").fill(password);
  await page.getByRole("button", { name: "Войти" }).press("Enter");
  await expect(xp).toHaveText(earnedXp);
  await expect(streak).toBeVisible();
  await expect(achievements.getByText("Новичок", { exact: true })).toBeVisible();
  await expect(achievements.getByRole("heading", { name: "Бейджи за пройденные уроки (0)" })).toBeVisible();
  await page.goto(lessonUrl);
  await expect(progress).toHaveAttribute("value", "2");

  await page.getByRole("button", { name: "Назад" }).press("Enter");
  await expect(progress).toHaveAttribute("value", "1");
  await advance.press("Enter");
  await expect(progress).toHaveAttribute("value", "2");
  await page.goto("/");
  await expect(xp).toHaveText(earnedXp);
  await expect(streak).toBeVisible();
});

test("shows one badge only after completing every step of a Linux lesson", async ({ page }) => {
  const lesson = linux.modules.flatMap(({ lessons }) => lessons).find(({ id }) => id === "linux-39");
  if (!lesson) throw new Error("Linux lesson 39 is missing from the test content");

  await page.goto("/register");
  await page.getByLabel("Email").fill(`learner-${randomUUID()}@example.test`);
  await page.getByLabel("Пароль").fill("Test passphrase for Linux lessons 42");
  await page.getByRole("button", { name: "Создать аккаунт" }).press("Enter");
  await expect(page.getByRole("button", { name: "Выйти" })).toBeVisible();

  const session = await page.request.get("/api/auth/session");
  expect(session.ok()).toBe(true);
  const { user } = await session.json();
  const saveStep = (completedStep: number) => page.request.put("/api/progress", {
    data: { expectedUserId: user.id, lessonId: lesson.id, position: completedStep + 1, completedStep },
  });

  const lastStep = lesson.steps.length - 1;
  for (let step = 0; step < lastStep; step++) {
    const response = await saveStep(step);
    expect(response.ok(), `step ${step + 1} was saved`).toBe(true);
  }
  await page.reload();
  const achievements = page.getByRole("region", { name: "Личные достижения" });
  await expect(achievements.getByRole("heading", { name: "Бейджи за пройденные уроки (0)" })).toBeVisible();

  const complete = await saveStep(lastStep);
  expect(complete.ok()).toBe(true);
  const repeat = await saveStep(lastStep);
  expect(repeat.ok()).toBe(true);
  await page.reload();
  await expect(achievements.getByRole("heading", { name: "Бейджи за пройденные уроки (1)" })).toBeVisible();
  await expect(achievements.getByRole("listitem").filter({ hasText: lesson.title })).toHaveCount(1);
  await expect(achievements.getByText("Практик", { exact: true })).toBeVisible();
  await expect(achievements.getByText("Следующий ранг при 300 XP")).toBeVisible();
});

test("keeps an open lesson from writing progress after switching accounts in another tab", async ({ page, context }) => {
  const lessonUrl = "/branches/linux/lessons/linux-1";
  const firstEmail = `learner-${randomUUID()}@example.test`;
  const secondEmail = `learner-${randomUUID()}@example.test`;
  const password = "Test passphrase for Linux lessons 42";
  const secondTab = await context.newPage();
  const xp = secondTab.getByRole("banner").getByText(/^[0-9\s]+ XP$/);
  const progress = page.getByRole("progressbar");
  const advance = page.getByRole("group", { name: "Переход между шагами" }).getByRole("button").first();

  await page.goto("/register");
  await page.getByLabel("Email").fill(firstEmail);
  await page.getByLabel("Пароль").fill(password);
  await page.getByRole("button", { name: "Создать аккаунт" }).press("Enter");
  await expect(page.getByRole("button", { name: "Выйти" })).toBeVisible();
  await page.goto(lessonUrl);
  await advance.press("Enter");
  await expect(progress).toHaveAttribute("value", "2");
  await page.getByRole("button", { name: "Назад" }).press("Enter");
  await expect(progress).toHaveAttribute("value", "1");

  await secondTab.goto("/");
  await expect(xp).toHaveText(/^[1-9][0-9\s]* XP$/);
  const firstAccountXp = (await xp.innerText()).trim();
  await secondTab.getByRole("button", { name: "Выйти" }).press("Enter");
  await expect(secondTab.getByRole("link", { name: "Войти", exact: true })).toBeVisible();
  await secondTab.goto("/register");
  await secondTab.getByLabel("Email").fill(secondEmail);
  await secondTab.getByLabel("Пароль").fill(password);
  await secondTab.getByRole("button", { name: "Создать аккаунт" }).press("Enter");
  await expect(xp).toHaveText("0 XP");

  await advance.press("Enter");
  await expect(page.getByRole("region", { name: "CYBER.OBARG" }).getByRole("alert"))
    .toHaveText("Аккаунт изменился. Обновите страницу, чтобы продолжить.");
  await expect(progress).toHaveAttribute("value", "1");

  await secondTab.reload();
  await expect(xp).toHaveText("0 XP");
  await secondTab.goto(lessonUrl);
  await expect(secondTab.getByRole("progressbar")).toHaveAttribute("value", "1");
  await secondTab.goto("/");
  await secondTab.getByRole("button", { name: "Выйти" }).press("Enter");
  await expect(secondTab.getByRole("link", { name: "Войти", exact: true })).toBeVisible();
  await secondTab.goto("/login");
  await secondTab.getByLabel("Email").fill(firstEmail);
  await secondTab.getByLabel("Пароль").fill(password);
  await secondTab.getByRole("button", { name: "Войти" }).press("Enter");
  await expect(xp).toHaveText(firstAccountXp);
  await secondTab.goto(lessonUrl);
  await expect(secondTab.getByRole("progressbar")).toHaveAttribute("value", "1");
});
