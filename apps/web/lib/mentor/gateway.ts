import { createHash } from "node:crypto";
import { env } from "node:process";
import { retrieveHybridMentorSources } from "./hybrid-search";
import { askMentor, type MentorInput, type MentorProgress } from "./policy";

type MentorAnswer = Awaited<ReturnType<typeof askMentor>>;

const cache = new Map<string, { reply: MentorAnswer; expiresAt: number }>();
const cacheTtlMs = 5 * 60 * 1_000;
const cacheLimit = 128;
const personalDetails = /(?:^|[^\p{L}])(?:мой|моя|мо[её]|мои|меня|мне|наш[аеи]?|у\s+нас|(?:my|our)\b)(?=$|[^\p{L}])|@|https?:\/\/|\b(?:\d{1,3}\.){3}\d{1,3}\b/iu;

function getCacheKey({ commandOutput, lessonId, step, level, question }: MentorInput) {
  if (commandOutput || personalDetails.test(question)) return undefined;
  return createHash("sha256").update(JSON.stringify([
    env.AI_PROVIDER ?? "mock", env.AI_BASE_URL, env.AI_MODEL_FAST, env.AI_MODEL_SMART, lessonId, step, level, question,
  ])).digest("hex");
}

export async function getMentorAnswer(input: MentorInput, progress: MentorProgress): Promise<MentorAnswer> {
  const key = getCacheKey(input);
  if (key) {
    const hit = cache.get(key);
    if (hit && hit.expiresAt > Date.now()) return hit.reply;
    cache.delete(key);
  }

  const sources = await retrieveHybridMentorSources(input);
  // Shared replies use the checked step in input without the student's progress summary.
  const reply = await askMentor(input, sources, key ? undefined : progress);
  if (key && reply.source) {
    if (cache.size >= cacheLimit) {
      const oldest = cache.keys().next();
      if (!oldest.done) cache.delete(oldest.value);
    }
    cache.set(key, { reply, expiresAt: Date.now() + cacheTtlMs });
  }
  return reply;
}
