import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const baseURL = "http://127.0.0.1:3100";
const outputDir = "test-results/lighthouse";
const minimumScore = 0.9;
const categories = ["performance", "accessibility"];

mkdirSync(outputDir, { recursive: true });

for (const [name, path] of [["tree", "/"], ["linux", "/branches/linux"]]) {
  const output = join(outputDir, `${name}.json`);
  const result = spawnSync("lighthouse", [
    `${baseURL}${path}`,
    "--form-factor=mobile",
    "--chrome-flags=--headless",
    `--only-categories=${categories.join(",")}`,
    "--output=json",
    `--output-path=${output}`,
    "--no-enable-error-reporting",
    "--quiet",
  ], { stdio: "inherit", timeout: 120_000 });

  if (result.status !== 0) {
    console.error(`${path}: Lighthouse failed (${result.error?.message ?? result.signal ?? result.status})`);
    process.exitCode = 1;
    continue;
  }

  const report = JSON.parse(readFileSync(output, "utf8"));
  if (report.runtimeError) {
    console.error(`${path}: ${report.runtimeError.message}`);
    process.exitCode = 1;
    continue;
  }

  for (const category of categories) {
    const score = report.categories?.[category]?.score;
    if (typeof score !== "number" || score < minimumScore) {
      process.exitCode = 1;
    }
    console.log(`${path} ${category}: ${typeof score === "number" ? Math.round(score * 100) : "n/a"} / 100`);
  }
}
