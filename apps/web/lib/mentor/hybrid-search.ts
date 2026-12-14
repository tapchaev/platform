import type { MentorSource } from "./policy";
import { isLiveMentorQuestion, retrieveMentorSources, type SearchInput } from "./retrieval";
import { searchMentorVectorMatches, type MentorVectorMatch } from "./vector-index";

const minimumSimilarity = 0.25;
const maxVectorBonus = 8;

function sourceKey({ lessonId, step, text }: MentorSource) {
  return JSON.stringify([lessonId, step, text]);
}

export async function retrieveHybridMentorSources(input: SearchInput, searchVector = searchMentorVectorMatches) {
  if (isLiveMentorQuestion(input.question)) return [];

  const query = [input.question, input.commandOutput?.slice(0, 500)].filter(Boolean).join("\n");
  // An unavailable or stale index leaves the local search usable.
  let matches: MentorVectorMatch[];
  try {
    matches = await searchVector(query);
  } catch {
    return retrieveMentorSources(input);
  }
  const bonusBySource = new Map<string, number>();
  for (const match of matches) {
    const similarity = 1 - match.distance;
    if (!Number.isFinite(similarity) || similarity <= minimumSimilarity) continue;

    // Boost only local fragments that also pass the lexical relevance check.
    const bonus = maxVectorBonus * (Math.min(similarity, 1) - minimumSimilarity) / (1 - minimumSimilarity);
    const key = sourceKey(match);
    bonusBySource.set(key, Math.max(bonusBySource.get(key) ?? 0, bonus));
  }
  if (bonusBySource.size === 0) return retrieveMentorSources(input);
  return retrieveMentorSources(input, (source) => bonusBySource.get(sourceKey(source)) ?? 0);
}
