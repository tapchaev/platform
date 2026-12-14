import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, rename, rm, rmdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { asJson, prepareLinuxContent, writeAtomic } from "./build-linux.mts";
import type { Branch, BranchSummary, CoverageReport, Manifest, Step } from "./contract.ts";
import { parseCourseContent } from "./parse-linux.mts";
import { assertBranchSchema, assertCoverageSchema, assertManifestSchema } from "./schema.mts";

const VERSION = /^[0-9a-f]{64}$/u;
const BRANCH_ID = /^[a-z][a-z0-9-]{0,62}[a-z0-9]$|^[a-z]$/u;
const SOURCES = "content/sources";
const MANIFEST = "manifest.json";
const POINTER = "published.json";
const PUBLICATION_LOCK = ".publish.lock";
const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BUNDLED_OUTPUT = join(PROJECT_ROOT, "content/build");
const BUNDLE_BASELINE = ".bundled-baseline";
const BUNDLE_FILES = [MANIFEST, "linux.json", "linux.coverage.json"] as const;

export interface ContentVersion {
  version: string;
  manifest: Manifest;
}

type LessonSteps = Map<string, Step[]>;
type ContentFiles = ReadonlyMap<string, string | Buffer>;
type VerifiedContent = ContentVersion & { lessons: LessonSteps; files: ReadonlyMap<string, Buffer> };

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function digest(value: string | Buffer) {
  return createHash("sha256").update(value).digest("hex");
}

function digestFiles(files: ContentFiles) {
  return digest(JSON.stringify([...files.keys()].sort().map((name) => [name, digest(files.get(name)!)])));
}

function errorCode(error: unknown) {
  return error instanceof Error && "code" in error ? error.code : undefined;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype;
}

function validateManifest(manifest: unknown): asserts manifest is Manifest {
  assertManifestSchema(manifest);
  assert(manifest.schemaVersion === 1, "Unsupported content schema version");
  const branches = new Map<string, BranchSummary>();
  for (const summary of manifest.branches) {
    const { id, title, contentRef, sourceDigest } = summary;
    assert(BRANCH_ID.test(id) && id !== "manifest", "Invalid branch ID: " + id);
    assert(title.trim().length > 0, "Empty branch title: " + id);
    assert(!branches.has(id), "Duplicate branch ID: " + id);
    assert(contentRef === undefined ? sourceDigest === undefined : contentRef === id + ".json" && sourceDigest !== undefined,
      "Invalid content reference for " + id);
    branches.set(id, summary);
  }

  const active = new Set<string>();
  const visited = new Set<string>();
  function visit(summary: BranchSummary) {
    const { id, prerequisites } = summary;
    assert(!active.has(id), "Prerequisite cycle: " + [...active, id].join(" -> "));
    if (visited.has(id)) return;
    active.add(id);
    for (const { anyOf } of prerequisites) {
      for (const target of anyOf) {
        const dependency = branches.get(target);
        assert(dependency, "Unknown prerequisite " + target + " in " + id);
        visit(dependency);
      }
    }
    active.delete(id);
    visited.add(id);
  }
  for (const summary of branches.values()) visit(summary);
  assert(branches.has("linux"), "Linux branch is missing from branch configuration");
}

function manifestFromConfig(value: unknown): Manifest {
  assert(isObject(value), "Invalid branch configuration: expected an object");
  const branches = Object.entries(value).map(([id, config]) => {
    assert(isObject(config) && Object.keys(config).every((key) =>
      ["title", "prerequisiteGroups", "contentReady"].includes(key)) &&
      (!Object.hasOwn(config, "contentReady") || typeof config.contentReady === "boolean"),
    "Invalid branch configuration for " + id);
    return { id, title: config.title, prerequisites: config.prerequisiteGroups };
  });
  const manifest: unknown = { schemaVersion: 1, branches };
  validateManifest(manifest);
  return manifest;
}

function validateCoverage(report: unknown): asserts report is CoverageReport {
  assertCoverageSchema(report);
  assert(report.coverage >= 0.99,
    "Coverage below 99% in " + report.path + " (" + report.unrecognizedCount + " unrecognized lines)");
  assert(report.steps + report.structure + report.markup + report.unrecognizedCount === report.nonEmpty &&
    report.unrecognizedCount === report.unrecognized.length &&
    report.coverage === (report.nonEmpty - report.unrecognizedCount) / report.nonEmpty,
  "Coverage totals do not reconcile for " + report.path);
}

async function prepareCourse(repo: string, id: string) {
  const sourceDir = `${SOURCES}/${id}`;
  const entries = await readdir(join(repo, sourceDir), { withFileTypes: true });
  const filenames = entries.filter(({ name }) => name.endsWith(".txt")).map((entry) => {
    assert(entry.isFile(), "Expected a regular source file: " + entry.name);
    return entry.name;
  }).sort();
  assert(filenames.length > 0, "No .txt sources in " + sourceDir);

  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const sources = new Map<string, Buffer>();
  const modules: Branch["modules"] = [];
  const reports: CoverageReport[] = [];
  let total: number | undefined;
  for (const name of filenames) {
    const path = `${sourceDir}/${name}`;
    const bytes = await readFile(join(repo, path));
    sources.set(path, bytes);
    const { branch, coverage, lessonTotal } = parseCourseContent(decoder.decode(bytes), path, id, total);
    total = lessonTotal;
    assertBranchSchema(branch);
    validateCoverage(coverage);
    modules.push(...branch.modules);
    reports.push(coverage);
  }
  modules.sort((a, b) => a.lessons[0].sourceOrdinal - b.lessons[0].sourceOrdinal);
  let lastOrdinal = 0;
  for (const { lessons } of modules) {
    for (const { sourceOrdinal } of lessons) {
      assert(sourceOrdinal > lastOrdinal, "Overlapping lesson ordinals in " + id);
      lastOrdinal = sourceOrdinal;
    }
  }
  return { branch: { id, modules }, reports, sourceDigest: digestFiles(sources) };
}

function versionDirectory(output: string, version: string) {
  assert(VERSION.test(version), "Invalid content version ID");
  return join(output, "versions", version);
}

async function writeSnapshotDirectory(directory: string, files: ContentFiles) {
  const parent = dirname(directory);
  await mkdir(parent, { recursive: true });
  const staging = await mkdtemp(join(parent, ".staging-"));
  try {
    for (const [name, bytes] of files) {
      await writeFile(join(staging, name), bytes, { flag: "wx" });
    }
    await rename(staging, directory);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

async function writeCandidate(output: string, version: string, files: ContentFiles) {
  try {
    await writeSnapshotDirectory(versionDirectory(output, version), files);
  } catch (error) {
    if (errorCode(error) !== "EEXIST" && errorCode(error) !== "ENOTEMPTY") throw error;
    await verifyCandidate(output, version);
  }
}

export async function buildContentCandidate(repo: string, output: string): Promise<ContentVersion> {
  const [config, entries] = await Promise.all([
    readFile(join(repo, "content/branches.json"), "utf8"),
    readdir(join(repo, SOURCES), { withFileTypes: true }),
  ]);
  const manifest = manifestFromConfig(JSON.parse(config));
  const configured = new Set(manifest.branches.map(({ id }) => id));
  const directories = new Set<string>();
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    assert(configured.has(entry.name), "Unknown source branch: " + entry.name);
    assert(entry.isDirectory(), "Expected a source directory for " + entry.name);
    directories.add(entry.name);
  }
  assert(directories.has("linux"), "Linux source directory is missing");

  const files = new Map<string, string>();
  for (const summary of manifest.branches) {
    const { id } = summary;
    if (!directories.has(id)) continue;
    const course = id === "linux" ? await prepareLinuxContent(repo) : await prepareCourse(repo, id);
    const reports = "coverage" in course ? [course.coverage] : course.reports;
    summary.contentRef = id + ".json";
    summary.sourceDigest = course.sourceDigest;
    files.set(summary.contentRef, asJson(course.branch));
    files.set(id + ".coverage.json", asJson(reports));
  }
  validateManifest(manifest);
  files.set(MANIFEST, asJson(manifest));
  const version = digestFiles(files);
  await writeCandidate(output, version, files);
  return { version, manifest };
}

function parseManifest(bytes: string): Manifest {
  const value: unknown = JSON.parse(bytes);
  validateManifest(value);
  return value;
}

export async function readContentVersion(output: string, version: string): Promise<ContentVersion> {
  const bytes = await readFile(join(versionDirectory(output, version), MANIFEST), "utf8");
  return { version, manifest: parseManifest(bytes) };
}

export async function readPublishedContent(output: string): Promise<ContentVersion | null> {
  let pointer: string;
  try {
    pointer = await readFile(join(output, POINTER), "utf8");
  } catch (error) {
    if (errorCode(error) === "ENOENT") return null;
    throw error;
  }
  const value: unknown = JSON.parse(pointer);
  assert(isObject(value) && Object.keys(value).length === 1 && typeof value.version === "string",
    "Invalid published content pointer");
  return readContentVersion(output, value.version);
}

function collectLessonSteps(lessons: LessonSteps, id: string, bytes: Buffer) {
  const branch: unknown = JSON.parse(bytes.toString("utf8"));
  assertBranchSchema(branch);
  assert(branch.id === id, "Unexpected course ID in " + id + ".json");
  for (const module of branch.modules) {
    for (const lesson of module.lessons) {
      assert(!lessons.has(lesson.id), "Duplicate lesson ID: " + lesson.id);
      lessons.set(lesson.id, lesson.steps);
    }
  }
}

async function verifyCandidate(output: string, version: string): Promise<VerifiedContent> {
  const directory = versionDirectory(output, version);
  const manifestBytes = await readFile(join(directory, MANIFEST));
  const manifest = parseManifest(manifestBytes.toString("utf8"));
  assert(manifest.branches.some(({ id, contentRef }) => id === "linux" && contentRef), "Linux course is missing");
  const files = new Map<string, Buffer>([[MANIFEST, manifestBytes]]);
  const lessons: LessonSteps = new Map();
  for (const { id, contentRef } of manifest.branches) {
    if (contentRef === undefined) continue;
    const reportName = id + ".coverage.json";
    const [branchBytes, reportBytes] = await Promise.all([
      readFile(join(directory, contentRef)),
      readFile(join(directory, reportName)),
    ]);
    collectLessonSteps(lessons, id, branchBytes);
    const reports: unknown = JSON.parse(reportBytes.toString("utf8"));
    assert(Array.isArray(reports) && reports.length > 0, "Missing coverage reports for " + id);
    for (const report of reports) validateCoverage(report);
    files.set(contentRef, branchBytes);
    files.set(reportName, reportBytes);
  }
  assert(digestFiles(files) === version, "Content version does not match its artifacts");
  return { version, manifest, lessons, files };
}

async function readOptionalFile(filename: string): Promise<Buffer | undefined> {
  try {
    return await readFile(filename);
  } catch (error) {
    if (errorCode(error) === "ENOENT") return undefined;
    throw error;
  }
}

async function readBundledLessons(bundledOutput: string): Promise<LessonSteps> {
  const lessons: LessonSteps = new Map();
  const baseline = join(bundledOutput, BUNDLE_BASELINE);
  const pinnedManifest = await readOptionalFile(join(baseline, MANIFEST));
  const bytes = pinnedManifest ?? await readOptionalFile(join(bundledOutput, MANIFEST));
  if (!bytes) return lessons;
  const manifest = parseManifest(bytes.toString("utf8"));
  const linux = manifest.branches.find(({ id }) => id === "linux");
  assert(linux?.contentRef, "Bundled Linux course is missing");
  collectLessonSteps(lessons, "linux", await readFile(join(pinnedManifest ? baseline : bundledOutput, linux.contentRef)));
  return lessons;
}

async function withPublicationLock<T>(output: string, action: () => Promise<T>): Promise<T> {
  await mkdir(output, { recursive: true });
  const lock = join(output, PUBLICATION_LOCK);
  const deadline = Date.now() + 10_000;
  for (;;) {
    try {
      await mkdir(lock);
      break;
    } catch (error) {
      if (errorCode(error) !== "EEXIST") throw error;
      if (Date.now() >= deadline) throw new Error("Content publication is busy");
      await setTimeout(25);
    }
  }
  try {
    return await action();
  } finally {
    await rmdir(lock);
  }
}

function assertCompatibleLessons(lessons: LessonSteps, previous: LessonSteps) {
  for (const [id, steps] of previous) {
    const updated = lessons.get(id);
    assert(updated, "Cannot remove published lesson: " + id);
    // Positions, XP and badges use the lesson ID and the index of the completed step.
    assert(isDeepStrictEqual(updated, steps), "Cannot change steps of published lesson: " + id);
  }
}

async function writePublication(output: string, { version, manifest }: ContentVersion): Promise<ContentVersion> {
  await writeAtomic(join(output, POINTER), asJson({ version }));
  return { version, manifest };
}

async function readPreviousPublication(bundledOutput: string, previousOutput?: string): Promise<VerifiedContent | null> {
  const previous = previousOutput ? resolve(PROJECT_ROOT, previousOutput) : bundledOutput;
  const snapshot = await readPublishedContent(previous);
  if (snapshot) return verifyCandidate(previous, snapshot.version);
  assert(!previousOutput, "Previous content store has no publication: " + previous);
  return null;
}

export function publishContentVersion(
  output: string, version: string, bundledOutput = BUNDLED_OUTPUT, previousOutput = process.env.CONTENT_PREVIOUS_BUILD_DIR,
): Promise<ContentVersion> {
  return withPublicationLock(output, async () => {
    const candidate = await verifyCandidate(output, version);
    const current = await readPublishedContent(output);
    if (current?.version === version) return current;
    const previous = current
      ? await verifyCandidate(output, current.version)
      : await readPreviousPublication(bundledOutput, previousOutput);
    assertCompatibleLessons(candidate.lessons, previous?.lessons ?? await readBundledLessons(bundledOutput));
    return writePublication(output, candidate);
  });
}

export function initializePublishedContent(
  repo: string, output: string, bundledOutput = BUNDLED_OUTPUT, previousOutput = process.env.CONTENT_PREVIOUS_BUILD_DIR,
): Promise<ContentVersion> {
  return withPublicationLock(output, async () => {
    const current = await readPublishedContent(output);
    if (current) return current;

    const previous = await readPreviousPublication(bundledOutput, previousOutput);
    if (previous) {
      assertCompatibleLessons(previous.lessons, await readBundledLessons(bundledOutput));
      await writeCandidate(output, previous.version, previous.files);
      return writePublication(output, previous);
    }
    const { version } = await buildContentCandidate(repo, output);
    const candidate = await verifyCandidate(output, version);
    assertCompatibleLessons(candidate.lessons, await readBundledLessons(bundledOutput));
    return writePublication(output, candidate);
  });
}

async function readBundleFiles(directory: string): Promise<Map<string, Buffer> | null> {
  const files = new Map<string, Buffer>();
  for (const name of BUNDLE_FILES) {
    const bytes = await readOptionalFile(join(directory, name));
    if (bytes) files.set(name, bytes);
  }
  if (files.size === 0) return null;
  assert(files.size === BUNDLE_FILES.length, "Incomplete bundled Linux artifacts in " + directory);
  const manifest = parseManifest(files.get(MANIFEST)!.toString("utf8"));
  assert(manifest.branches.some(({ id, contentRef }) => id === "linux" && contentRef), "Bundled Linux course is missing");
  collectLessonSteps(new Map(), "linux", files.get("linux.json")!);
  validateCoverage(JSON.parse(files.get("linux.coverage.json")!.toString("utf8")));
  return files;
}

async function bundleFromPublication(output: string): Promise<ContentFiles> {
  const published = await readPublishedContent(output);
  assert(published, "Content must be published before bundling Linux");
  const { manifest, files } = await verifyCandidate(output, published.version);
  const bundledManifest = {
    ...manifest,
    branches: manifest.branches.map((summary) => {
      if (summary.id === "linux") return summary;
      const { id, title, prerequisites } = summary;
      return { id, title, prerequisites };
    }),
  };
  const coverage = JSON.parse(files.get("linux.coverage.json")!.toString("utf8"));
  return new Map<string, string | Buffer>([
    [MANIFEST, asJson(bundledManifest)],
    ["linux.json", files.get("linux.json")!],
    ["linux.coverage.json", asJson(coverage[0])],
  ]);
}

export function ensureBundledContent(output: string, bundledOutput = BUNDLED_OUTPUT): Promise<void> {
  return withPublicationLock(bundledOutput, async () => {
    const baseline = join(bundledOutput, BUNDLE_BASELINE);
    let files: ContentFiles | null = await readBundleFiles(baseline);
    if (!files) {
      files = await bundleFromPublication(output);
      await writeSnapshotDirectory(baseline, files);
    }
    for (const [name, content] of files) {
      const path = join(bundledOutput, name);
      const bytes = typeof content === "string" ? Buffer.from(content) : content;
      if (!(await readOptionalFile(path))?.equals(bytes)) {
        await writeAtomic(path, bytes.toString("utf8"));
      }
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const repo = resolve(PROJECT_ROOT, process.env.CONTENT_SOURCE_REPO || ".");
  const output = resolve(PROJECT_ROOT, process.env.CONTENT_BUILD_DIR || "content/build");
  const [, , action, version, ...extra] = process.argv;
  if (action === "build" && version === undefined) {
    console.log((await buildContentCandidate(repo, output)).version);
  } else if (action === "init" && version === undefined) {
    console.log((await initializePublishedContent(repo, output)).version);
  } else if (action === "bundle" && version === undefined) {
    await ensureBundledContent(output);
  } else if (action === "publish" && version && extra.length === 0) {
    console.log((await publishContentVersion(output, version)).version);
  } else {
    throw new Error("Usage: versioned-content.mts init | bundle | build | publish <version>");
  }
}
