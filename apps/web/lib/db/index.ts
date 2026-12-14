import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";

let database: PostgresJsDatabase | undefined;

export function getDatabase() {
  if (!database) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is required for account features");

    database = drizzle(postgres(url));
  }
  return database;
}
