"use client";

import type { Terminal } from "@xterm/xterm";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  checkPracticeScenario,
  createPracticeState,
  practiceScenarios,
  runPracticeCommand,
} from "../../../../lib/practice";
import styles from "./practice.module.css";

type Scenario = (typeof practiceScenarios)[number];
type PracticeState = ReturnType<typeof createPracticeState>;
type CheckResult = ReturnType<typeof checkPracticeScenario>;

const historyLimit = 100;

function terminalText(value: string) {
  return Array.from(value, (character) => {
    const code = character.codePointAt(0) ?? 0;
    return character === "\n" || (code >= 32 && (code < 127 || code > 159))
      ? character
      : "�";
  }).join("");
}

function PracticeSession({ scenario }: { scenario: Scenario }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const terminalRef = useRef<Terminal>(null);
  const stateRef = useRef<PracticeState>(null);
  const [available, setAvailable] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [history, setHistory] = useState<{ id: number; text: string }[]>([]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const initial = createPracticeState(scenario);
    stateRef.current = initial;
    let disposed = false;
    let terminal: Terminal | undefined;
    let observer: ResizeObserver | undefined;

    async function openTerminal(container: HTMLDivElement) {
      try {
        const [{ Terminal }, { FitAddon }] = await Promise.all([
          import("@xterm/xterm"),
          import("@xterm/addon-fit"),
        ]);
        if (disposed) return;

        terminal = new Terminal({
          convertEol: true,
          disableStdin: true,
          scrollback: historyLimit,
          fontFamily: getComputedStyle(container).fontFamily,
          fontSize: 14,
          theme: { background: "#111411", foreground: "#f2ede3" },
        });
        const fit = new FitAddon();
        terminal.loadAddon(fit);
        terminal.open(container);
        terminal.textarea?.setAttribute("tabindex", "-1");
        terminalRef.current = terminal;
        observer = new ResizeObserver(() => fit.fit());
        observer.observe(container);
        fit.fit();
        const welcome = terminalText(`Рабочий каталог: ${initial.cwd}`);
        terminal.writeln(welcome);
        setHistory([{ id: 0, text: welcome }]);
        setAvailable(true);
      } catch {
        observer?.disconnect();
        terminal?.dispose();
        terminal = undefined;
        terminalRef.current = null;
        if (!disposed) setLoadError(true);
      }
    }

    void openTerminal(mount);
    return () => {
      disposed = true;
      observer?.disconnect();
      terminal?.dispose();
      terminalRef.current = null;
      stateRef.current = null;
    };
  }, [scenario]);

  function submitCommand(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = inputRef.current;
    const terminal = terminalRef.current;
    const state = stateRef.current;
    if (!input || !terminal || !state) return;
    const command = input.value.trim();
    if (!command) return;

    const next = runPracticeCommand(state, command);
    stateRef.current = next.state;
    if (next.state !== state) setResult(null);
    const text = terminalText(`${state.cwd} $ ${command}${next.output ? `\n${next.output}` : ""}`);
    terminal.writeln(text);
    setHistory((previous) => [
      ...previous.slice(1 - historyLimit),
      { id: (previous.at(-1)?.id ?? 0) + 1, text },
    ]);
    input.value = "";
    input.focus();
  }

  function check() {
    const state = stateRef.current;
    if (state) setResult(checkPracticeScenario(scenario, state));
  }

  function reset() {
    const initial = createPracticeState(scenario);
    stateRef.current = initial;
    const welcome = terminalText(`Рабочий каталог: ${initial.cwd}`);
    // Queue the reset with the terminal writes so no pending output survives it.
    terminalRef.current?.writeln(`\x1bc${welcome}`);
    setHistory((previous) => [{ id: (previous.at(-1)?.id ?? 0) + 1, text: welcome }]);
    if (inputRef.current) inputRef.current.value = "";
    setResult(null);
  }

  return (
    <section className={styles.session} aria-labelledby="practice-task">
      <div className={styles.task}>
        <h2 id="practice-task">{scenario.title}</h2>
        <p>{scenario.task}</p>
        <details>
          <summary>Подсказка и команды</summary>
          <p>{scenario.hint}</p>
          <ul className={styles.commands} aria-label="Доступные команды">
            {scenario.commands.map((command) => (
              <li key={command}><code>{command}</code></li>
            ))}
          </ul>
        </details>
      </div>

      <div className={styles.terminal}>
        {!available && (
          <p className={styles.loading} role="status">
            {loadError ? "Терминал не загрузился. Обновите страницу для повторной попытки." : "Загрузка терминала…"}
          </p>
        )}
        <div className={styles.terminalOutput} ref={mountRef} aria-hidden="true" />
        <div className={styles.visuallyHidden} role="log" aria-label="Вывод терминала">
          {history.map(({ id, text }) => <div key={id}>{text}</div>)}
        </div>
        <form className={styles.commandForm} onSubmit={submitCommand}>
          <label className={styles.prompt} htmlFor="practice-command">
            <span aria-hidden="true">$</span>
            <span className={styles.visuallyHidden}>Команда</span>
          </label>
          <input
            ref={inputRef}
            id="practice-command"
            className={styles.commandInput}
            placeholder="Введите команду"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            maxLength={512}
            disabled={!available}
          />
          <button type="submit" disabled={!available}>Выполнить</button>
        </form>
      </div>

      <div className={styles.actions}>
        <button className={styles.primary} type="button" onClick={check} disabled={!available}>
          Проверить состояние
        </button>
        <button type="button" onClick={reset} disabled={!available}>Начать заново</button>
      </div>
      <div className={styles.result} role="status" aria-atomic="true">
        {result && (
          <p data-passed={result.passed}>
            <strong>{result.passed ? "Задание выполнено. " : "Задание пока не выполнено. "}</strong>
            {result.message}
          </p>
        )}
      </div>
    </section>
  );
}

export function PracticeLab() {
  const [scenarioId, setScenarioId] = useState(practiceScenarios[0].id);
  const scenario = practiceScenarios.find(({ id }) => id === scenarioId) ?? practiceScenarios[0];

  return (
    <div className={styles.lab}>
      <div className={styles.scenario}>
        <label htmlFor="practice-scenario">Сценарий</label>
        <select
          id="practice-scenario"
          value={scenario.id}
          onChange={(event) => {
            const next = practiceScenarios.find(({ id }) => id === event.target.value);
            if (next) setScenarioId(next.id);
          }}
        >
          {practiceScenarios.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
        </select>
      </div>
      <PracticeSession key={scenario.id} scenario={scenario} />
    </div>
  );
}
