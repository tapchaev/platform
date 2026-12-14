import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { EMAIL_MAX_LENGTH } from "../lib/auth/credentials";
import { userRole, users } from "../lib/db/schema";

async function grantRole(args: string[]) {
  const email = args[0]?.trim().toLowerCase();
  const role = userRole.enumValues.find((value) => value === args[1]);
  if (args.length !== 2 || !email || email.length > EMAIL_MAX_LENGTH || !role) {
    console.error("Usage: tsx scripts/grant-role.ts <email> <student|teacher|admin>");
    process.exitCode = 1;
    return;
  }

  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is required.");
    process.exitCode = 1;
    return;
  }

  const client = postgres(url, { max: 1 });
  try {
    const [user] = await drizzle(client).update(users).set({ role })
      .where(eq(users.email, email)).returning({ id: users.id });
    if (!user) {
      console.error("Account not found.");
      process.exitCode = 1;
      return;
    }
    console.log(`Role set to ${role}.`);
  } finally {
    await client.end();
  }
}

void grantRole(process.argv.slice(2)).catch(() => {
  console.error("Could not update the role. Check DATABASE_URL and apply the database migrations.");
  process.exitCode = 1;
});
