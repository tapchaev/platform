import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Branch, BranchSummary, CoverageReport, Manifest, SourceSpan } from "./contract.ts";
import { parseLinuxContent } from "./parse-linux.mts";
import { assertBranchSchema, assertCoverageSchema, assertManifestSchema } from "./schema.mts";

const SOURCE_PATH = "content/sources/linux/linux.txt";
const SCHEMA_VERSION = 1;
const LESSON_COUNT = 49;
const MIN_COVERAGE = 0.99;

type OverviewLesson = { sourceOrdinal: number; sourceLine: number; title: string };
type Overview = { introduction: OverviewLesson; groups: OverviewLesson[][]; tests: OverviewLesson[] };
type BranchConfig = Record<string, { title: string; prerequisiteGroups: { anyOf: string[] }[] }>;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function validateSpan(span: SourceSpan, path: string, start: number, end: number) {
  assert(span.path === path && Number.isSafeInteger(span.startLine) && Number.isSafeInteger(span.endLine) &&
    start <= span.startLine && span.startLine <= span.endLine && span.endLine <= end,
  "Invalid source span " + JSON.stringify(span));
}

export function validateLinuxBranch(branch: Branch, overview: Overview, report: CoverageReport) {
  assert(branch.id === "linux", "Unexpected branch id");
  assert(report.coverage >= MIN_COVERAGE, "Linux source coverage below " + MIN_COVERAGE);
  assert(report.steps + report.structure + report.markup + report.unrecognizedCount === report.nonEmpty &&
    report.unrecognizedCount === report.unrecognized.length,
  "Linux source coverage totals do not reconcile");
  const expectedModules = [[overview.introduction], ...overview.groups, overview.tests];
  assert(expectedModules.flat().length === LESSON_COUNT && branch.modules.length === expectedModules.length,
    "Unexpected number of Linux modules or lessons");
  const seenIds = new Set<string>();

  function register(id: string) {
    assert(!seenIds.has(id), "Duplicate content id " + id);
    seenIds.add(id);
  }

  branch.modules.forEach((module, moduleIndex) => {
    register(module.id);
    validateSpan(module.sourceSpan, report.path, 1, report.sourceLineCount);
    const expectedLessons = expectedModules[moduleIndex];
    assert(module.lessons.length === expectedLessons.length, "Unexpected number of lessons in " + module.id);
    assert(module.sourceSpan.startLine === module.lessons[0]?.sourceSpan.startLine &&
      module.sourceSpan.endLine === module.lessons.at(-1)?.sourceSpan.endLine,
    "Invalid module range in " + module.id);

    module.lessons.forEach((lesson, lessonIndex) => {
      register(lesson.id);
      const expected = expectedLessons[lessonIndex];
      assert(lesson.id === "linux-" + expected.sourceOrdinal && lesson.sourceOrdinal === expected.sourceOrdinal &&
        lesson.title === expected.title && lesson.sourceSpan.startLine === expected.sourceLine,
      "Lesson differs from Linux overview at ordinal " + expected.sourceOrdinal);
      validateSpan(lesson.sourceSpan, report.path, module.sourceSpan.startLine, module.sourceSpan.endLine);
      assert(lesson.steps.length > 0, "Empty lesson " + lesson.id);
      let cursor = lesson.sourceSpan.startLine + 1;

      lesson.steps.forEach((step, stepIndex) => {
        register(step.id);
        validateSpan(step.sourceSpan, report.path, cursor, lesson.sourceSpan.endLine);
        assert(step.sourceText.split("\n").length === step.sourceSpan.endLine - step.sourceSpan.startLine + 1,
          "Text and source span do not match at " + step.id);
        cursor = step.sourceSpan.endLine + 1;
        if (step.kind === "student_choice") {
          assert(step.nextStepId === lesson.steps[stepIndex + 1]?.id, "Invalid next step reference in " + step.id);
        }
      });
    });
  });
}

function branchSummaries(config: BranchConfig, sourceDigest: string): BranchSummary[] {
  const entries = Object.entries(config);
  const ids = new Set(entries.map(([id]) => id));
  assert(ids.has("linux"), "Linux branch is missing from branch configuration");
  const edges = new Map<string, string[]>();

  const branches = entries.map(([id, branch]) => {
    assert(typeof branch.title === "string" && branch.title.length > 0 && Array.isArray(branch.prerequisiteGroups),
      "Invalid branch configuration for " + id);
    const targets = branch.prerequisiteGroups.flatMap(({ anyOf }) => {
      assert(Array.isArray(anyOf) && anyOf.length > 0, "Invalid prerequisite group for " + id);
      for (const target of anyOf) assert(ids.has(target), "Unknown prerequisite " + target + " in " + id);
      return anyOf;
    });
    edges.set(id, targets);
    return {
      id, title: branch.title, prerequisites: branch.prerequisiteGroups,
      ...(id === "linux" ? { contentRef: "linux.json", sourceDigest } : {}),
    };
  });

  const visited = new Set<string>();
  const visiting = new Set<string>();
  function visit(id: string) {
    if (visited.has(id)) return;
    assert(!visiting.has(id), "Prerequisite cycle at " + id);
    visiting.add(id);
    for (const target of edges.get(id) ?? []) visit(target);
    visiting.delete(id);
    visited.add(id);
  }
  for (const id of ids) visit(id);
  return branches;
}

export function asJson(value: unknown): string {
  return JSON.stringify(value, null, 2) + "\n";
}

export async function writeAtomic(path: string, value: string) {
  const temporary = path + "." + randomUUID() + ".tmp";
  await writeFile(temporary, value, { encoding: "utf8", flag: "wx" });
  try {
    await rename(temporary, path);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

export async function prepareLinuxContent(repo: string) {
  const [source, overviewFile] = await Promise.all([
    readFile(join(repo, SOURCE_PATH)),
    readFile(join(repo, "content/overviews/linux.json"), "utf8"),
  ]);
  const overview: Overview = JSON.parse(overviewFile);
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(source);
  const { branch, coverage } = parseLinuxContent(text, SOURCE_PATH);
  assertBranchSchema(branch);
  assertCoverageSchema(coverage);
  validateLinuxBranch(branch, overview, coverage);
  const sourceDigest = createHash("sha256").update(source).digest("hex");
  return { branch, coverage, sourceDigest };
}

export async function buildLinuxContent(repo: string, output: string): Promise<CoverageReport> {
  const [{ branch, coverage, sourceDigest }, configFile] = await Promise.all([
    prepareLinuxContent(repo),
    readFile(join(repo, "content/branches.json"), "utf8"),
  ]);
  const config: BranchConfig = JSON.parse(configFile);
  const manifest: Manifest = { schemaVersion: SCHEMA_VERSION, branches: branchSummaries(config, sourceDigest) };
  assertManifestSchema(manifest);

  await mkdir(output, { recursive: true });
  await writeAtomic(join(output, "linux.json"), asJson(branch));
  await writeAtomic(join(output, "linux.coverage.json"), asJson(coverage));
  await writeAtomic(join(output, "manifest.json"), asJson(manifest));
  return coverage;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const coverage = await buildLinuxContent(repo, process.argv[2] ? resolve(process.argv[2]) : join(repo, "content/build"));
  const counted = coverage.nonEmpty - coverage.unrecognizedCount;
  console.log("Linux: " + LESSON_COUNT + " lessons, " + counted + "/" + coverage.nonEmpty +
    " non-empty lines accounted for (" + (coverage.coverage * 100).toFixed(2) + "%).");
}
