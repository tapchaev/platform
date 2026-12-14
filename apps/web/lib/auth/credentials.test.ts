import { describe, expect, it } from "vitest";
import { hashPassword, parseCredentials, verifyPassword } from "./credentials";

describe("account credentials", () => {
  it("normalizes the email and preserves the exact password", () => {
    const password = " long password ";
    expect(parseCredentials({ email: "  Learner@EXAMPLE.test ", password })).toEqual({
      email: "learner@example.test",
      password,
    });
  });

  it.each([
    { email: "learner", password: "a valid password" },
    { email: "learner@example.test", password: "short" },
    { email: "learner@example.test", password: "a".repeat(129) },
    { email: "learner@example.test", password: 123 },
  ])("rejects invalid credentials", (input) => {
    expect(parseCredentials(input)).toBeNull();
  });

  it("uses a separate salt for each hash and accepts only the matching password", async () => {
    const password = "a local test password";
    const storedHash = await hashPassword(password);
    expect(await hashPassword(password)).not.toBe(storedHash);
    expect(await verifyPassword(password, storedHash)).toBe(true);
    expect(await verifyPassword("a different password", storedHash)).toBe(false);
    expect(await verifyPassword(password, `${storedHash}:invalid`)).toBe(false);
  });
});
