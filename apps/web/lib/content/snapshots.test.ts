import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";

const repo = fileURLToPath(new URL("../../../..", import.meta.url)).replace(/\/$/, "");

describe("content build directory", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("uses the repository root for the same relative path passed to the content CLI", async () => {
    vi.stubEnv("CONTENT_BUILD_DIR", "content/releases");
    const { contentOutput, projectRoot } = await import("./snapshots");
    expect(projectRoot).toBe(repo);
    expect(contentOutput).toBe(join(repo, "content/releases"));
  });

  it("uses an absolute content build directory as provided", async () => {
    const directory = join(tmpdir(), "obarg-content-releases");
    vi.stubEnv("CONTENT_BUILD_DIR", directory);
    const { contentOutput } = await import("./snapshots");
    expect(contentOutput).toBe(directory);
  });
});
