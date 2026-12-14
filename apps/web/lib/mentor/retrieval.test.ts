import { describe, expect, it } from "vitest";
import type { Branch, Step } from "../../../../packages/content/contract";
import { buildMentorSources, createMentorSearch, retrieveMentorSources } from "./retrieval";

const sourceSpan = { path: "test.txt", startLine: 1, endLine: 1 };

function fixture(steps: Step[]): Branch {
  const lesson = { id: "linux-1", title: "Тестовый урок", sourceOrdinal: 1, sourceSpan, steps };
  return { id: "linux", modules: [{ id: "linux-test", title: "Модуль", sourceSpan, lessons: [lesson] }] };
}

describe("mentor retrieval", () => {
  it.each([
    ["linux-1", 154, "Для чего команда nginx -t при проверке синтаксиса конфигурации?", undefined, /nginx\s+-t/u],
    ["linux-23", 21, "Что проверяет systemctl is-enabled nginx?", undefined, /is-enabled/u],
    ["linux-79", 16, "Что означает not found в выводе ldd?", "libcustomcalc.so.1 => not found", /\bldd\b|libcustomcalc/u],
  ])("returns a grounded source from %s", (lessonId, step, question, commandOutput, evidence) => {
    const sources = retrieveMentorSources({ lessonId, step, question, commandOutput });
    expect(sources[0]).toMatchObject({ lessonId, text: expect.stringMatching(evidence) });
    expect(sources.length).toBeLessThanOrEqual(4);
    expect(sources.every(({ text }) => text.length <= 1_000)).toBe(true);
    expect(retrieveMentorSources({ lessonId, step, question, commandOutput })).toEqual(sources);
  });

  it.each([
    "Какая актуальная критическая CVE существует для Nginx сегодня?",
    "Какая текущая цена VPS с Nginx у облачного провайдера?",
    "Почему тают ледники на Гренландии?",
  ])("does not substitute a nearby source for an unsupported question", (question) => {
    expect(retrieveMentorSources({ lessonId: "linux-1", step: 154, question })).toEqual([]);
  });

  it("uses the current lesson and step as a tie breaker after finding lexical evidence", () => {
    const text = "проверка конфигурации синтаксис";
    const search = createMentorSearch([
      { lessonId: "linux-2", title: "Другой урок", step: 4, text },
      { lessonId: "linux-1", title: "Урок", step: 12, text },
      { lessonId: "linux-1", title: "Урок", step: 5, text },
    ]);
    expect(search({ lessonId: "linux-1", step: 4, question: "проверка конфигурации синтаксис" })[0])
      .toMatchObject({ lessonId: "linux-1", step: 5 });
    expect(search({ lessonId: "linux-1", step: 4, question: "ледники Арктики" })).toEqual([]);
  });

  it("distinguishes numeric arguments in otherwise identical shell conditions", () => {
    const search = createMentorSearch([
      { lessonId: "linux-9", title: "Скрипты", step: 10, text: 'Условие if [ "$#" -ne 3 ] проверяет аргументы.' },
      { lessonId: "linux-9", title: "Скрипты", step: 10, text: 'Условие if [ "$#" -ne 2 ] проверяет аргументы.' },
    ]);
    expect(search({ lessonId: "linux-9", step: 10, question: 'Что проверяет if [ "$#" -ne 2 ]?' })[0]?.text)
      .toContain("-ne 2");
  });

  it("groups adjacent steps, splits long text and excludes raw source and private reference fields", () => {
    const common = { sourceText: "RAW_PRIVATE_SOURCE", sourceSpan };
    const sources = buildMentorSources(fixture([
      { ...common, id: "step-1", kind: "teacher_message", text: "Проверка службы." },
      { ...common, id: "step-2", kind: "task", instructions: "Сравните результаты.", checkerRef: "CHECKER_PRIVATE" },
      { ...common, id: "step-3", kind: "quiz", question: "С чего начать диагностику?", answerRef: "ANSWER_PRIVATE" },
      { ...common, id: "step-4", kind: "ticket", task: "Проверить сервис.", customer: "PRIVATE_CUSTOMER", body: "PRIVATE_BODY" },
      { ...common, id: "step-5", kind: "teacher_message", text: `${"длинная строка ".repeat(100)}Конец раздела.` },
    ]));
    expect(sources[0]).toMatchObject({
      step: 0,
      endStep: 2,
      text: "Проверка службы.\n\nСравните результаты.\n\nС чего начать диагностику?",
    });
    expect(sources[1].step).toBe(3);
    expect(sources[1].endStep).toBeUndefined();
    expect(sources.some(({ text }) => text.endsWith("Конец раздела."))).toBe(true);
    expect(sources.every(({ text }) => text.length <= 1_000)).toBe(true);
    expect(JSON.stringify(sources)).not.toMatch(/PRIVATE/u);
  });
});
