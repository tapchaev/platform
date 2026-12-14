import { describe, expect, it } from "vitest";
import { branchPercent, parseProgressOwner, parseProgressUpdate } from "./progress-rules";

describe("progress rules", () => {
  it("accepts the canonical UUID of a progress owner and normalizes its case", () => {
    expect(parseProgressOwner("A76FD893-06D9-4BE6-BAF8-60D01231A932"))
      .toBe("a76fd893-06d9-4be6-baf8-60d01231a932");
  });

  it.each([undefined, null, 123, "linux-1", "a76fd893-06d9-4be6-baf8-60d01231a932\n"])(
    "rejects a missing or invalid owner (%s)",
    (value) => expect(parseProgressOwner(value)).toBeNull(),
  );

  it("allows revisiting earlier steps and completing the last one", () => {
    expect(parseProgressUpdate({ lessonId: "linux-1", position: 0 }, 3)).toMatchObject({ position: 0 });
    expect(parseProgressUpdate({ lessonId: "linux-1", position: 3, completedStep: 2 }, 3))
      .toEqual({ lessonId: "linux-1", position: 3, completedStep: 2 });
  });

  it.each([
    { position: -1 },
    { position: 4, completedStep: 3 },
    { position: 1.5 },
    { position: 0, completedStep: -1 },
    { position: 3, completedStep: 0 },
    { position: 1, completedStep: "0" },
  ])("rejects invalid positions and mismatched completions", (input) => {
    expect(parseProgressUpdate({ lessonId: "linux-1", ...input }, 3)).toBeNull();
  });

  it("keeps a started course in progress until all steps are complete", () => {
    expect(branchPercent(0, 9428)).toBe(0);
    expect(branchPercent(1, 9428)).toBe(1);
    expect(branchPercent(9427, 9428)).toBe(99);
    expect(branchPercent(9428, 9428)).toBe(100);
  });
});
