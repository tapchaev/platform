import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test, { type TestContext } from "node:test";
import { buildLinuxContent } from "./build-linux.mts";
import {
  buildContentCandidate, ensureBundledContent, initializePublishedContent, publishContentVersion, readContentVersion,
  readPublishedContent,
} from "./versioned-content.mts";

const REPO = resolve(import.meta.dirname, "../..");

async function fixture(t: TestContext) {
  const repo = await mkdtemp(join(tmpdir(), "cyber-obarg-versions-"));
  t.after(() => rm(repo, { recursive: true, force: true }));
  for (const dir of ["content/sources/linux", "content/overviews"]) {
    await mkdir(join(repo, dir), { recursive: true });
  }
  for (const file of ["content/sources/linux/linux.txt", "content/overviews/linux.json"]) {
    await copyFile(join(REPO, file), join(repo, file));
  }
  const config = {
    linux: { title: "Linux", prerequisiteGroups: [] },
  };
  const configPath = join(repo, "content/branches.json");
  await writeFile(configPath, JSON.stringify(config));
  return { repo, output: join(repo, "content/build"), config, configPath };
}

test("adds and publishes a course from files alone, keeping each version readable", async (t) => {
  const { repo, output, config, configPath } = await fixture(t);
  const baseline = await buildContentCandidate(repo, output);
  assert.equal(await readPublishedContent(output), null);
  await publishContentVersion(output, baseline.version, output);

  await writeFile(configPath, JSON.stringify({
    ...config,
    networks: { title: "Сети", prerequisiteGroups: [{ anyOf: ["linux"] }], contentReady: false },
  }));
  const sources = join(repo, "content/sources/networks");
  await mkdir(sources);
  await writeFile(join(sources, "a-later.txt"), "📚 Lesson: Часть 1. DNS (2 of 2)\nУЧИТЕЛЬ\nВыберите доменное имя.\n");
  await writeFile(join(sources, "b-first.txt"), "📚 Lesson: Адреса (1 of 2)\nУЧИТЕЛЬ\nРазберём IP-адрес.\nУЧЕНИК\nПродолжить\n");
  const [candidate, sameCandidate] = await Promise.all([
    buildContentCandidate(repo, output),
    buildContentCandidate(repo, output),
  ]);
  assert.deepEqual(candidate, sameCandidate);
  assert.notEqual(candidate.version, baseline.version);
  assert.deepEqual(await readPublishedContent(output), baseline);
  assert.deepEqual(await readContentVersion(output, candidate.version), candidate);

  const networks = candidate.manifest.branches.find(({ id }) => id === "networks");
  assert.equal(networks?.contentRef, "networks.json");
  assert.match(networks?.sourceDigest ?? "", /^[a-f0-9]{64}$/u);
  const data = JSON.parse(await readFile(join(output, "versions", candidate.version, "networks.json"), "utf8"));
  assert.equal(data.modules[0].lessons[0].id, "networks-1");
  assert.equal(data.modules[0].lessons[0].steps[0].kind, "teacher_message");
  assert.equal(data.modules[1].lessons[0].id, "networks-2");

  await publishContentVersion(output, candidate.version);
  assert.deepEqual(await readPublishedContent(output), candidate);
  assert.deepEqual(await readContentVersion(output, baseline.version), baseline);
});

test("rejects invalid sources, prerequisite graphs and altered artifacts before publication", async (t) => {
  const { repo, output, config, configPath } = await fixture(t);
  const baseline = await buildContentCandidate(repo, output);
  await publishContentVersion(output, baseline.version, output);
  const previousPointer = await readFile(join(output, "published.json"));

  const sources = join(repo, "content/sources/networks");
  await mkdir(sources);
  await writeFile(join(sources, "lessons.txt"), "Invalid source\n");
  await assert.rejects(buildContentCandidate(repo, output), /Unknown source branch: networks/u);

  async function configurePrerequisite(prerequisite: string | null) {
    await writeFile(configPath, JSON.stringify({
      ...config,
      networks: { title: "Сети", prerequisiteGroups: prerequisite ? [{ anyOf: [prerequisite] }] : [] },
    }));
  }
  await configurePrerequisite("missing");
  await assert.rejects(buildContentCandidate(repo, output), /Unknown prerequisite missing in networks/u);
  await configurePrerequisite("networks");
  await assert.rejects(buildContentCandidate(repo, output), /Prerequisite cycle/u);
  await configurePrerequisite(null);
  await assert.rejects(buildContentCandidate(repo, output), /No lesson headers/u);
  assert.deepEqual(await readFile(join(output, "published.json")), previousPointer);

  await writeFile(join(sources, "lessons.txt"), "📚 Lesson: Адреса (1 of 1)\nУЧИТЕЛЬ\nРазберём IP-адрес.\n");
  const candidate = await buildContentCandidate(repo, output);
  const artifact = join(output, "versions", candidate.version, "networks.json");
  const original = await readFile(artifact, "utf8");
  await writeFile(artifact, original.replace("Разберём IP-адрес", "Разберём подсеть"));
  await assert.rejects(publishContentVersion(output, candidate.version), /Content version does not match its artifacts/u);
  assert.deepEqual(await readFile(join(output, "published.json")), previousPointer);
  assert.deepEqual(await readPublishedContent(output), baseline);
});

test("keeps the initial published snapshot after the source configuration changes", async (t) => {
  const { repo, output, configPath } = await fixture(t);
  const initial = await initializePublishedContent(repo, output, output);

  await writeFile(configPath, JSON.stringify({ linux: { title: "Черновое название", prerequisiteGroups: [] } }));
  const draft = await buildContentCandidate(repo, output);
  assert.notEqual(draft.version, initial.version);
  assert.deepEqual(await initializePublishedContent(repo, output), initial);
  assert.deepEqual(await readPublishedContent(output), initial);
});

test("prepares and restores the bundled files using the publication when draft inputs are invalid", async (t) => {
  const { repo, output: bundledOutput, configPath } = await fixture(t);
  const output = join(repo, "version-store");
  const initial = await initializePublishedContent(repo, output, bundledOutput);
  await writeFile(configPath, "invalid draft configuration");
  await writeFile(join(repo, "content/sources/linux/linux.txt"), "invalid draft Linux text");

  await ensureBundledContent(output, bundledOutput);
  const names = ["manifest.json", "linux.json", "linux.coverage.json"];
  const readBundle = () => Promise.all(names.map((name) => readFile(join(bundledOutput, name))));
  const baseline = await readBundle();
  assert.deepEqual(JSON.parse(baseline[0].toString("utf8")), initial.manifest);
  assert.deepEqual(baseline[1], await readFile(join(output, "versions", initial.version, "linux.json")));
  assert.equal(JSON.parse(baseline[2].toString("utf8")).nonEmpty, 32_300);
  assert.deepEqual(await readPublishedContent(output), initial);

  await writeFile(join(bundledOutput, "linux.json"), "overwritten legacy artifact");
  assert.deepEqual(await initializePublishedContent(repo, output, bundledOutput), initial);
  await ensureBundledContent(output, bundledOutput);
  assert.deepEqual(await readBundle(), baseline);
  assert.deepEqual(await readPublishedContent(output), initial);
});

test("pins the active publication on first bundle despite valid legacy draft artifacts", async (t) => {
  const { repo, output: bundledOutput, configPath } = await fixture(t);
  const output = join(repo, "version-store");
  const published = await initializePublishedContent(repo, output, bundledOutput);
  const pointer = await readFile(join(output, "published.json"));
  const publishedPath = join(output, "versions", published.version);
  const publishedLinux = await readFile(join(publishedPath, "linux.json"));
  const [publishedCoverage] = JSON.parse(await readFile(join(publishedPath, "linux.coverage.json"), "utf8"));

  const linuxPath = join(repo, "content/sources/linux/linux.txt");
  const source = await readFile(linuxPath, "utf8");
  await writeFile(linuxPath, source.replace("Сегодня мы научимся устанавливать WordPress", "Сегодня мы обсудим установку WordPress") + "\n\n");
  await writeFile(configPath, JSON.stringify({ linux: { title: "Черновое название", prerequisiteGroups: [] } }));
  const draftCoverage = await buildLinuxContent(repo, bundledOutput);
  assert.notDeepEqual(draftCoverage, publishedCoverage);
  assert.notDeepEqual(await readFile(join(bundledOutput, "linux.json")), publishedLinux);

  await ensureBundledContent(output, bundledOutput);
  assert.deepEqual(JSON.parse(await readFile(join(bundledOutput, "manifest.json"), "utf8")), published.manifest);
  assert.deepEqual(await readFile(join(bundledOutput, "linux.json")), publishedLinux);
  assert.deepEqual(JSON.parse(await readFile(join(bundledOutput, "linux.coverage.json"), "utf8")), publishedCoverage);
  assert.deepEqual(await readFile(join(output, "published.json")), pointer);
});

for (const useCustomStore of [false, true]) {
  test(`migrates the full published snapshot from the ${useCustomStore ? "specified previous" : "canonical"} store`, async (t) => {
    const { repo, output: bundledOutput, config, configPath } = await fixture(t);
    const previous = useCustomStore ? join(repo, "old-store") : bundledOutput;
    const destination = join(repo, "new-store");
    await writeFile(configPath, JSON.stringify({ ...config, networks: { title: "Сети", prerequisiteGroups: [] } }));
    const sources = join(repo, "content/sources/networks");
    await mkdir(sources);
    const file = join(sources, "lessons.txt");
    await writeFile(file, "📚 Lesson: Адреса (1 of 1)\nУЧИТЕЛЬ\nРазберём IP-адрес.\n");
    const original = await initializePublishedContent(repo, previous, bundledOutput);
    await ensureBundledContent(previous, bundledOutput);

    await writeFile(file, "📚 Lesson: Адреса (1 of 1)\nУЧИТЕЛЬ\nРазберём подсети.\n");
    const incompatible = await buildContentCandidate(repo, destination);
    const previousOutput = useCustomStore ? previous : undefined;
    await assert.rejects(publishContentVersion(destination, incompatible.version, bundledOutput, previousOutput),
      /Cannot change steps of published lesson: networks-1/u);
    assert.equal(await readPublishedContent(destination), null);

    assert.deepEqual(await initializePublishedContent(repo, destination, bundledOutput, previousOutput), original);
    assert.deepEqual(await readPublishedContent(destination), original);
    for (const name of ["manifest.json", "linux.json", "linux.coverage.json", "networks.json", "networks.coverage.json"]) {
      assert.deepEqual(await readFile(join(destination, "versions", original.version, name)),
        await readFile(join(previous, "versions", original.version, name)));
    }
  });
}

test("protects bundled Linux lessons on init and publish with a separate version store", async (t) => {
  const { repo, output: bundledOutput } = await fixture(t);
  const output = join(repo, "version-store");
  await buildLinuxContent(repo, bundledOutput);
  const source = join(repo, "content/sources/linux/linux.txt");
  const bundled = await readFile(source, "utf8");
  await writeFile(source, bundled.replace("Сегодня мы научимся устанавливать WordPress", "Сегодня мы обсудим установку WordPress"));

  const draft = await buildContentCandidate(repo, output);
  const incompatible = /Cannot change steps of published lesson: linux-1/u;
  await assert.rejects(publishContentVersion(output, draft.version, bundledOutput), incompatible);
  assert.equal(await readPublishedContent(output), null);
  await assert.rejects(initializePublishedContent(repo, output, bundledOutput), incompatible);
  assert.equal(await readPublishedContent(output), null);

  await writeFile(source, bundled);
  const initial = await initializePublishedContent(repo, output, bundledOutput);
  assert.deepEqual(await readPublishedContent(output), initial);
});

test("rejects replacements and removals of published lessons and allows appending a lesson", async (t) => {
  const { repo, output, config, configPath } = await fixture(t);
  await writeFile(configPath, JSON.stringify({ ...config, networks: { title: "Сети", prerequisiteGroups: [] } }));
  const sources = join(repo, "content/sources/networks");
  await mkdir(sources);
  const file = join(sources, "lessons.txt");
  const first = "📚 Lesson: Адреса (1 of 2)\nУЧИТЕЛЬ\nРазберём IP-адрес.\n";
  const second = "📚 Lesson: DNS (2 of 2)\nУЧИТЕЛЬ\nВыберите доменное имя.\n";
  await writeFile(file, first);
  const baseline = await initializePublishedContent(repo, output, output);
  const previousPointer = await readFile(join(output, "published.json"));

  await writeFile(file, first.replace("Разберём IP-адрес", "Разберём подсеть"));
  const replacement = await buildContentCandidate(repo, output);
  await assert.rejects(publishContentVersion(output, replacement.version), /Cannot change steps of published lesson: networks-1/u);
  assert.deepEqual(await readFile(join(output, "published.json")), previousPointer);

  await writeFile(file, second);
  const removal = await buildContentCandidate(repo, output);
  await assert.rejects(publishContentVersion(output, removal.version), /Cannot remove published lesson: networks-1/u);
  assert.deepEqual(await readFile(join(output, "published.json")), previousPointer);

  await writeFile(file, first + second);
  const appended = await buildContentCandidate(repo, output);
  await publishContentVersion(output, appended.version);
  assert.deepEqual(await readPublishedContent(output), appended);
  assert.deepEqual(await readContentVersion(output, baseline.version), baseline);
});

test("competing publications compare against the version that actually won", async (t) => {
  const { repo, output, config, configPath } = await fixture(t);
  await initializePublishedContent(repo, output, output);
  await writeFile(configPath, JSON.stringify({ ...config, networks: { title: "Сети", prerequisiteGroups: [] } }));
  const sources = join(repo, "content/sources/networks");
  await mkdir(sources);
  const file = join(sources, "lessons.txt");
  await writeFile(file, "📚 Lesson: Адреса (1 of 1)\nУЧИТЕЛЬ\nРазберём IP-адрес.\n");
  const addresses = await buildContentCandidate(repo, output);
  await writeFile(file, "📚 Lesson: Адреса (1 of 1)\nУЧИТЕЛЬ\nРазберём подсети.\n");
  const subnets = await buildContentCandidate(repo, output);

  const results = await Promise.allSettled([
    publishContentVersion(output, addresses.version),
    publishContentVersion(output, subnets.version),
  ]);
  const winners = results.filter((result) => result.status === "fulfilled");
  const rejected = results.filter((result) => result.status === "rejected");
  assert.equal(winners.length, 1);
  assert.equal(rejected.length, 1);
  assert.match(rejected[0].reason.message, /Cannot change steps of published lesson: networks-1/u);
  assert.deepEqual(await readPublishedContent(output), winners[0].value);
});
