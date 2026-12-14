import { describe, expect, it } from "vitest";
import bundledManifest from "../../../content/build/manifest.json";
import { branchesFromManifest, getBranchState, type Branch, type BranchId } from "./branches";

const branches = branchesFromManifest(bundledManifest);

function findBranch(id: BranchId): Branch {
  const branch = branches.find((candidate) => candidate.id === id);
  if (!branch) {
    throw new Error(`Missing branch: ${id}`);
  }
  return branch;
}

describe("getBranchState", () => {
  it("only opens Linux on the initial map", () => {
    const availableIds = branches
      .filter((branch) => getBranchState(branch).kind === "available")
      .map(({ id }) => id);

    expect(availableIds).toEqual(["linux"]);
  });

  it("keeps an unpublished branch locked even with completed prerequisites and progress", () => {
    expect(getBranchState(findBranch("python"), { linux: 100, networks: 100, python: 100 }))
      .toEqual({ kind: "locked", reason: "no_content", label: "Скоро" });
  });

  it("requires every group for published Python and reports the unmet group", () => {
    const python = { ...findBranch("python"), contentReady: true };

    expect(getBranchState(python, { linux: 100, networks: 99 })).toEqual({
      kind: "locked",
      reason: "prerequisites",
      label: "Закрыта",
      unmetGroups: [{ anyOf: ["networks"] }],
    });
    expect(getBranchState(python, { linux: 100, networks: 100 }).kind).toBe("available");
  });

  it("accepts either alternative for published Backend", () => {
    const backend = { ...findBranch("backend"), contentReady: true };

    expect(getBranchState(backend, { python: 99, golang: 99 }).kind).toBe("locked");
    expect(getBranchState(backend, { python: 100 }).kind).toBe("available");
    expect(getBranchState(backend, { golang: 100 }).kind).toBe("available");
  });

  it("distinguishes zero, partial and complete progress", () => {
    const linux = findBranch("linux");

    expect(getBranchState(linux, { linux: 0 }).kind).toBe("available");
    expect(getBranchState(linux, { linux: 42 })).toEqual({
      kind: "in_progress",
      label: "В процессе",
      percent: 42,
    });
    expect(getBranchState(linux, { linux: 100 }).kind).toBe("completed");
  });
});

describe("branchesFromManifest", () => {
  it("opens a new direction only when the manifest references its content", () => {
    const example = { id: "example", title: "Тестовая ветка", prerequisites: [] };
    const [closed, open] = branchesFromManifest({
      schemaVersion: 1,
      branches: [
        example,
        { ...example, id: "published-example", contentRef: "published-example.json" },
      ],
    });

    expect(getBranchState(closed).kind).toBe("locked");
    expect(getBranchState(open).kind).toBe("available");
  });
});
