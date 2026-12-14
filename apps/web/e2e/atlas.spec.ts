import { writeFile } from "node:fs/promises";
import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";

async function checkScreen(page: Page, testInfo: TestInfo, name: string) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const screenshot = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path: screenshot, fullPage: true, animations: "disabled" });

  const { violations } = await new AxeBuilder({ page }).analyze();
  await writeFile(testInfo.outputPath(`${name}.axe.json`), JSON.stringify(violations, null, 2));
  const critical = violations.filter(({ impact }) => impact === "critical");
  expect(critical.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) })))
    .toEqual([]);

  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function tabTo(page: Page, link: Locator) {
  for (let step = 0; step < 32; step += 1) {
    await page.keyboard.press("Tab");
    if (await link.evaluate((element) => document.activeElement === element)) {
      return;
    }
  }
  await expect(link).toBeFocused();
}

test("tree shows the initial directions", async ({ page }, testInfo) => {
  await page.goto("/");
  const tree = page.getByRole("navigation", { name: "Ветки дерева" });
  const list = page.getByRole("navigation", { name: "Направления", exact: true });

  for (const navigation of [tree, list]) {
    await expect(navigation.getByRole("link")).toHaveCount(11);
    await expect(navigation.getByRole("link", { name: /Linux.*Доступна/ })).toHaveCount(1);
    await expect(navigation.getByRole("link", { name: /Скоро/ })).toHaveCount(10);
  }
  await checkScreen(page, testInfo, "tree");
});

test("start link opens the Linux map", async ({ page }, testInfo) => {
  await page.goto("/");
  const start = page.getByRole("link", { name: "Начать с Linux" });
  await tabTo(page, start);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/branches\/linux\/?$/);
  await expect(page.getByRole("heading", { name: "Linux", level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "Первый урок" })).toContainText(/WordPress/i);
  await expect(page.getByRole("region", { name: "Практика" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Итоговые тесты" }).getByRole("listitem"))
    .toHaveCount(8);
  await checkScreen(page, testInfo, "linux");
});

for (const navigationName of ["Ветки дерева", "Направления"]) {
  test(`keyboard opens a branch from ${navigationName}`, async ({ page }) => {
    await page.goto("/");
    const navigation = page.getByRole("navigation", { name: navigationName, exact: true });
    const python = navigation.getByRole("link", { name: /Python.*Скоро/ });
    await tabTo(page, python);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#branch-python$/);
    await expect(page.getByRole("article", { name: "Python" })).toBeVisible();
  });
}

test("reduced motion disables the highlighted SVG path animation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const highlightedPath = page.locator("svg path[data-state='available']");
  await expect(highlightedPath).not.toHaveCSS("animation-name", "none");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(highlightedPath).toHaveCSS("animation-name", "none");
});
