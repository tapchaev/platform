import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mentorChunkDimensions, mentorChunks } from "../db/schema";
import { createMentorVectorIndex, embedMentorText } from "./vector-index";

function dot(left: number[], right: number[]) {
  return left.reduce((sum, value, index) => sum + value * right[index], 0);
}

const sources = [
  { lessonId: "linux-1", title: "Веб-сервер", step: 7, text: "nginx -t проверяет синтаксис файла конфигурации nginx." },
  { lessonId: "linux-3", title: "Файловая система", step: 2, text: "df показывает объём свободного пространства файловой системы." },
  { lessonId: "linux-3", title: "Файловая система", step: 2, text: "du показывает занимаемое каталогом место." },
];

it("normalizes embeddings and ranks related Russian words and command tokens higher", () => {
  const query = embedMentorText("Проверка синтаксиса конфигурации NGINX")!;
  const related = embedMentorText(sources[0].text)!;
  const unrelated = embedMentorText(sources[1].text)!;
  expect(query).toHaveLength(mentorChunkDimensions);
  expect(dot(query, query)).toBeCloseTo(1);
  expect(dot(query, related)).toBeGreaterThan(dot(query, unrelated) + 0.3);
  expect(query).toEqual(embedMentorText("проверка синтаксиса конфигурации nginx"));
  expect(embedMentorText("...")).toBeNull();
});

describe.skipIf(process.env.MENTOR_VECTOR_DB_TEST !== "1")("mentor vector index in PostgreSQL", () => {
  const schema = `mentor_vector_test_${randomUUID().replaceAll("-", "")}`;
  let admin: ReturnType<typeof postgres> | undefined;
  let client: ReturnType<typeof postgres> | undefined;
  let database: PostgresJsDatabase;
  let schemaCreated = false;

  beforeAll(async () => {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is required for vector index tests");
    admin = postgres(url, { max: 1 });
    const [extension] = await admin`select 1 from pg_extension where extname = 'vector'`;
    if (!extension) throw new Error("Apply the mentor vector migration before running database tests");
    await admin`create schema ${admin(schema)}`;
    schemaCreated = true;
    client = postgres(url, { max: 4, connection: { search_path: `${schema},public` } });
    const migration = await readFile(new URL("../../drizzle/0003_mentor_vector_index.sql", import.meta.url), "utf8");
    for (const statement of migration.split("--> statement-breakpoint").slice(1)) {
      await client.unsafe(statement);
    }
    database = drizzle(client);
  });

  afterAll(async () => {
    try {
      await client?.end();
      if (schemaCreated && admin) await admin`drop schema ${admin(schema)} cascade`;
    } finally {
      await admin?.end();
    }
  });

  it("indexes twice without rewriting, keeps distinct fragments at the same step, and ranks by vector", async () => {
    const index = createMentorVectorIndex(database, sources);
    const results = await Promise.all([index.sync(), index.sync()]);
    expect(results.filter(({ changed }) => changed)).toHaveLength(1);
    expect(results.map(({ count }) => count)).toEqual([3, 3]);
    expect(results[0].digest).toBe(results[1].digest);
    expect(await index.search("проверка синтаксиса nginx", 1)).toEqual([sources[0]]);
    expect(await index.search("...", 1)).toEqual([]);
    const ids = await database.select({ id: mentorChunks.id }).from(mentorChunks);
    expect(ids.map(({ id }) => id).sort()).toEqual(["linux-1:7:0", "linux-3:2:0", "linux-3:2:1"]);
  });

  it("replaces the corpus and ignores stale digests", async () => {
    const oldIndex = createMentorVectorIndex(database, sources);
    const old = await oldIndex.sync();
    const updated = { ...sources[0], text: "Nginx проверяет конфигурацию перед перезапуском." };
    const newIndex = createMentorVectorIndex(database, [updated]);
    const result = await newIndex.sync();
    expect(result).toMatchObject({ changed: true, count: 1 });
    expect(result.digest).not.toBe(old.digest);
    expect(await oldIndex.search("nginx", 1)).toEqual([]);
    expect(await newIndex.search("nginx", 1)).toEqual([updated]);
  });
});
