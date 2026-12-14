import { cp, mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildContentCandidate, publishContentVersion } from "../../../../packages/content/versioned-content.mts";
import { POST as build } from "../../app/api/admin/content/build/route";
import { POST as publish } from "../../app/api/admin/content/publish/route";

const staff = vi.hoisted(() => ({ check: vi.fn(), output: "", projectRoot: "" }));
vi.mock("./authorization", () => ({ getCurrentStaff: staff.check }));
vi.mock("../content/snapshots", () => ({
  get contentOutput() { return staff.output; },
  get projectRoot() { return staff.projectRoot; },
}));

const baseURL = "http://localhost:3100";
const text = "Заголовок курса\n📚 Lesson: Первый урок (1 of 1)\nУЧИТЕЛЬ\nПервый шаг.\n";

function request(operation: "build" | "publish", options: RequestInit = {}) {
  return new Request(`${baseURL}/api/admin/content/${operation}`, { method: "POST", ...options });
}

function upload(id: string, title: string, source: string, prerequisites = "") {
  const form = new FormData();
  form.set("branchId", id);
  form.set("title", title);
  form.set("prerequisites", prerequisites);
  form.set("file", new File([source], "course.txt", { type: "text/plain" }));
  return request("build", { body: form });
}

function publishRequest(version: string) {
  return request("publish", {
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ version }),
  });
}

describe("admin content routes", () => {
  let repo: string;

  beforeAll(async () => {
    repo = await mkdtemp(join(tmpdir(), "obarg-admin-test-"));
    staff.output = join(repo, "build");
    staff.projectRoot = dirname(repo);
    const fixtures = fileURLToPath(new URL("../../../../content/", import.meta.url));
    const content = join(repo, "content");
    await mkdir(content);
    await Promise.all(["branches.json", "overviews", "sources"].map((item) =>
      cp(join(fixtures, item), join(content, item), { recursive: true })));
    vi.stubEnv("CONTENT_SOURCE_REPO", repo);
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    await rm(repo, { recursive: true, force: true });
  });

  beforeEach(() => {
    staff.check.mockReset().mockResolvedValue(null);
  });

  it("denies students and requires admin access for publication", async () => {
    expect((await build(upload("test-branch", "Тестовая ветка", text))).status).toBe(403);
    expect(staff.check).toHaveBeenLastCalledWith("teacher");

    staff.check.mockImplementation(async (required: string) =>
      required === "teacher" ? { role: "teacher", userId: "teacher-id" } : null);
    expect((await publish(publishRequest("a".repeat(64)))).status).toBe(403);
    expect(staff.check).toHaveBeenLastCalledWith("admin");
  });

  it("rejects foreign origins, path segments and oversized requests before the build", async () => {
    staff.check.mockResolvedValue({ role: "admin", userId: "admin-id" });
    expect((await build(request("build", { headers: { origin: "https://example.test" } }))).status).toBe(403);
    expect(staff.check).not.toHaveBeenCalled();
    expect((await build(upload("../outside", "Некорректная ветка", text))).status).toBe(400);
    expect((await build(request("build", { headers: { "content-length": String(4 * 1024 * 1024) } }))).status).toBe(413);
  });

  it("uses the browser host when Next normalizes the route URL to localhost", async () => {
    staff.check.mockResolvedValue({ role: "admin", userId: "admin-id" });
    const fromBrowser = (origin: string, fetchSite = "same-origin") => request("publish", {
      headers: {
        host: "127.0.0.1:3100",
        origin,
        "sec-fetch-site": fetchSite,
        "content-type": "application/json",
      },
      body: JSON.stringify({ version: "invalid" }),
    });

    expect((await publish(fromBrowser("http://127.0.0.1:3100"))).status).toBe(400);
    expect(staff.check).toHaveBeenLastCalledWith("admin");

    staff.check.mockClear();
    expect((await publish(fromBrowser("http://localhost:3100"))).status).toBe(403);
    expect((await publish(fromBrowser("http://127.0.0.1:3000"))).status).toBe(403);
    expect((await publish(fromBrowser("http://127.0.0.1:3100", "cross-site"))).status).toBe(403);
    expect(staff.check).not.toHaveBeenCalled();
  });

  it("requires a baseline release for uploads and builds from files", async () => {
    staff.check.mockResolvedValue({ role: "teacher", userId: "teacher-id" });
    const configPath = join(repo, "content/branches.json");
    const config = await readFile(configPath, "utf8");
    const previousOutput = staff.output;
    staff.output = join(repo, "uninitialized-build");
    try {
      const response = await build(upload("uninitialized-branch", "Ветка черновика", text));
      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({ error: expect.stringContaining("corepack pnpm content:init") });
      const rebuild = await build(request("build"));
      expect(rebuild.status).toBe(409);
      expect(await rebuild.json()).toMatchObject({ error: expect.stringContaining("corepack pnpm content:init") });
      expect(await readFile(configPath, "utf8")).toBe(config);
      await expect(readFile(join(staff.output, "versions"))).rejects.toMatchObject({ code: "ENOENT" });
      await expect(readFile(join(repo, "content/sources/uninitialized-branch/lessons.txt")))
        .rejects.toMatchObject({ code: "ENOENT" });
      await expect(readFile(join(staff.output, "published.json"))).rejects.toMatchObject({ code: "ENOENT" });
    } finally {
      staff.output = previousOutput;
    }
  });

  it("resolves relative source directories against the project root for admin builds", async () => {
    staff.check.mockResolvedValue({ role: "teacher", userId: "teacher-id" });
    const previousOutput = staff.output;
    staff.output = join(repo, "relative-sources-build");
    vi.stubEnv("CONTENT_SOURCE_REPO", basename(repo));
    try {
      const baseline = await buildContentCandidate(repo, staff.output);
      await publishContentVersion(staff.output, baseline.version);

      const response = await build(request("build"));
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ version: baseline.version });
    } finally {
      staff.output = previousOutput;
      vi.stubEnv("CONTENT_SOURCE_REPO", repo);
    }
  });

  it("keeps the previous release on invalid input and retains earlier uploads for the next candidate", async () => {
    staff.check.mockResolvedValue({ role: "admin", userId: "admin-id" });
    const baseline = await buildContentCandidate(repo, staff.output);
    await publishContentVersion(staff.output, baseline.version);
    const pointer = join(staff.output, "published.json");
    const previous = await readFile(pointer, "utf8");
    const config = await readFile(join(repo, "content/branches.json"), "utf8");

    const invalid = await build(upload("test-branch", "Тестовая ветка", "Учебник без структуры"));
    expect(invalid.status).toBe(422);
    expect(await readFile(pointer, "utf8")).toBe(previous);
    expect(await readFile(join(repo, "content/branches.json"), "utf8")).toBe(config);

    const first = await build(upload("test-branch", "Тестовая ветка", text));
    expect(first.status).toBe(200);
    const { version } = await first.json() as { version: string };
    expect(await readFile(pointer, "utf8")).toBe(previous);
    expect(await readFile(join(repo, "content/sources/test-branch/lessons.txt"), "utf8")).toBe(text);

    expect((await publish(publishRequest(version))).status).toBe(200);
    expect(JSON.parse(await readFile(pointer, "utf8"))).toEqual({ version });

    const another = await build(upload("second-branch", "Следующая ветка", text, "test-branch"));
    expect(another.status).toBe(200);
    const { manifest } = await another.json() as Awaited<ReturnType<typeof buildContentCandidate>>;
    expect(manifest.branches).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "test-branch", contentRef: "test-branch.json" }),
      expect.objectContaining({ id: "second-branch", contentRef: "second-branch.json" }),
    ]));
    expect(JSON.parse(await readFile(pointer, "utf8"))).toEqual({ version });
  }, 15_000);
});
