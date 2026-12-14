import { randomUUID } from "node:crypto";
import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function checkLessonScreen(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const severe = violations.filter(({ impact }) => impact === "serious" || impact === "critical");
  expect(severe.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) })))
    .toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(await page.evaluate(() => document.documentElement.clientWidth));
}

async function checkCommandCopy(page: Page, expected: string) {
  // Keep the test independent of the host clipboard and exercise denied writes.
  const clipboard = await page.evaluateHandle(() => {
    const state = { blocked: true, text: "" };
    Object.defineProperty(navigator, "clipboard", {
      value: {
        async writeText(text: string) {
          if (state.blocked) throw new DOMException("Clipboard denied", "NotAllowedError");
          state.text = text;
        },
      },
    });
    return state;
  });
  const command = page.getByRole("region", { name: "Команда" });
  const button = command.getByRole("button", { name: "Скопировать команду" });
  const status = command.getByRole("status");

  await expect(command.getByRole("heading", { name: "Команда" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(status).toContainText("Не удалось скопировать команду.");

  await clipboard.evaluate((state) => { state.blocked = false; });
  await page.keyboard.press("Enter");
  await expect(status).toHaveText("Команда скопирована.");
  expect(await clipboard.evaluate((state) => state.text)).toBe(expected);
  await clipboard.dispose();
}

test("completes Linux lesson 1 from the course map", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/branches/linux");
  await expect(page.locator("a[href^='/branches/linux/lessons/linux-']")).toHaveCount(49);

  const firstLesson = page.getByRole("region", { name: "Первый урок" })
    .getByRole("link", { name: /Установка Wordpress/i });
  await firstLesson.press("Enter");
  await expect(page).toHaveURL(/\/branches\/linux\/lessons\/linux-1$/);
  await expect(page.getByRole("heading", { name: /Установка Wordpress/i, level: 1 })).toBeVisible();
  const heading = page.locator("#step-title");
  await expect(heading).toHaveText("CYBER.OBARG");
  await expect(page.getByRole("region", { name: "CYBER.OBARG" }))
    .toContainText(/устанавливать WordPress/i);

  const progress = page.getByRole("progressbar");
  const total = Number(await progress.getAttribute("max"));
  expect(total).toBeGreaterThan(40);
  await expect(progress).toHaveAccessibleName(`Шаг 1 из ${total}`);
  await checkLessonScreen(page);

  const actions = page.getByRole("group", { name: "Переход между шагами" });
  const advance = actions.getByRole("button").first();
  await advance.press("Enter");
  await expect(progress).toHaveAccessibleName(`Шаг 2 из ${total}`);
  await expect(heading).toHaveText("Ваша реплика");
  await expect(heading).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(advance).toBeFocused();
  await expect(advance).toHaveAccessibleName(/Давай начнем урок/i);
  await page.keyboard.press("Enter");
  await expect(progress).toHaveAccessibleName(`Шаг 3 из ${total}`);

  await actions.getByRole("button", { name: "Назад" }).click();
  await expect(progress).toHaveAccessibleName(`Шаг 2 из ${total}`);
  await expect(heading).toBeFocused();
  await page.reload();
  await expect(progress).toHaveAccessibleName(`Шаг 2 из ${total}`);
  await expect(heading).toHaveText("Ваша реплика");
  await expect(advance).toHaveAccessibleName(/Давай начнем урок/i);
  await advance.press("Enter");

  let sawTicket = false;
  let copiedMultilineCommand = false;
  for (let step = 3; step <= total; step += 1) {
    await expect(progress).toHaveAttribute("value", String(step));
    const headingText = await heading.textContent();
    if (!sawTicket && headingText === "Заявка") {
      await expect(page.getByRole("region", { name: "Заявка" })).toContainText("Сайт-портфолио");
      sawTicket = true;
    }
    if (!copiedMultilineCommand && headingText === "Команда") {
      const code = page.locator("pre code");
      await expect(code).toBeVisible();
      const text = await code.textContent();
      if (text?.includes("\n")) {
        await checkCommandCopy(page, text);
        await checkLessonScreen(page);
        copiedMultilineCommand = true;
      }
    }
    if (step === total) {
      await expect(heading).toHaveText("Задание");
      await expect(advance).toHaveAccessibleName("Завершить урок");
    }
    await advance.press("Enter");
  }
  expect(sawTicket).toBe(true);
  expect(copiedMultilineCommand).toBe(true);
  await expect(heading).toHaveText("Урок завершён");
  await expect(heading).toBeFocused();
  await checkLessonScreen(page);
  await page.keyboard.press("Tab");
  const returnToMap = page.getByRole("link", { name: "Вернуться к карте курса" });
  await expect(returnToMap).toBeFocused();
  await page.reload();
  await expect(heading).toHaveText("Урок завершён");
  await returnToMap.press("Enter");
  await expect(page).toHaveURL(/\/branches\/linux#program$/);

  await page.getByRole("link", { name: "Часть 1. Работа с командной строкой", exact: true })
    .press("Enter");
  await expect(page).toHaveURL(/\/branches\/linux\/lessons\/linux-3$/);
  await expect(progress).toHaveAttribute("value", "1");
});

const firstLessonUrl = "/branches/linux/lessons/linux-1";
const mentorQuestion = "Для чего команда nginx -t при проверке синтаксиса конфигурации?";

async function registerMentorStudent(page: Page) {
  await page.goto("/register");
  await page.getByLabel("Email").fill(`learner-${randomUUID()}@example.test`);
  await page.getByLabel("Пароль").fill("Test passphrase for Linux lessons 42");
  await page.getByRole("button", { name: "Создать аккаунт" }).press("Enter");
  await expect(page.getByRole("button", { name: "Выйти" })).toBeVisible();
}

test("asks for mentor hints and reveals a solution once for three daily units", async ({ page, context }) => {
  const mentor = page.getByRole("region", { name: "Наставник" });
  const sentLevels: number[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/mentor") sentLevels.push(request.postDataJSON().level);
  });

  await page.goto(firstLessonUrl);
  await expect(mentor.getByRole("link", { name: "Войдите, чтобы спросить наставника" })).toHaveAttribute("href", "/login");
  await expect(mentor.getByLabel("Вопрос по уроку")).toHaveCount(0);
  expect(sentLevels).toEqual([]);

  await registerMentorStudent(page);
  await page.goto(firstLessonUrl);
  const { user } = await (await page.request.get("/api/auth/session")).json();
  const question = mentor.getByLabel("Вопрос по уроку");
  const commandOutput = "nginx: configuration file test is successful";
  const solutionButton = mentor.getByRole("button", { name: "Показать готовое решение — 3 из дневного лимита" });
  const solution = mentor.getByRole("region", { name: "Готовое решение" });
  const request = { expectedUserId: user.id, lessonId: "linux-1", step: 0, level: 4, question: mentorQuestion, commandOutput };
  const direct = await page.request.post("/api/mentor", { data: request });
  expect(direct.status()).toBe(409);
  expect(await direct.json()).toMatchObject({ code: "hint_sequence_required" });

  await question.fill(mentorQuestion);
  const output = mentor.getByLabel("Вывод команды (необязательно)");
  await output.fill(commandOutput);
  let nextHintToken: string | undefined;
  for (const level of [1, 2, 3]) {
    const reply = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/mentor");
    await mentor.getByRole("button", { name: `Подсказка ${level}`, exact: true }).press("Enter");
    const response = await reply;
    expect(response.ok()).toBe(true);
    expect(response.request().postDataJSON().hintToken).toBe(nextHintToken);
    const body = await response.json();
    expect(body).toEqual({
      answer: expect.any(String),
      remainingDaily: 20 - level,
      source: expect.objectContaining({ href: expect.stringMatching(/^\/branches\/linux\/lessons\/linux-/u), title: expect.any(String), step: expect.any(Number) }),
      nextHintToken: expect.any(String),
    });
    nextHintToken = body.nextHintToken;
    const hint = mentor.getByRole("listitem").nth(level - 1);
    await expect(hint).toContainText(body.answer);
    await expect(hint.getByRole("link")).toHaveAttribute("href", body.source.href);
    const { step, endStep } = body.source;
    await expect(hint.getByRole("link")).toContainText(
      endStep === undefined ? `шаг ${step + 1}` : `шаги ${step + 1}–${endStep + 1}`,
    );
    await expect(mentor.getByText(`Подсказок на сегодня: ${20 - level}`)).toBeVisible();
    if (level < 3) await expect(solutionButton).toHaveCount(0);
    expect(sentLevels).toEqual([1, 2, 3].slice(0, level));
  }
  await expect(solutionButton).toBeVisible();
  await expect(solution).toHaveCount(0);
  expect(sentLevels).toEqual([1, 2, 3]);
  const reply = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/mentor");
  await solutionButton.press("Enter");
  const response = await reply;
  expect(response.ok()).toBe(true);
  const solutionBody = await response.json();
  expect(solutionBody).toMatchObject({ answer: expect.stringContaining("Проверка синтаксиса"), remainingDaily: 14 });
  expect(solutionBody).not.toHaveProperty("nextHintToken");
  await expect(solution).toContainText(solutionBody.answer);
  await expect(solution.getByRole("link")).toHaveAttribute("href", solutionBody.source.href);
  await expect(mentor.getByRole("listitem")).toHaveCount(3);
  await expect(mentor.getByText("Подсказок на сегодня: 14")).toBeVisible();

  const replayData = { ...request, hintToken: nextHintToken };
  const replay = await page.request.post("/api/mentor", { data: replayData });
  expect(replay.ok()).toBe(true);
  expect(await replay.json()).toEqual(solutionBody);
  await checkLessonScreen(page);

  await output.fill("nginx: configuration file syntax is ok");
  await expect(solution).toHaveCount(0);
  await expect(solutionButton).toHaveCount(0);
  await expect(mentor.getByRole("button", { name: "Подсказка 1" })).toBeEnabled();
  await question.fill("Что проверяет systemctl?");
  await expect(mentor.getByRole("listitem")).toHaveCount(0);
  await expect(mentor.getByRole("button", { name: "Подсказка 1" })).toBeEnabled();
  await page.getByRole("group", { name: "Переход между шагами" }).getByRole("button").first().press("Enter");
  await expect(page.locator("#step-title")).toBeFocused();
  await expect(question).toBeEmpty();
  const wrongStep = await page.request.post("/api/mentor", { data: replayData });
  expect(wrongStep.status()).toBe(409);
  expect(await wrongStep.json()).toMatchObject({ code: "step_changed" });

  const secondTab = await context.newPage();
  await secondTab.goto("/");
  await secondTab.getByRole("button", { name: "Выйти" }).press("Enter");
  await expect(secondTab.getByRole("link", { name: "Войти", exact: true })).toBeVisible();
  await registerMentorStudent(secondTab);
  const wrongAccount = await page.request.post("/api/mentor", { data: replayData });
  expect(wrongAccount.status()).toBe(409);
  expect(await wrongAccount.json()).toMatchObject({ code: "account_changed" });
  expect(sentLevels).toEqual([1, 2, 3, 4]);
});

test("shows mentor failures and rejects requests from a previous account", async ({ page, context }) => {
  await registerMentorStudent(page);
  await page.goto(firstLessonUrl);
  const mentor = page.getByRole("region", { name: "Наставник" });
  const firstHint = mentor.getByRole("button", { name: "Подсказка 1", exact: true });
  await mentor.getByLabel("Вопрос по уроку").fill(mentorQuestion);
  await page.route("**/api/mentor", (route) => route.fulfill({
    status: 429, json: { error: "Слишком много запросов. Попробуйте через минуту.", remainingDaily: 15 },
  }), { times: 1 });
  await firstHint.press("Enter");
  await expect(mentor.getByRole("alert")).toHaveText("Слишком много запросов. Попробуйте через минуту.");
  await expect(mentor.getByText("Подсказок на сегодня: 15")).toBeVisible();
  await page.route("**/api/mentor", (route) => route.fulfill({ status: 503 }), { times: 1 });
  await firstHint.press("Enter");
  await expect(mentor.getByRole("alert")).toHaveText("Наставник временно недоступен. Попробуйте ещё раз.");

  const secondTab = await context.newPage();
  await secondTab.goto(firstLessonUrl);
  await secondTab.getByRole("group", { name: "Переход между шагами" }).getByRole("button").first().press("Enter");
  await expect(secondTab.getByRole("progressbar")).toHaveAttribute("value", "2");
  await firstHint.press("Enter");
  await expect(mentor.getByRole("alert")).toHaveText("Текущий шаг изменился. Обновите страницу.");

  await secondTab.goto("/");
  await secondTab.getByRole("button", { name: "Выйти" }).press("Enter");
  await expect(secondTab.getByRole("link", { name: "Войти", exact: true })).toBeVisible();
  await registerMentorStudent(secondTab);
  await firstHint.press("Enter");
  await expect(mentor.getByRole("alert")).toHaveText("Аккаунт изменился. Обновите страницу, чтобы продолжить.");
  await expect(mentor.getByRole("listitem")).toHaveCount(0);
});
