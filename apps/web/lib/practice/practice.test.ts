import { describe, expect, it } from "vitest";
import { checkPracticeScenario, createPracticeState, practiceScenarios, runPracticeCommand } from ".";
import type { PracticeState } from ".";

const solutions = {
  directories: {
    incorrect: ["mkdir project_alpha", "cd project_alpha", "mkdir src backup", "touch assets src/main.py"],
    correct: ["mkdir -p project_alpha/src project_alpha/backup project_alpha/assets", "touch project_alpha/src/main.py"],
  },
  backup: {
    incorrect: ["cd project_alpha", "touch backup/config.json"],
    correct: ["cp ~/project_alpha/assets/config.json ~/project_alpha/backup/"],
  },
  rename: {
    incorrect: ["cd project_alpha", "mkdir media", "cp assets/config.json media/"],
    correct: ["cd project_alpha", "mv assets media"],
  },
  permissions: {
    incorrect: ["chmod 755 /var/www/html /var/www/html/index.html"],
    correct: ["chmod 644 /var/www/html/index.html", "chmod 755 /var/www/html"],
  },
  service: {
    incorrect: ["systemctl start nginx"],
    correct: ["systemctl enable nginx.service", "systemctl start nginx"],
  },
};

function runCommands(state: PracticeState, commands: string[]): PracticeState {
  for (const command of commands) {
    const result = runPracticeCommand(state, command);
    expect(result.ok, command + ": " + result.output).toBe(true);
    state = result.state;
  }
  return state;
}

describe("practice scenario checkers", () => {
  it.each(Object.entries(solutions))("%s rejects incomplete work and accepts the solution", (id, commands) => {
    const scenario = practiceScenarios.find((item) => item.id === id)!;
    const initial = createPracticeState(scenario);
    expect(checkPracticeScenario(scenario, initial).passed).toBe(false);
    expect(checkPracticeScenario(scenario, runCommands(initial, commands.incorrect)).passed).toBe(false);
    expect(checkPracticeScenario(scenario, runCommands(initial, commands.correct)).passed).toBe(true);
    expect(checkPracticeScenario(scenario, initial).passed).toBe(false);
  });

  it("checks service state even after a previously correct solution", () => {
    const scenario = practiceScenarios.find((item) => item.id === "service")!;
    const solved = runCommands(createPracticeState(scenario), solutions.service.correct);
    expect(runPracticeCommand(solved, "systemctl status nginx").output).toContain("active (running)");
    const stopped = runCommands(solved, ["systemctl stop nginx"]);
    expect(checkPracticeScenario(scenario, stopped).passed).toBe(false);
  });

  it("rejects a move presented as a backup", () => {
    const scenario = practiceScenarios.find((item) => item.id === "backup")!;
    const state = runCommands(createPracticeState(scenario), [
      "mv project_alpha/assets/config.json project_alpha/backup/",
    ]);
    expect(checkPracticeScenario(scenario, state).passed).toBe(false);
  });

  it("rejects a backup after the original file permissions are changed", () => {
    const scenario = practiceScenarios.find((item) => item.id === "backup")!;
    const solved = runCommands(createPracticeState(scenario), solutions.backup.correct);
    const changed = runCommands(solved, ["chmod 000 project_alpha/assets/config.json"]);
    expect(checkPracticeScenario(scenario, changed).passed).toBe(false);
  });

  it("rejects a replacement index file with the requested permissions", () => {
    const scenario = practiceScenarios.find((item) => item.id === "permissions")!;
    const state = runCommands(createPracticeState(scenario), [
      "cd /var/www/html",
      "mv index.html old",
      "touch index.html",
      "chmod 755 .",
    ]);
    expect(checkPracticeScenario(scenario, state).passed).toBe(false);
  });
});

describe("practice command simulator", () => {
  it.each([
    "whoami",
    "mkdir test; ls",
    "mkdir test && pwd",
    "mkdir test\npwd",
    "mkdir test\n",
    "pwd | cat",
    "mkdir $(pwd)",
    "cat /etc/passwd",
    "cd missing/..",
    "touch valid missing/invalid",
    "mkdir valid missing/invalid",
    "chmod 777 . nonexistent",
  ])("rejects invalid input without modifying state (%j)", (command) => {
    const state = createPracticeState(practiceScenarios[0]);
    expect(runPracticeCommand(state, command)).toMatchObject({ ok: false, state });
    expect(runPracticeCommand(state, "ls").output).toBe("");
  });

  it("keeps relative paths usable after renaming an ancestor of the current directory", () => {
    const scenario = practiceScenarios.find((item) => item.id === "rename")!;
    const state = runCommands(createPracticeState(scenario), [
      "cd project_alpha/assets",
      "mv ../assets ../media",
    ]);
    expect(runPracticeCommand(state, "pwd").output).toBe("/home/student/project_alpha/media");
    expect(runPracticeCommand(state, "cat ./config.json").output).toContain("QuickSite");
    expect(checkPracticeScenario(scenario, state).passed).toBe(true);
  });

  it("shows directory and file permissions after chmod", () => {
    const scenario = practiceScenarios.find((item) => item.id === "permissions")!;
    const state = runCommands(createPracticeState(scenario), solutions.permissions.correct);
    expect(runPracticeCommand(state, "ls -ld /var/www/html").output).toBe("drwxr-xr-x /var/www/html");
    expect(runPracticeCommand(state, "ls -l /var/www/html").output).toBe("-rw-r--r-- index.html");
  });
});
