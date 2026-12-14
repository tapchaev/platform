import { eq } from "drizzle-orm";
import { getDatabase } from "../db";
import { users } from "../db/schema";
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } from "./credentials";

export async function registerUser({ email, password }: { email: string; password: string }) {
  const passwordHash = await hashPassword(password);
  const [user] = await getDatabase().insert(users)
    .values({ email, passwordHash })
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id });
  return Boolean(user);
}

export async function authenticateUser({ email, password }: { email: string; password: string }) {
  const [user] = await getDatabase().select({
    id: users.id,
    email: users.email,
    passwordHash: users.passwordHash,
  }).from(users).where(eq(users.email, email));

  const verified = await verifyPassword(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
  return user && verified ? { id: user.id, email: user.email } : null;
}
