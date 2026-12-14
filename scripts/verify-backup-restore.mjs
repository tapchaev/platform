import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { closeSync, openSync } from "node:fs";
import { copyFile, cp, lstat, mkdir, mkdtemp, readFile, readdir, realpath } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { hashPassword, verifyPassword } from "../apps/web/lib/auth/credentials.ts";
import { assertBranchSchema } from "../packages/content/schema.mts";
import { readPublishedContent } from "../packages/content/versioned-content.mts";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const envFile = join(repo, ".env.e2e");
const sourceDatabase = "obarg_e2e";
const composeArgs = [
  "compose", "--project-name", "cyberobarg-e2e", "--project-directory", repo,
  "--env-file", envFile, "-f", join(repo, "compose.e2e.yaml"),
];

function runCompose(stage, args, options = {}) {
  const pipedInput = typeof options.input === "string";
  const result = spawnSync("docker", [...composeArgs, ...args], {
    cwd: repo,
    encoding: "utf8",
    timeout: 120_000,
    input: pipedInput ? options.input : undefined,
    stdio: [pipedInput ? "pipe" : options.input ?? "ignore", options.output ?? "pipe", "pipe"],
  });
  if (result.error?.code === "ENOENT") throw new Error("Установите Docker с плагином Docker Compose.");
  if (result.status !== 0) {
    const status = result.error?.code ?? result.signal ?? result.status;
    throw new Error(`${stage}: Docker Compose завершился с ошибкой (${status}).`);
  }
  return result.stdout?.trim();
}

function runPostgres(stage, command, database, args = [], options) {
  return runCompose(stage, [
    "exec", "-T", "db", "sh", "-ec",
    'PGPASSWORD="$POSTGRES_PASSWORD" exec "$@"', "postgres-client",
    command, "--host=127.0.0.1", "--username=obarg_e2e", "--no-password", `--dbname=${database}`, ...args,
  ], options);
}

function query(stage, database, sql, variables = []) {
  return runPostgres(stage, "psql", database, [
    "--no-psqlrc", "--no-align", "--tuples-only", "--quiet", "--set=ON_ERROR_STOP=1",
    ...variables.map((variable) => `--set=${variable}`),
  ], { input: sql });
}

async function loadContentDirectory() {
  let contents;
  try {
    contents = await readFile(envFile, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    throw new Error("Нет .env.e2e. Сначала подготовьте тестовое окружение по README.md.");
  }
  const env = parseEnv(contents);
  let database;
  try {
    database = new URL(env.DATABASE_URL);
  } catch {
    throw new Error("Некорректный DATABASE_URL в .env.e2e.");
  }
  assert(
    database.protocol === "postgresql:" && database.username === sourceDatabase &&
    database.host === "127.0.0.1:5434" && database.pathname === "/obarg_e2e" &&
    !database.search && !database.hash &&
    env.POSTGRES_TEST_PASSWORD && database.password === env.POSTGRES_TEST_PASSWORD,
    "В .env.e2e нужен URL тестовой БД obarg_e2e на 127.0.0.1:5434.",
  );
  const content = resolve(repo, env.CONTENT_BUILD_DIR ?? "");
  const expectedContent = join(repo, "content/build/e2e-releases");
  assert(
    content === expectedContent && await realpath(content) === join(await realpath(repo), "content/build/e2e-releases"),
    "В .env.e2e нужен отдельный каталог content/build/e2e-releases.",
  );
  return content;
}

async function backupContent(source, snapshot) {
  await mkdir(snapshot);
  const pointer = join(source, "published.json");
  assert((await lstat(pointer)).isFile(), "Указатель тестовой публикации должен быть обычным файлом.");
  await copyFile(pointer, join(snapshot, "published.json"));
  const versions = join(source, "versions");
  assert((await lstat(versions)).isDirectory(), "Каталог версий тестовой публикации отсутствует.");
  await cp(versions, join(snapshot, "versions"), {
    recursive: true,
    async filter(path) {
      if (dirname(path) === versions && !/^[0-9a-f]{64}$/u.test(relative(versions, path))) return false;
      const entry = await lstat(path);
      assert(entry.isFile() || entry.isDirectory(), "В тестовой публикации ожидаются обычные файлы.");
      return true;
    },
  });
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function verifyContent(snapshot) {
  const published = await readPublishedContent(snapshot);
  assert(published, "В копии нет опубликованной версии.");
  const versionDir = join(snapshot, "versions", published.version);
  const hashes = await Promise.all((await readdir(versionDir)).sort().map(async (name) =>
    [name, sha256(await readFile(join(versionDir, name)))],
  ));
  assert(sha256(JSON.stringify(hashes)) === published.version, "Контрольная сумма копии публикации не совпала.");

  let lesson;
  for (const { id, contentRef } of published.manifest.branches) {
    if (contentRef === undefined) continue;
    const branch = JSON.parse(await readFile(join(versionDir, contentRef), "utf8"));
    assertBranchSchema(branch);
    assert(branch.id === id, "Файл ветки не соответствует манифесту.");
    if (id === "linux") {
      lesson = branch.modules.flatMap(({ lessons }) => lessons).find(({ steps }) => steps.length > 1);
    }
  }
  assert(lesson, "В копии нет урока Linux для проверки прогресса.");
  return { lessonId: lesson.id, version: published.version };
}

async function main() {
  const content = await loadContentDirectory();
  const port = runCompose("Проверка порта тестовой БД. Запустите её по README.md", ["port", "db", "5432"]);
  assert(port === "127.0.0.1:5434", "Docker Compose не подтвердил порт тестовой БД.");

  const artifacts = join(repo, "test-results");
  await mkdir(artifacts, { recursive: true });
  const run = await mkdtemp(join(artifacts, "backup-restore-"));
  const snapshot = join(run, "content");
  await backupContent(content, snapshot);
  const { lessonId, version } = await verifyContent(snapshot);

  const userId = randomUUID();
  const email = `backup-restore-${userId}@example.test`;
  const password = randomBytes(24).toString("hex");
  const passwordHash = Buffer.from(await hashPassword(password)).toString("hex");
  const variables = [`user_id=${userId}`, `email=${email}`, `lesson_id=${lessonId}`];
  query("Запись тестового прогресса", sourceDatabase, `
    BEGIN;
    INSERT INTO users (id, email, password_hash)
    VALUES (:'user_id', :'email', convert_from(decode('${passwordHash}', 'hex'), 'UTF8'));
    INSERT INTO lesson_positions (user_id, lesson_id, position) VALUES (:'user_id', :'lesson_id', 1);
    INSERT INTO step_completions (user_id, lesson_id, step, xp) VALUES (:'user_id', :'lesson_id', 0, 10);
    COMMIT;
  `, variables);

  const dump = join(run, "database.dump");
  const output = openSync(dump, "wx", 0o600);
  try {
    runPostgres("Копирование тестовой БД", "pg_dump", sourceDatabase, ["--format=custom"], { output });
  } finally {
    closeSync(output);
  }

  const restoredDatabase = `obarg_e2e_restore_${randomUUID().replaceAll("-", "")}`;
  query("Создание отдельной БД для восстановления", "postgres", 'CREATE DATABASE :"target" TEMPLATE template0;\n', [
    `target=${restoredDatabase}`,
  ]);
  const input = openSync(dump, "r");
  try {
    runPostgres("Восстановление тестовой БД", "pg_restore", restoredDatabase, [
      "--single-transaction", "--exit-on-error", "--no-owner", "--no-acl",
    ], { input });
  } finally {
    closeSync(input);
  }

  const restoredHash = query("Чтение восстановленного аккаунта и прогресса", restoredDatabase, `
    SELECT u.password_hash
    FROM users u
    JOIN lesson_positions p ON p.user_id = u.id
    JOIN step_completions c ON c.user_id = u.id AND c.lesson_id = p.lesson_id
    WHERE u.id = :'user_id' AND u.email = :'email' AND u.role = 'student'
      AND p.lesson_id = :'lesson_id' AND p.position = 1 AND c.step = 0 AND c.xp = 10;
  `, variables);
  assert(restoredHash, "В восстановленной БД нет ожидаемого аккаунта или прогресса.");
  assert(await verifyPassword(password, restoredHash), "Проверка пароля восстановленного аккаунта не прошла.");

  console.log(`В БД ${restoredDatabase} подтверждены аккаунт, пароль, позиция урока и событие XP.`);
  console.log(`Проверена копия публикации ${version}. Артефакты: ${relative(repo, run)}.`);
}

main().catch((error) => {
  console.error(`Проверка восстановления не завершена. ${error.message}`);
  process.exitCode = 1;
});
