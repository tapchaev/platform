import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { buildLinuxContent } from "./build-linux.mts";
import { parseLinuxContent } from "./parse-linux.mts";
import { assertBranchSchema } from "./schema.mts";

const SOURCE_PATH = "content/sources/linux/linux.txt";
const REPO = fileURLToPath(new URL("../../", import.meta.url));

test("separates the exported contents from genuine lesson and module boundaries", () => {
  const raw = [
    "Курс",
    "📚 Lesson: Введение (1 of 8)",
    "← Мои курсы",
    "Сертификат",
    "Lesson List",
    "✕",
    "Часть 1. Основы",
    "☰ Уроки",
    "Next",
    "УЧИТЕЛЬ",
    "Сначала посмотрим введение.",
    "📚 Lesson: Часть 1. Основы (3 of 8)",
    "УЧИТЕЛЬ",
    "Начинаем знакомиться с терминалом.",
    " 📚 Lesson: Часть 1. Следующий раздел (5 of 8)",
    "Учитель",
    "Каждый модуль начинает нумерацию заново.",
    "📚 Lesson: Тест 1 (7 of 8)",
    "Учитель",
    "Последняя строка без перевода",
  ].join("\n");
  const { branch, coverage } = parseLinuxContent(raw, "fixture.txt", 8);
  assert.deepEqual(branch.modules.map(({ title }) => title), [
    "Введение", "Часть 1. Основы", "Часть 1. Следующий раздел", "Итоговые тесты",
  ]);
  const lessons = branch.modules.flatMap((module) => module.lessons);
  assert.deepEqual(lessons.map(({ sourceOrdinal }) => sourceOrdinal), [1, 3, 5, 7]);
  assert.deepEqual(lessons.map(({ sourceSpan }) => [sourceSpan.startLine, sourceSpan.endLine]), [
    [2, 11], [12, 14], [15, 17], [18, 20],
  ]);
  assert.equal(lessons[0].steps[0].sourceText, "Сначала посмотрим введение.");
  assert.equal(lessons[3].steps.at(-1)?.sourceText, "Последняя строка без перевода");
  assert.equal(coverage.sourceLineCount, 20);
  assert.equal(coverage.sourceTitle, "Курс");
  assert.equal(coverage.structure, 5);
  assert.equal(coverage.markup, 11);
  assert.equal(coverage.steps, 4);
});

test("classifies dialogue, copy markers, a complete ticket, and a project", () => {
  const raw = [
    "Курс",
    "📚 Lesson: Диалог и терминал (1 of 2)",
    "  Учитель",
    " УЧИТЕЛЬ",
    "  Значок 📋 внутри реплики сохраняется.",
    "  👨‍🎓",
    "  Ученик",
    "  Начнём. (кнопка/ученик)",
    "  Продолжим. (кнопка/ученик)",
    "  Учитель",
    "  **Заказчик:** Студия",
    "  **Проект:** Сайт",
    "  **Задача:** Подготовить сервер.",
    "",
    "  **Требования:**",
    "  1. Сохранить настройки.",
    "  2. Проверить состояние.",
    "",
    "  Проект: Черновик",
    "  Это поле без связанной задачи.",
    "",
    "  BASH",
    "  echo first",
    "    echo second",
    "  📋",
    "",
    "  mkdir backup",
    "    touch backup/report",
    "  📋",
    "  cat <<'END'",
    "  first",
    "",
    "  second",
    "  END",
    "  📋",
    "  📋 Project: Резервная копия (2 of 2)",
    "  Сделайте резервную копию.",
    "",
  ].join("\n");
  const { branch, coverage } = parseLinuxContent(raw, "fixture.txt", 2);
  const steps = branch.modules[0].lessons[0].steps;
  assert.deepEqual(steps.map(({ kind }) => kind), [
    "teacher_message", "student_choice", "student_choice", "ticket", "teacher_message", "command", "command",
    "command", "task", "task",
  ]);
  const [teacher, choice, nextChoice, ticket, projectField, tagged, standalone, heredoc, project] = steps;
  assert.equal(teacher.kind === "teacher_message" && teacher.text, "  Значок 📋 внутри реплики сохраняется.");
  assert.equal(choice.kind === "student_choice" && choice.label, "  Начнём.");
  assert.equal(nextChoice.kind === "student_choice" && nextChoice.label, "  Продолжим.");
  assert.equal(choice.kind === "student_choice" && choice.nextStepId, nextChoice.id);
  assert.equal(choice.sourceText.split("\n")[0], "  👨‍🎓");
  assert.equal(ticket.kind === "ticket" && ticket.project, "Сайт");
  assert.equal(ticket.kind === "ticket" && ticket.requirements, "  1. Сохранить настройки.\n  2. Проверить состояние.");
  assert.match(projectField.sourceText, /Проект: Черновик/u);
  assert.equal(tagged.kind === "command" && tagged.command, "  echo first\n    echo second");
  assert.equal(tagged.kind === "command" && tagged.context, "BASH");
  assert.equal(standalone.kind === "command" && standalone.command, "  mkdir backup\n    touch backup/report");
  assert.equal(heredoc.kind === "command" && heredoc.command, "  cat <<'END'\n  first\n\n  second\n  END");
  assert.equal(project.kind === "task" && project.instructions, "Резервная копия");
  assert.equal(coverage.unrecognizedCount, 0);
});

test("keeps explicitly marked student choices and test plans without duplicate lines", () => {
  const raw = [
    "Курс",
    "Это нераспознанная строка перед уроком.",
    "📚 Lesson: Тест 1 (1 of 2)",
    "Продолжим. (кнопка/ученик)",
    "",
    "  ## План A",
    "  Проверьте службы.",
    "  ## План Б",
    "  Ознакомьтесь со справкой.",
    "УЧИТЕЛЬ",
    "Финиш",
  ].join("\r\n");
  const { branch, coverage } = parseLinuxContent(raw, "fixture.txt", 2);
  const steps = branch.modules[0].lessons[0].steps;
  assert.deepEqual(steps.map(({ kind }) => kind), ["student_choice", "quiz", "quiz", "teacher_message"]);
  const [choice, planA, planB] = steps;
  assert.equal(choice.kind === "student_choice" && choice.label, "Продолжим.");
  assert.equal(planA.kind === "quiz" && planA.plan, "A");
  assert.equal(planA.sourceText, "  ## План A\r\n  Проверьте службы.\r");
  assert.equal(planB.kind === "quiz" && planB.plan, "B");
  assert.deepEqual(coverage.unrecognized, [{ path: "fixture.txt", line: 2, text: "Это нераспознанная строка перед уроком.\r" }]);
  assert.equal(coverage.steps + coverage.structure + coverage.markup + coverage.unrecognizedCount, coverage.nonEmpty);
});

test("keeps real hints and answers while removing the empty export footer", () => {
  const raw = [
    "Курс",
    "📚 Lesson: Практика (1 of 2)",
    "УЧИТЕЛЬ",
    "💡 Подсказка",
    "",
    "Посмотри состояние службы.",
    "✅ Ответ",
    "",
    "Служба активна.",
    "",
    "📋 Project: Проверка состояния (2 of 2)",
    "➤",
    "💡 Подсказка",
    "✅ Ответ",
    "",
    "Выполни эту команду:",
    "",
    "inspect-service status",
    "📋",
    "➤",
    "💡 Подсказка",
    "✅ Ответ",
    "",
    "ГЛАВА 2",
  ].join("\n");
  const { branch, coverage } = parseLinuxContent(raw, "fixture.txt", 2);
  const steps = branch.modules[0].lessons[0].steps;
  assert.match(steps[0].sourceText, /💡 Подсказка\n\nПосмотри состояние службы\.\n✅ Ответ\n\nСлужба активна\./u);
  assert.match(steps[2].sourceText, /➤\n💡 Подсказка\n✅ Ответ\n\nВыполни эту команду:/u);
  assert.equal(steps[3].kind, "command");
  assert.equal(steps[3].kind === "command" && steps[3].command, "inspect-service status");
  assert.equal(coverage.markup, 5);
  assert.equal(coverage.unrecognizedCount, 0);
});

test("rejects unknown fields and a step with an invalid kind in the output schema", () => {
  const { branch } = parseLinuxContent([
    "Курс",
    "📚 Lesson: Введение (1 of 2)",
    "Учитель",
    "Проверим схему.",
  ].join("\n"), "fixture.txt", 2);
  assert.doesNotThrow(() => assertBranchSchema(branch));
  const invalidStep = structuredClone(branch);
  Object.assign(invalidStep.modules[0].lessons[0].steps[0], { extraField: true });
  assert.throws(() => assertBranchSchema(invalidStep), /steps\[0\]\.extraField: unknown property/u);

  const invalidKind = structuredClone(branch);
  Object.assign(invalidKind.modules[0].lessons[0].steps[0], { kind: "unrecognized" });
  assert.throws(() => assertBranchSchema(invalidKind), /steps\[0\]\.kind: unknown step kind/u);
});

test("audits the complete Linux source and emits identical bytes on independent builds", async (t) => {
  const outputA = await mkdtemp(join(tmpdir(), "cyber-obarg-content-a-"));
  t.after(() => rm(outputA, { recursive: true, force: true }));
  const outputB = await mkdtemp(join(tmpdir(), "cyber-obarg-content-b-"));
  t.after(() => rm(outputB, { recursive: true, force: true }));
  const raw = await readFile(join(REPO, SOURCE_PATH));
  const source = raw.toString("utf8").split("\n");
  const [coverA, coverB] = await Promise.all([
    buildLinuxContent(REPO, outputA),
    buildLinuxContent(REPO, outputB),
  ]);
  for (const filename of ["linux.json", "linux.coverage.json", "manifest.json"]) {
    const [a, b] = await Promise.all([readFile(join(outputA, filename)), readFile(join(outputB, filename))]);
    assert.ok(a.equals(b), filename + " differs between builds");
  }
  assert.deepEqual(coverA, coverB);
  assert.equal(coverA.sourceLineCount, 36_753);
  assert.equal(coverA.nonEmpty, source.filter((line) => line.trim()).length);
  assert.equal(coverA.nonEmpty, 32_300);
  assert.ok(coverA.coverage >= 0.99);

  const manifest = JSON.parse(await readFile(join(outputA, "manifest.json"), "utf8"));
  assert.equal(manifest.schemaVersion, 1);
  const linux = manifest.branches.find((branch: { id: string }) => branch.id === "linux");
  assert.equal(linux.contentRef, "linux.json");
  assert.equal(linux.sourceDigest, createHash("sha256").update(raw).digest("hex"));
  assert.equal(manifest.branches.length, 11);
  assert.equal(manifest.branches.filter((branch: { contentRef?: string }) => branch.contentRef).length, 1);

  const { branch } = parseLinuxContent(raw.toString("utf8"), SOURCE_PATH);
  const lessons = branch.modules.flatMap((module) => module.lessons);
  assert.equal(lessons.length, 49);
  assert.equal(lessons.find((lesson) => lesson.sourceOrdinal === 21)?.sourceSpan.startLine, 9124);
  const assignedLines = new Set<number>();
  for (const { steps } of lessons) {
    for (const { sourceSpan, sourceText } of steps) {
      const { startLine, endLine } = sourceSpan;
      assert.equal(sourceText, source.slice(startLine - 1, endLine).join("\n"), "original text at line " + startLine);
      for (let line = startLine; line <= endLine; line++) {
        assert.ok(!assignedLines.has(line), "duplicate step line " + line);
        assignedLines.add(line);
      }
    }
  }
  assert.equal([...assignedLines].filter((line) => source[line - 1].trim()).length, coverA.steps);
  const allSteps = lessons.flatMap(({ steps }) => steps);
  const stepAt = (line: number) => allSteps.find(({ sourceSpan }) => sourceSpan.startLine <= line && line <= sourceSpan.endLine);
  for (const [line, command] of [[438, "mysql_secure_installation"], [16_570, "mysqldump"], [18_041, "git"]] as const) {
    const step = stepAt(line);
    assert.ok(step?.kind === "command", "Expected a copyable snippet at line " + line);
    assert.match(step.command, new RegExp("^" + command + "\\b", "mu"));
  }
  assert.equal(stepAt(18_041)?.sourceSpan.startLine, 18_038);
  for (const line of [7426, 7427, 7428, 36_751, 36_752, 36_753]) assert.ok(!assignedLines.has(line));
  const firstQuiz = lessons.find((lesson) => lesson.title === "Тест 1");
  assert.deepEqual(firstQuiz?.steps.flatMap((step) => step.kind === "quiz" ? [step.plan] : []), ["A", "B"]);
});
