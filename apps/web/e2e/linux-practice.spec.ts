import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("Linux practice checks the service and restores its initial state", async ({ page }, testInfo) => {
  await page.goto("/branches/linux");
  await page.getByRole("link", { name: "Открыть практику" }).click();
  await expect(page.getByRole("heading", { name: "Практика Linux" })).toBeVisible();

  const scenarios = page.getByLabel("Сценарий");
  await expect(scenarios.getByRole("option")).toHaveCount(5);
  await scenarios.selectOption("service");
  await expect(page.getByRole("heading", { name: "Состояние сервиса" })).toBeVisible();

  const command = page.getByRole("textbox", { name: "Команда" });
  const check = page.getByRole("button", { name: "Проверить состояние" });
  const output = page.getByRole("log", { name: "Вывод терминала" });
  const terminalRows = page.locator(".xterm-rows");
  await expect(command).toBeEnabled();

  for (const input of ["systemctl start nginx", "systemctl enable nginx", "systemctl status nginx"]) {
    await command.fill(input);
    await command.press("Enter");
  }
  await expect(output).toContainText("Active: active (running)");
  await expect(terminalRows).toContainText("Active: active (running)");
  await command.press("Tab");
  await expect(page.getByRole("button", { name: "Выполнить" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(check).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Задание выполнено.", { exact: true })).toBeVisible();

  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter(({ impact }) => impact === "critical" || impact === "serious")).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath("linux-practice.png"), fullPage: true });

  await page.getByRole("button", { name: "Начать заново" }).click();
  await expect(output).not.toContainText("Active: active (running)");
  await expect(terminalRows).not.toContainText("Active: active (running)");
  await check.click();
  await expect(page.getByText("Задание пока не выполнено.", { exact: true })).toBeVisible();
});
