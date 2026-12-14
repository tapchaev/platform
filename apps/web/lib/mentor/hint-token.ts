import { createHmac, timingSafeEqual } from "node:crypto";
import type { MentorInput } from "./policy";

type HintContext = Pick<MentorInput, "lessonId" | "step" | "question" | "commandOutput">;
type NextLevel = 2 | 3 | 4;

const lifetimeMs = 60 * 60 * 1_000;

function sign(userId: string, input: HintContext, level: NextLevel, expiresAt: number) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("Missing mentor token configuration");

  const binding = JSON.stringify([
    "cyber-obarg:mentor-hint:v1", userId, input.lessonId, input.step,
    input.question, input.commandOutput ?? "", level, expiresAt,
  ]);
  return createHmac("sha256", secret).update(binding).digest("base64url");
}

export function issueHintToken(userId: string, input: HintContext, nextLevel: NextLevel) {
  const expiresAt = Date.now() + lifetimeMs;
  return `${expiresAt}.${sign(userId, input, nextLevel, expiresAt)}`;
}

export function verifyHintToken(token: unknown, userId: string, input: HintContext, level: NextLevel) {
  if (typeof token !== "string" || token.length > 60) return false;
  const match = /^(\d{1,16})\.([A-Za-z0-9_-]{43})$/u.exec(token);
  if (!match) return false;

  const expiresAt = Number(match[1]);
  const now = Date.now();
  if (!Number.isSafeInteger(expiresAt) || String(expiresAt) !== match[1]
    || expiresAt <= now || expiresAt > now + lifetimeMs) return false;
  return timingSafeEqual(Buffer.from(match[2]), Buffer.from(sign(userId, input, level, expiresAt)));
}
