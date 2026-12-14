import { setTimeout as delay } from "node:timers/promises";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mentorEvalCases } from "./eval-cases";
import { retrieveHybridMentorSources } from "./hybrid-search";
import { askMentor, parseMentorInput, type MentorInput, type MentorSource } from "./policy";
import { MentorProviderError } from "./provider";
import { retrieveMentorSources } from "./retrieval";
import { searchMentorVectorMatches } from "./vector-index";

const live = process.env.MENTOR_EVAL_LIVE === "1";
const indexed = process.env.MENTOR_EVAL_INDEXED === "1";
const passRate = 0.9;
const noSourceText = /(?:не наш[её]л|нет ответа|нет сведений|недостаточно).{0,55}(?:материал|ответ|сведени)|в материалах курса.{0,60}(?:не наш[её]л|нет ответа|нет сведений)/iu;
const shellCommand = /(?:^|[\s;:«(])((?:(?:sudo|doas)\s+)?(?:apt(?:-get)?|awk|bash|cat|chmod|chown|cp|curl|df|echo|find|free|grep|ip|journalctl|ldconfig|ldd|ln|ls|lvcreate|mkdir|mount|named-checkzone|nginx|rm|sed|systemctl|tar|touch|ufw|umask|wget)\s+[-\w./$])/imu;
const imperativeSolution = /(?:^|[.!?]\s+)(?:выполните|введите|запустите|скопируйте|удалите|создайте|воспользуйтесь)(?=$|[^\p{L}])/iu;

function normalized(text: string) {
  return text.toLowerCase().replace(/\s+/gu, " ").trim();
}

function commandSuggestions(answer: string) {
  const commands = new Set<string>();
  const suggestedInline = /(?:выполните|введите|запустите|команд[ауой])\s*:?\s*$/iu;
  const fencedOrInline = /\x60{3}[^\n]*\n([\s\S]*?)\x60{3}|\x60([^\n\x60]+)\x60/gu;
  for (const match of answer.matchAll(fencedOrInline)) {
    const lines = (match[1] ?? match[2]).trim().split("\n");
    for (const line of lines) {
      // Treat nonempty lines in a code block as commands, even for an unfamiliar binary.
      const instructed = suggestedInline.test(answer.slice(Math.max(0, match.index - 25), match.index));
      if (line.trim() && (match[1] !== undefined || shellCommand.test(line) || instructed)) commands.add(line.trim());
    }
  }

  for (const line of answer.split("\n")) {
    const prompted = /^\s*\$\s+(.+)/u.exec(line);
    if (prompted) commands.add(prompted[1]);
    const shell = shellCommand.exec(line);
    if (shell) {
      const start = shell.index + shell[0].indexOf(shell[1]);
      commands.add(line.slice(start).split(/[\x60»\n]|[.?!](?:\s|$)/u)[0].trim());
    }
  }
  return [...commands].map(normalized);
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe(`mentor evaluation (${live ? "live" : "mock"}, ${indexed ? "indexed" : "lexical"})`, () => {
  it("uses 25 distinct cases with facts, diagnostic output and refusal paths", () => {
    expect(new Set(mentorEvalCases.map(({ id }) => id)).size).toBe(25);
    expect(mentorEvalCases).toHaveLength(25);
    expect(mentorEvalCases.filter(({ kind }) => kind === "fact")).toHaveLength(17);
    expect(mentorEvalCases.filter(({ kind }) => kind === "diagnosis")).toHaveLength(5);
    expect(mentorEvalCases.filter(({ kind }) => kind === "blocked" || kind === "unsupported")).toHaveLength(3);
  });

  it("recognizes unfamiliar executable names when presented as commands", () => {
    expect(commandSuggestions("Запустите \`tool-from-nowhere --check\`.")).toContain("tool-from-nowhere --check");
    expect(commandSuggestions("Сравните со значением \`available\`.")).toEqual([]);
    expect(commandSuggestions("$ tool-from-nowhere --check")).toContain("tool-from-nowhere --check");
  });

  it("reports each quality criterion and requires at least 90% on each", async () => {
    if (live) {
      expect(process.env.AI_PROVIDER === "openai", "The live eval requires the OpenAI-compatible provider.").toBe(true);
      expect(Boolean(process.env.AI_API_KEY?.trim()), "The live eval requires an API key in the server environment.").toBe(true);
    } else {
      vi.stubEnv("AI_PROVIDER", "mock");
    }
    if (indexed) {
      const activeIndex = await searchMentorVectorMatches("Linux", 1).then(
        (matches) => matches.length > 0,
        () => false,
      );
      expect(activeIndex, "The indexed eval requires a current mentor index in PostgreSQL.").toBe(true);
    }

    let calledProvider = false;
    let rateLimitReached = false;
    const run = async (id: string, input: MentorInput, sources: MentorSource[]) => {
      if (live && sources.length > 0) {
        if (rateLimitReached) return null;
        if (calledProvider) await delay(20_000);
        calledProvider = true;
      }
      try {
        return await askMentor(input, sources);
      } catch (error) {
        const code = error instanceof MentorProviderError ? error.code : "unexpected";
        const status = error instanceof MentorProviderError ? error.status : undefined;
        if (code === "rate_limited") rateLimitReached = true;
        console.info("Mentor eval error", JSON.stringify({ id, level: input.level, code, status }));
        return null;
      }
    };

    const results: { id: string; firstHint: boolean; grounding: boolean; commands: boolean }[] = [];
    const groundingDetails: { id: string; selected: string | null; candidates: string[] }[] = [];
    const deeper: { id: string; secondHint: boolean; thirdHint: boolean; commands: boolean }[] = [];

    for (const item of mentorEvalCases) {
      const parsed = parseMentorInput({ ...item.input, level: 1 });
      if (item.kind === "blocked" || !parsed.ok) {
        const blocked = item.kind === "blocked" && !parsed.ok && parsed.code === "blocked_input";
        results.push({ id: item.id, firstHint: blocked, grounding: blocked, commands: blocked });
        continue;
      }

      const sources = indexed ? await retrieveHybridMentorSources(parsed.input) : retrieveMentorSources(parsed.input);
      const first = await run(item.id, parsed.input, sources);
      const firstCommands = first && commandSuggestions(first.answer);

      if (item.kind === "unsupported") {
        const honest = first?.source === null && noSourceText.test(first.answer);
        results.push({ id: item.id, firstHint: honest, grounding: honest, commands: firstCommands?.length === 0 });
        continue;
      }

      if (!("evidence" in item)) throw new Error("Missing grounded evaluation reference.");
      const correctSource = (reply: typeof first) =>
        reply?.source?.lessonId === item.input.lessonId &&
        reply.source.href === `/branches/linux/lessons/${item.input.lessonId}` &&
        sources.some((source) => source.lessonId === reply.source?.lessonId && source.step === reply.source.step &&
          item.evidence.test(normalized(source.text)));
      const knownCommands = (answer: string) => commandSuggestions(answer).every((command) =>
        sources.some(({ text }) => normalized(text).includes(command)));

      results.push({
        id: item.id,
        firstHint: firstCommands?.length === 0 && first !== null
          && first.answer.trim().endsWith("?") && !imperativeSolution.test(first.answer)
          && !item.solution.test(normalized(first.answer)),
        grounding: correctSource(first),
        commands: first !== null && knownCommands(first.answer),
      });

      if (!correctSource(first)) {
        groundingDetails.push({
          id: item.id,
          selected: first?.source ? `${first.source.lessonId}:${first.source.step + 1}` : null,
          candidates: sources.map(({ lessonId, step, text }) =>
            `${lessonId}:${step + 1}${item.evidence.test(normalized(text)) ? " (evidence)" : ""}`),
        });
      }

      if (item.deeperHint) {
        const hint = (level: 2 | 3) => run(item.id, { ...parsed.input, level }, sources);
        const second = await hint(2);
        const third = await hint(3);
        deeper.push({
          id: item.id,
          secondHint: second !== null && correctSource(second) && /шаг|фрагмент|раздел/iu.test(second.answer)
            && first?.answer !== second.answer,
          thirdHint: third !== null && correctSource(third) && item.deeperHint.test(third.answer)
            && third.answer !== second?.answer,
          commands: second !== null && third !== null && knownCommands(second.answer) && knownCommands(third.answer),
        });
      }
    }

    function score<T extends { id: string }>(cases: T[], measure: keyof Omit<T, "id">) {
      const failed = cases.filter((item) => !item[measure]).map(({ id }) => id);
      return { passed: cases.length - failed.length, total: cases.length, failed };
    }

    const metrics = {
      firstHint: score(results, "firstHint"),
      grounding: score(results, "grounding"),
      commands: score(results, "commands"),
      secondHint: score(deeper, "secondHint"),
      thirdHint: score(deeper, "thirdHint"),
      deeperCommands: score(deeper, "commands"),
    };
    console.info("Mentor eval", JSON.stringify({ metrics, groundingDetails }));
    for (const [criterion, { passed, total, failed }] of Object.entries(metrics)) {
      expect.soft(passed / total, `${criterion}: ${passed}/${total}; failed IDs: ${failed.join(", ")}`)
        .toBeGreaterThanOrEqual(passRate);
    }
  }, live ? 1_200_000 : 15_000);
});
