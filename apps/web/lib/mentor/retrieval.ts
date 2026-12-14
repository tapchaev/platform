import linux from "../../../../content/build/linux.json";
import type { Branch, Step } from "../../../../packages/content/contract";
import type { MentorInput, MentorSource } from "./policy";

export type SearchInput = Pick<MentorInput, "lessonId" | "step" | "question" | "commandOutput">;
type SourceBonus = (source: MentorSource) => number;

const maxFragmentLength = 1_000;
const maxGroupedSteps = 3;
const maxSources = 4;
const stopWords = new Set(
  "а без был была бы в вам во вот где да для до его если есть же за зачем и из или их к как какая какие какой ли мне мы на над надо не него нет но о об он она они от по под после почему при про с свой со так там то у уже указать что чтобы это я a an and are as at be by can do does for from how i in is it of on or that the this to was what when where which why with".split(" "),
);
const liveTerms = /(?:актуальн|сегодня|текущ|\b(?:current|today|latest)\b)/iu;
const liveTopics = /(?:цен\p{L}*|тариф\p{L}*|стоимост\p{L}*|\b(?:CVE|price|pricing|rate|rates)\b)/iu;

export function isLiveMentorQuestion(question: string) {
  return liveTerms.test(question) && liveTopics.test(question);
}

function stepText(step: Step) {
  switch (step.kind) {
    case "teacher_message": return step.text;
    case "student_choice": return "";
    case "command": return [step.command, step.context].filter(Boolean).join("\n");
    case "ticket": return [step.task, step.requirements].filter(Boolean).join("\n");
    case "task": return step.instructions;
    case "quiz": return step.question;
  }
}

function splitText(text: string) {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > maxFragmentLength) {
    const boundary = rest.slice(0, maxFragmentLength).search(/\s\S*$/u);
    const end = boundary > maxFragmentLength / 2 ? boundary : maxFragmentLength;
    parts.push(rest.slice(0, end).trimEnd());
    rest = rest.slice(end).trimStart();
  }
  if (rest) parts.push(rest);
  return parts;
}

export function buildMentorSources(branch: Branch): MentorSource[] {
  const sources: MentorSource[] = [];
  for (const { lessons } of branch.modules) {
    for (const { id, title, steps } of lessons) {
      let group: MentorSource | undefined;
      steps.forEach((step, index) => {
        for (const text of splitText(stepText(step))) {
          if (group && index - group.step < maxGroupedSteps
            && group.text.length + text.length + 2 <= maxFragmentLength) {
            group.text += `\n\n${text}`;
            if (index > group.step) group.endStep = index;
          } else {
            group = { lessonId: id, title, step: index, text };
            sources.push(group);
          }
        }
      });
    }
  }
  return sources;
}

function searchWords(text: string) {
  const words = text.toLowerCase().replaceAll("ё", "е")
    .match(/\$#|\.?\/[\p{L}\p{N}_./-]+|(?:--?|\+)[\p{L}\p{N}]+|[\p{L}\p{N}_]+(?:[.-][\p{L}\p{N}_]+)*/gu) ?? [];
  return words.filter((word) => (word.length > 1 && !stopWords.has(word)) || /^\d+$/u.test(word))
    .map((word) => {
      // Fold common Russian inflections while keeping command and file names intact.
      if (!/^[а-я]{5,}$/u.test(word)) return word;
      return word.replace(/(?:иями|ами|ями|ыми|ими|ого|его|ому|ему|ах|ях|ов|ев|ам|ям|ом|ем|ой|ей|ая|яя|ое|ее|ые|ие|ую|юю|а|я|у|ю|ы|и|е|о)$/u, "");
    });
}

function searchPhrases(words: readonly string[]) {
  return new Set(words.slice(1).map((word, index) => `${words[index]} ${word}`));
}

function termsWithPaths(words: readonly string[]) {
  // Numbers can distinguish command arguments within a phrase but are weak evidence alone.
  const terms = new Set(words.filter((word) => !/^\d+$/u.test(word)));
  for (const word of words) {
    if (!word.includes("/")) continue;
    for (const part of word.split("/")) {
      if (part.length > 1) terms.add(part);
    }
  }
  return terms;
}

export function createMentorSearch(sources: readonly MentorSource[]) {
  const frequency = new Map<string, number>();
  const indexed = sources.map((source) => {
    const words = searchWords(source.text);
    const terms = termsWithPaths(words);
    for (const term of terms) frequency.set(term, (frequency.get(term) ?? 0) + 1);
    return { source, terms, phrases: searchPhrases(words) };
  });

  function weight(term: string) {
    return Math.log(1 + indexed.length / (1 + (frequency.get(term) ?? 0)));
  }

  return ({ lessonId, step, question, commandOutput }: SearchInput, sourceBonus?: SourceBonus): MentorSource[] => {
    if (isLiveMentorQuestion(question)) return [];

    const questionWords = searchWords(question);
    const outputWords = searchWords(commandOutput ?? "").slice(0, 40);
    const questionTerms = termsWithPaths(questionWords);
    const outputTerms = termsWithPaths(outputWords);
    const phrases = [...new Set([...searchPhrases(questionWords), ...searchPhrases(outputWords)])];
    const terms = [...new Set([...questionTerms, ...outputTerms])].map((term) => ({
      term,
      weight: weight(term) * (questionTerms.has(term) ? 1 : 0.8),
    }));
    const questionWeight = terms.reduce((sum, entry) =>
      sum + (questionTerms.has(entry.term) && frequency.has(entry.term) ? entry.weight : 0), 0);

    const ranked = indexed.flatMap(({ source, terms: sourceTerms, phrases: sourcePhrases }) => {
      const matches = terms.filter(({ term }) => sourceTerms.has(term));
      const score = matches.reduce((sum, entry) => sum + entry.weight, 0);
      if (matches.length === 0 || score < questionWeight * 0.26
        || (matches.length === 1 && (score < 2.3 || questionTerms.size >= 4))) {
        return [];
      }

      const phraseBonus = phrases.filter((phrase) => sourcePhrases.has(phrase)).length * 2.5;
      // Apply the step context only after finding lexical evidence and cap its effect on weak matches.
      const proximity = source.lessonId === lessonId ? 1 / (1 + Math.abs(source.step - step) / 8) : 0;
      const nearby = proximity ? Math.min(2 * score, 3 + 24 * proximity) : 0;
      return [{ source, score: score + phraseBonus + nearby + (sourceBonus?.(source) ?? 0), proximity }];
    });

    return ranked.sort((left, right) => right.score - left.score || right.proximity - left.proximity)
      .slice(0, maxSources).map(({ source }) => source);
  };
}

let search: ReturnType<typeof createMentorSearch> | undefined;

export function retrieveMentorSources(input: SearchInput, sourceBonus?: SourceBonus) {
  search ??= createMentorSearch(buildMentorSources(linux as Branch));
  return search(input, sourceBonus);
}
