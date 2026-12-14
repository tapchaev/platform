import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { issueHintToken, verifyHintToken } from "./hint-token";

const userId = "student-one";
const input = { lessonId: "linux-1", step: 0, question: "Как проверить статус?", commandOutput: "inactive" };

describe("mentor continuation token", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_SECRET", "test-only-signing-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("binds the signature to the account, lesson, step, question, output and exact level", () => {
    const token = issueHintToken(userId, input, 2);
    expect(verifyHintToken(token, userId, input, 2)).toBe(true);
    expect(verifyHintToken(token, "student-two", input, 2)).toBe(false);
    expect(verifyHintToken(token, userId, { ...input, lessonId: "linux-2" }, 2)).toBe(false);
    expect(verifyHintToken(token, userId, { ...input, step: 1 }, 2)).toBe(false);
    expect(verifyHintToken(token, userId, { ...input, question: "Как проверить права?" }, 2)).toBe(false);
    expect(verifyHintToken(token, userId, { ...input, commandOutput: "active" }, 2)).toBe(false);
    expect(verifyHintToken(token, userId, input, 3)).toBe(false);
  });

  it("rejects a changed signature and exposes no question, output or secret in the token", () => {
    const token = issueHintToken(userId, input, 2);
    expect(verifyHintToken(token.slice(0, -1) + (token.endsWith("A") ? "B" : "A"), userId, input, 2)).toBe(false);
    for (const hidden of [userId, input.question, input.commandOutput, "test-only-signing-key"]) {
      expect(token).not.toContain(hidden);
    }
  });

  it("expires exactly one hour after issuance", () => {
    const issuedAt = 1_800_000_000_000;
    const now = vi.spyOn(Date, "now").mockReturnValue(issuedAt);
    const token = issueHintToken(userId, input, 2);
    now.mockReturnValue(issuedAt + 3_599_999);
    expect(verifyHintToken(token, userId, input, 2)).toBe(true);
    now.mockReturnValue(issuedAt + 3_600_000);
    expect(verifyHintToken(token, userId, input, 2)).toBe(false);
  });

  it("requires a canonical solution token so alternate spellings cannot evade replay detection", () => {
    const token = issueHintToken(userId, input, 4);
    expect(verifyHintToken(token, userId, input, 4)).toBe(true);
    expect(verifyHintToken(`0${token}`, userId, input, 4)).toBe(false);
    expect(verifyHintToken(token, userId, input, 3)).toBe(false);
  });
});
