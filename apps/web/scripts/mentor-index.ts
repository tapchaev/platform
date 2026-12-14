import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { createMentorVectorIndex } from "../lib/mentor/vector-index";

async function syncMentorIndex() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Missing database configuration");

  const client = postgres(url, { max: 1 });
  try {
    const result = await createMentorVectorIndex(drizzle(client)).sync();
    console.log(`Mentor index: ${result.count} chunks; ${result.changed ? "updated" : "already current"}.`);
  } finally {
    await client.end();
  }
}

void syncMentorIndex().catch(() => {
  console.error("Could not sync the mentor index. Check DATABASE_URL and apply the database migrations.");
  process.exitCode = 1;
});
