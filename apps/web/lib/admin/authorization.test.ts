import { beforeEach, describe, expect, it, vi } from "vitest";
import { getCurrentUserId } from "../../auth";
import { getDatabase } from "../db";
import { getCurrentStaff } from "./authorization";

vi.mock("../../auth", () => ({ getCurrentUserId: vi.fn() }));
vi.mock("../db", () => ({ getDatabase: vi.fn() }));

const userId = "713b2de5-ad4a-48ef-8bd5-17b5d62077aa";
const readUser = vi.fn<() => Promise<{ role: "student" | "teacher" | "admin" }[]>>();
const mockDatabase = { select: () => ({ from: () => ({ where: readUser }) }) };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getCurrentUserId).mockResolvedValue(userId);
  vi.mocked(getDatabase).mockReturnValue(mockDatabase as unknown as ReturnType<typeof getDatabase>);
});

describe("getCurrentStaff", () => {
  it("rejects anonymous requests without a database lookup", async () => {
    vi.mocked(getCurrentUserId).mockResolvedValue(undefined);
    await expect(getCurrentStaff()).resolves.toBeNull();
    expect(getDatabase).not.toHaveBeenCalled();
  });

  it("rejects students and deleted accounts", async () => {
    readUser.mockResolvedValueOnce([{ role: "student" }]).mockResolvedValueOnce([]);
    await expect(getCurrentStaff()).resolves.toBeNull();
    await expect(getCurrentStaff()).resolves.toBeNull();
  });

  it("lets teachers prepare materials but denies administrator actions", async () => {
    readUser.mockResolvedValue([{ role: "teacher" }]);
    await expect(getCurrentStaff()).resolves.toEqual({ userId, role: "teacher" });
    await expect(getCurrentStaff("admin")).resolves.toBeNull();
  });

  it("checks administrator access again after the role is revoked in the same session", async () => {
    readUser.mockResolvedValueOnce([{ role: "admin" }]).mockResolvedValueOnce([{ role: "student" }]);
    await expect(getCurrentStaff("admin")).resolves.toEqual({ userId, role: "admin" });
    await expect(getCurrentStaff("admin")).resolves.toBeNull();
    expect(readUser).toHaveBeenCalledTimes(2);
  });
});
