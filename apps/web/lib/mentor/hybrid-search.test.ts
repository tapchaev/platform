import { describe, expect, it, vi } from "vitest";
import { mentorEvalCases } from "./eval-cases";
import { retrieveHybridMentorSources } from "./hybrid-search";
import { askMentor, parseMentorInput } from "./policy";
import { retrieveMentorSources } from "./retrieval";
import { searchMentorVectorMatches } from "./vector-index";

const question = {
  lessonId: "linux-1", step: 154, question: "Для чего команда nginx -t при проверке синтаксиса конфигурации?",
};

it("keeps local search results when the index is empty, stale or unavailable", async () => {
  const expected = retrieveMentorSources(question);
  expect(expected[0]?.lessonId).toBe("linux-1");
  expect(await retrieveHybridMentorSources(question, async () => [])).toEqual(expected);
  expect(await retrieveHybridMentorSources(question, async () => {
    throw new Error("Index unavailable");
  })).toEqual(expected);
});

it("rejects live CVE or pricing questions before searching the index", async () => {
  const search = vi.fn(async () => []);
  for (const query of ["Какая актуальная CVE для Nginx?", "Какая текущая цена VPS с Nginx?"]) {
    expect(await retrieveHybridMentorSources({ ...question, question: query }, search)).toEqual([]);
  }
  expect(search).not.toHaveBeenCalled();
});

it("rejects unrelated questions even when the index reports a strong match", async () => {
  const [unrelatedSource] = retrieveMentorSources(question);
  expect(await retrieveHybridMentorSources({ ...question, question: "Почему тают ледники на Гренландии?" },
    async () => [{ ...unrelatedSource, distance: 0.1 }])).toEqual([]);
});

describe.skipIf(process.env.MENTOR_VECTOR_DB_TEST !== "1")("hybrid search with the indexed Linux course", () => {
  it("meets the 25-case source and refusal target with pgvector changing the ranked results", async ({ onTestFinished }) => {
    vi.stubEnv("AI_PROVIDER", "mock");
    onTestFinished(() => {
      vi.unstubAllEnvs();
    });
    const vector = vi.fn(searchMentorVectorMatches);
    const failed: string[] = [];
    const failedDeepHints: string[] = [];
    let queries = 0;
    let nonemptyMatches = 0;
    let changed = 0;
    let deepHintCases = 0;

    for (const item of mentorEvalCases) {
      const parsed = parseMentorInput({ ...item.input, level: 1 });
      if (!parsed.ok) {
        if (item.kind !== "blocked" || parsed.code !== "blocked_input") failed.push(item.id);
        continue;
      }

      const sources = await retrieveHybridMentorSources(parsed.input, async (query) => {
        queries++;
        const matches = await vector(query);
        if (matches.length > 0) nonemptyMatches++;
        return matches;
      });
      const first = sources[0];
      if (item.kind === "unsupported") {
        if (first) failed.push(item.id);
        continue;
      }
      if (!("evidence" in item) || first?.lessonId !== item.input.lessonId ||
        !item.evidence.test(first.text.toLowerCase().replace(/\s+/gu, " ").trim())) {
        failed.push(item.id);
      }

      const lexical = retrieveMentorSources(parsed.input);
      if (JSON.stringify(sources) !== JSON.stringify(lexical)) changed++;
      expect(sources.length).toBeLessThanOrEqual(4);
      expect(sources.every(({ text }) => text.length <= 1_000)).toBe(true);

      if ("deeperHint" in item && item.deeperHint) {
        deepHintCases++;
        const second = await askMentor({ ...parsed.input, level: 2 }, sources);
        const third = await askMentor({ ...parsed.input, level: 3 }, sources);
        if (second.source?.lessonId !== item.input.lessonId || !/шаг|фрагмент|раздел/iu.test(second.answer)
          || third.source?.lessonId !== item.input.lessonId || !item.deeperHint.test(third.answer)) {
          failedDeepHints.push(item.id);
        }
      }
    }

    expect(queries).toBe(22);
    expect(nonemptyMatches).toBe(queries);
    expect(changed).toBeGreaterThan(0);
    const passed = mentorEvalCases.length - failed.length;
    const passedDeepHints = deepHintCases - failedDeepHints.length;
    console.info(`Hybrid search: ${passed}/${mentorEvalCases.length} sources and refusals; ${changed} candidate lists changed by pgvector.`);
    console.info(`Hybrid search: ${passedDeepHints}/${deepHintCases} deeper hints.`);
    expect(passed / mentorEvalCases.length, `Failed cases: ${failed.join(", ")}`).toBeGreaterThanOrEqual(0.9);
    expect(passedDeepHints / deepHintCases, `Failed deeper hints: ${failedDeepHints.join(", ")}`).toBeGreaterThanOrEqual(0.9);
  }, 15_000);
});
