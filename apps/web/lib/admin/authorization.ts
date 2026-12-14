import { eq } from "drizzle-orm";
import { getCurrentUserId } from "../../auth";
import { getDatabase } from "../db";
import { users } from "../db/schema";

type StaffRole = "teacher" | "admin";

export async function getCurrentStaff(required: StaffRole = "teacher"): Promise<{
  userId: string;
  role: StaffRole;
} | null> {
  const userId = await getCurrentUserId();
  if (!userId) return null;

  // Read the current role on every call so revocation applies to active sessions.
  const [user] = await getDatabase().select({ role: users.role })
    .from(users).where(eq(users.id, userId));
  if (user?.role === "admin" || (required === "teacher" && user?.role === "teacher")) {
    return { userId, role: user.role };
  }
  return null;
}
