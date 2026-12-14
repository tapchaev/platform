import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cache } from "react";
import bundledLinux from "../../../../content/build/linux.json";
import bundledManifest from "../../../../content/build/manifest.json";
import type { Branch, Manifest } from "../../../../packages/content/contract";
import { assertBranchSchema } from "../../../../packages/content/schema.mts";
import { readContentVersion, readPublishedContent } from "../../../../packages/content/versioned-content.mts";

export type ContentSnapshot = { version: string | null; manifest: Manifest };

export const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
export const contentOutput = resolve(projectRoot, process.env.CONTENT_BUILD_DIR || "content/build");

const bundledSnapshot: ContentSnapshot = { version: null, manifest: bundledManifest };

export const getPublishedSnapshot = cache(async (): Promise<ContentSnapshot> =>
  await readPublishedContent(contentOutput) ?? bundledSnapshot,
);

export function getCandidateSnapshot(version: string) {
  return readContentVersion(contentOutput, version);
}

export const readSnapshotBranch = cache(async (snapshot: ContentSnapshot, branchId: string): Promise<Branch | undefined> => {
  const summary = snapshot.manifest.branches.find(({ id }) => id === branchId);
  if (!summary?.contentRef) return;
  if (snapshot.version === null) return branchId === "linux" ? bundledLinux as Branch : undefined;
  if (summary.contentRef !== `${branchId}.json` || !/^[a-f0-9]{64}$/.test(snapshot.version)) {
    throw new Error("Invalid published content reference");
  }
  const branch: unknown = JSON.parse(await readFile(
    join(contentOutput, "versions", snapshot.version, summary.contentRef), "utf8",
  ));
  assertBranchSchema(branch);
  if (branch.id !== branchId) throw new Error("Content branch does not match its manifest");
  return branch;
});

export function usesBundledLinux(snapshot: ContentSnapshot) {
  const sourceDigest = snapshot.manifest.branches.find(({ id }) => id === "linux")?.sourceDigest;
  return !!sourceDigest &&
    sourceDigest === bundledManifest.branches.find(({ id }) => id === "linux")?.sourceDigest;
}
