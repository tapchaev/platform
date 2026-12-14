import { beforeEach, describe, expect, it, vi } from "vitest";
import { PUT } from "../../app/api/progress/route";
import { getCurrentUserId } from "../../auth";
import { getPublishedSnapshot } from "../content/snapshots";
import { getProgressCatalog, type ProgressCatalog } from "../content/progress-catalog";
import { readProgress, saveProgress } from "./progress";

vi.mock("../../auth", () => ({ getCurrentUserId: vi.fn() }));
vi.mock("../content/snapshots", () => ({ getPublishedSnapshot: vi.fn() }));
vi.mock("../content/progress-catalog", () => ({ getProgressCatalog: vi.fn() }));
vi.mock("./progress", () => ({ readProgress: vi.fn(), saveProgress: vi.fn() }));

const firstUserId = "a76fd893-06d9-4be6-baf8-60d01231a932";
const secondUserId = "7ce98c8e-983c-45b3-a0be-286275be97a4";

const snapshot = {
  version: null,
  manifest: {
    schemaVersion: 1,
    branches: [
      { id: "linux", title: "Linux", contentRef: "linux.json", prerequisites: [] },
      { id: "example", title: "Example", contentRef: "example.json", prerequisites: [{ anyOf: ["linux"] }] },
    ],
  },
};

function update(expectedUserId?: string, details: Record<string, unknown> = {}) {
  return new Request("http://localhost/api/progress", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ expectedUserId, lessonId: "linux-1", position: 1, completedStep: 0, ...details }),
  });
}

describe("progress API session binding", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getCurrentUserId).mockResolvedValue(secondUserId);
    vi.mocked(getPublishedSnapshot).mockResolvedValue(snapshot);
    vi.mocked(getProgressCatalog).mockResolvedValue({
      lessons: new Map([
        ["linux-1", { branchId: "linux", lesson: { steps: [null, null, null] } }],
        ["example-1", { branchId: "example", lesson: { steps: [null] } }],
      ]),
    } as unknown as ProgressCatalog);
    vi.mocked(saveProgress).mockResolvedValue(true);
    vi.mocked(readProgress).mockResolvedValue({
      xp: 1,
      branches: { linux: { completedLessons: 0, totalLessons: 49, percent: 1, started: true } },
      linux: { completedLessons: 0, totalLessons: 49, percent: 1, started: true },
      motivation: {
        streak: { days: 1, armor: 0, activeToday: true },
        rank: { title: "Новичок", nextRankXp: 100 },
        badges: [],
      },
      lesson: { position: 1, completed: false },
    });
  });

  it("rejects a request from a tab opened under another account before writing", async () => {
    const response = await PUT(update(firstUserId));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: "account_changed" });
    expect(saveProgress).not.toHaveBeenCalled();
  });

  it.each([undefined, "invalid"])("requires an expected user UUID (%s)", async (value) => {
    expect((await PUT(update(value))).status).toBe(400);
    expect(saveProgress).not.toHaveBeenCalled();
  });

  it("uses the current session ID for the write", async () => {
    expect((await PUT(update(secondUserId.toUpperCase()))).status).toBe(200);
    expect(saveProgress).toHaveBeenCalledWith(
      secondUserId, { lessonId: "linux-1", position: 1, completedStep: 0 }, expect.any(Object),
    );
  });

  it("rejects a step displayed in an older version before writing", async () => {
    const response = await PUT(update(secondUserId, { contentVersion: "a".repeat(64) }));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: "content_changed" });
    expect(saveProgress).not.toHaveBeenCalled();
  });

  it("rejects a lesson of a branch with incomplete prerequisites", async () => {
    expect((await PUT(update(secondUserId, { lessonId: "example-1" }))).status).toBe(404);
    expect(saveProgress).not.toHaveBeenCalled();
  });

  it("accepts progress for a new published branch after its prerequisites are completed", async () => {
    const progress = await readProgress(secondUserId);
    vi.mocked(readProgress).mockResolvedValue({
      ...progress,
      branches: { linux: { ...progress.linux, percent: 100 } },
    });
    expect((await PUT(update(secondUserId, { lessonId: "example-1", contentVersion: null }))).status).toBe(200);
    expect(saveProgress).toHaveBeenCalledWith(
      secondUserId, { lessonId: "example-1", position: 1, completedStep: 0 }, expect.any(Object),
    );
  });
});
