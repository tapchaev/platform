import { createHash } from "node:crypto";
import { cosineDistance, count, eq, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import linux from "../../../../content/build/linux.json";
import type { Branch } from "../../../../packages/content/contract";
import { getDatabase } from "../db";
import { mentorChunkDimensions, mentorChunks } from "../db/schema";
import type { MentorSource } from "./policy";
import { buildMentorSources } from "./retrieval";

const embeddingVersion = "1";
const batchSize = 100;
const syncLock = sql`select pg_advisory_xact_lock(740051, 2)`;
const maxSearchLimit = 64;

export type MentorVectorMatch = MentorSource & { distance: number };

function hashFeature(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

export function embedMentorText(text: string) {
  const embedding = Array.from({ length: mentorChunkDimensions }, () => 0);
  const tokens = text.normalize("NFKC").toLowerCase().replaceAll("ё", "е")
    .match(/[\p{L}\p{N}]+/gu) ?? [];
  const ngrams = new Set<string>();

  function add(feature: string, weight: number) {
    const hash = hashFeature(feature);
    embedding[hash % mentorChunkDimensions] += (hash & 0x80000000 ? -1 : 1) * weight;
  }

  for (const token of new Set(tokens)) {
    add(`w:${token}`, 2);
    const padded = `^${token}$`;
    for (let start = 0; start + 3 <= padded.length; start++) {
      ngrams.add(padded.slice(start, start + 3));
    }
  }
  for (const ngram of ngrams) add(`g:${ngram}`, 0.5);

  const norm = Math.hypot(...embedding);
  return norm ? embedding.map((value) => value / norm) : null;
}

function prepareCorpus(sources: readonly MentorSource[]) {
  const digest = createHash("sha256").update(embeddingVersion);
  const ordinals = new Map<string, number>();
  const rows = sources.map(({ lessonId, title, step, text }) => {
    const location = `${lessonId}:${step}`;
    const ordinal = ordinals.get(location) ?? 0;
    ordinals.set(location, ordinal + 1);
    const id = `${location}:${ordinal}`;
    digest.update(JSON.stringify([id, lessonId, title, step, text]));
    return { id, lessonId, title, step, text };
  });
  return { rows, digest: digest.digest("hex") };
}

let courseCorpus: ReturnType<typeof prepareCorpus> | undefined;

function getCourseCorpus() {
  return courseCorpus ??= prepareCorpus(buildMentorSources(linux as Branch));
}

export function createMentorVectorIndex(database: PostgresJsDatabase, sources?: readonly MentorSource[]) {
  const corpus = sources ? prepareCorpus(sources) : getCourseCorpus();

  async function searchMatches(query: string, limit = 16): Promise<MentorVectorMatch[]> {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > maxSearchLimit) {
      throw new RangeError("Invalid mentor vector search limit");
    }
    const embedding = embedMentorText(query);
    if (!embedding) return [];
    const distance = cosineDistance(mentorChunks.embedding, embedding);

    return database.select({
      lessonId: mentorChunks.lessonId,
      title: mentorChunks.title,
      step: mentorChunks.step,
      text: mentorChunks.text,
      distance: distance.mapWith(Number),
    }).from(mentorChunks)
      .where(eq(mentorChunks.contentDigest, corpus.digest))
      .orderBy(distance)
      .limit(limit);
  }

  return {
    searchMatches,
    async sync() {
      const { digest: contentDigest } = corpus;
      const rows = corpus.rows.flatMap((source) => {
        const embedding = embedMentorText(source.text);
        return embedding ? [{ ...source, contentDigest, embedding }] : [];
      });

      return database.transaction(async (transaction) => {
        await transaction.execute(syncLock);
        const [current] = await transaction.select({
          total: count(),
          matching: sql<number>`count(*) filter (where ${mentorChunks.contentDigest} = ${contentDigest})`.mapWith(Number),
        }).from(mentorChunks);
        if (current.total === rows.length && current.matching === rows.length) {
          return { changed: false, count: rows.length, digest: contentDigest };
        }

        await transaction.delete(mentorChunks);
        for (let start = 0; start < rows.length; start += batchSize) {
          await transaction.insert(mentorChunks).values(rows.slice(start, start + batchSize));
        }
        return { changed: true, count: rows.length, digest: contentDigest };
      });
    },

    async search(query: string, limit?: number): Promise<MentorSource[]> {
      return (await searchMatches(query, limit)).map(({ lessonId, title, step, text }) =>
        ({ lessonId, title, step, text }));
    },
  };
}

export function searchMentorVectorIndex(query: string, limit?: number) {
  return createMentorVectorIndex(getDatabase()).search(query, limit);
}

export function searchMentorVectorMatches(query: string, limit?: number) {
  return createMentorVectorIndex(getDatabase()).searchMatches(query, limit);
}
