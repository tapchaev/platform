import { randomBytes } from "node:crypto";
import { access, copyFile, cp, mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = join(repo, ".env.e2e");

try {
  await access(envPath);
  console.log(".env.e2e уже существует; тестовое окружение не изменено.");
  process.exit(0);
} catch (error) {
  if (error?.code !== "ENOENT") throw error;
}

const sourceRepo = join(repo, "content/build/e2e-source");
const output = join(repo, "content/build/e2e-releases");
const content = join(sourceRepo, "content");
await mkdir(content, { recursive: true });
await Promise.all([
  cp(join(repo, "content/sources"), join(content, "sources"), { recursive: true }),
  cp(join(repo, "content/overviews"), join(content, "overviews"), { recursive: true }),
  copyFile(join(repo, "content/branches.json"), join(content, "branches.json")),
]);
await mkdir(output, { recursive: true });

const password = randomBytes(24).toString("hex");
const secret = randomBytes(32).toString("hex");
const lines = [
  `POSTGRES_TEST_PASSWORD=${password}`,
  `DATABASE_URL=postgresql://obarg_e2e:${password}@127.0.0.1:5434/obarg_e2e`,
  `AUTH_SECRET=${secret}`,
  "AUTH_URL=http://127.0.0.1:3100",
  `CONTENT_SOURCE_REPO=${sourceRepo}`,
  `CONTENT_BUILD_DIR=${output}`,
];
await writeFile(envPath, lines.join("\n") + "\n", { encoding: "utf8", flag: "wx", mode: 0o600 });
console.log("Созданы отдельные источники, каталог версий и .env.e2e для браузерных тестов.");
