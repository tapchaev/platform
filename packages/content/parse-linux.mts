import type { Branch, CoverageReport, Lesson, Module, SourceSpan, Step, StepContent } from "./contract.ts";

const LESSON = /^📚 Lesson:\s+(.+?)\s+\((\d+) of (\d+)\)$/u;
const PROJECT = /^(?:(?:задание\s*:?\s*)?(?:📋\s*)?)Project:\s+(.+?)\s+\((\d+) of (\d+)\)(?:\s+-+)?$/iu;
const TASK = /^(?:#{1,6}\s+)?(?:\*\*)?Задание(?:\*\*)?:/iu;
const PLAN = /^(?:#{1,6}\s+)?(?:\*\*)?План\s+([ABАВБ])(?=$|[\s():.*—–-])/iu;
const BUTTON = /\(кнопка\/ученик\)/iu;
const HEREDOC = /(?:^|[^<])<<-?\s*(?:'([A-Za-z_]\w*)'|"([A-Za-z_]\w*)"|([A-Za-z_]\w*))/gu;
const EXECUTABLE = /^[A-Za-z_][\w.-]*(?:\s|$)/u;
const SHELL_ARGUMENTS = /(?:\s-{1,2}[a-z]|\s(?:[|><]|&&|\|\|)\s|\\$)/iu;
const INPUT_INTRODUCTION = /(?:команд|терминал|введ|вводи|выполн|запусти|встав|впиши|добав|набер|набери|скопир)[^:]*:\s*$/iu;
const DNS_RECORD = /^(?:@|[\w.*-]+)\s+(?:\d+\s+)?IN\s+(?:A|AAAA|CNAME|MX|NS|PTR|SOA|TXT|SRV|CAA)(?=\s|$)/iu;
const EMPTY_PROJECT_FOOTER = ["➤", "💡 Подсказка", "✅ Ответ"] as const;
const NAVIGATION = new Set(["←", "← Мои курсы", "Сертификат", "Lesson List", "✕", "☰ Уроки", "Previous", "Next", "Reload", "Fullscreen"]);
const CODE_LANGUAGES = new Set(["BASH", "SHELL", "SH", "SQL", "HTML", "INI", "JSON", "YAML", "XML", "PYTHON", "PLAINTEXT"]);
const COMMAND_HEADS = new Set(
  ("adduser apt apt-get awk bash cat cd chgrp chmod chown cp crontab curl cut date dd df diff dig dmesg dpkg du echo exit fdisk find free fsck gcc grep groupadd groups head history hostname htop id ifconfig ionice ip iptables journalctl kill less ln locate losetup ls lsblk lscpu lsof lvcreate lvdisplay lvs mdadm mkdir mkfs more mount mv mysql nano netstat nginx nice nslookup passwd ping ps pvcreate pvdisplay pwd read reboot renice rm rmdir rsync sed service sh smbclient sort source ss ssh su sudo systemctl tail tar tee timedatectl top touch tree ufw umask umount uname uniq useradd userdel usermod vgcreate vgdisplay vgs vi vim wc wget whereis which whoami xargs").split(" "),
);

type Role = "teacher" | "student";
type LineUse = "steps" | "structure" | "markup";
type TicketField = "customer" | "project" | "task" | "requirements";
type TicketFields = Partial<Record<TicketField, string>>;
type Source = { path: string; original: string[]; compared: string[] };
type Header = { index: number; title: string; ordinal: number; total: number };
type CommandRange = { start: number; codeStart: number; codeEnd: number; end: number; context?: string };

const FIELD_NAMES = new Map<string, TicketField>([
  ["заказчик", "customer"], ["клиент", "customer"], ["проект", "project"], ["задача", "task"], ["требования", "requirements"],
]);

function roleOf(line: string): Role | undefined {
  const normalized = line.toLocaleLowerCase("ru");
  if (normalized === "учитель") return "teacher";
  if (normalized === "ученик") return "student";
}

function fieldOf(line: string): [TicketField, string] | undefined {
  const match = /^(?:\*\*)?(Заказчик|Клиент|Проект|Задача|Требования)(?:\*\*)?:(?:\*\*)?\s*(.*)$/iu.exec(line);
  if (!match) return;
  const field = FIELD_NAMES.get(match[1].toLocaleLowerCase("ru"));
  if (field) return [field, match[2]];
}

function sourceSpan(source: Source, start: number, end: number): SourceSpan {
  return { path: source.path, startLine: start + 1, endLine: end };
}

function sourceText(source: Source, start: number, end: number): string {
  return source.original.slice(start, end).join("\n");
}

function displayText(source: Source, start: number, end: number): string {
  return source.original.slice(start, end).map((line) => line.replace(/\r$/u, "")).join("\n");
}

function markLines(uses: (LineUse | undefined)[], source: Source, start: number, end: number, use: LineUse) {
  for (let index = start; index < end; index++) {
    if (!source.compared[index]) continue;
    if (uses[index]) throw new Error("Overlapping source attribution at line " + (index + 1));
    uses[index] = use;
  }
}

function skipEmpty(lines: string[], start: number, end: number): number {
  while (start < end && !lines[start]) start++;
  return start;
}

function trimEmpty(lines: string[], start: number, end: number): number {
  while (end > start && !lines[end - 1]) end--;
  return end;
}

function markupAt(lines: string[], start: number, end: number): Set<number> {
  const markup = new Set<number>();
  const first = skipEmpty(lines, start, end);

  if (lines[first] === "← Мои курсы" && lines[first + 1] === "Сертификат" &&
      lines[first + 2] === "Lesson List" && lines[first + 3] === "✕") {
    let cursor = first + 4;
    while (cursor < end && !roleOf(lines[cursor]) && lines[cursor] !== "☰ Уроки" && !PROJECT.test(lines[cursor])) cursor++;
    // The exported submenu ends at the controls. Without that footer, only the menu header is known.
    const menuEnd = lines[cursor] === "☰ Уроки" ? cursor : first + 4;
    for (let index = first; index < menuEnd; index++) markup.add(index);
  }

  for (let index = start; index < end; index++) {
    if (NAVIGATION.has(lines[index]) || lines[index] === "↗") markup.add(index);
    if (!EMPTY_PROJECT_FOOTER.every((label, offset) => lines[index + offset] === label)) continue;
    const footerEnd = index + EMPTY_PROJECT_FOOTER.length;
    const next = skipEmpty(lines, footerEnd, end);
    const trailingChapter = next < end && /^ГЛАВА\s+\d+$/iu.test(lines[next]) &&
      skipEmpty(lines, next + 1, end) === end;
    if (next === end || trailingChapter) {
      for (let footer = index; footer < footerEnd; footer++) markup.add(footer);
      if (trailingChapter) markup.add(next);
    }
  }
  return markup;
}

function commandStart(line: string): boolean {
  if (/^(?:[$#]\s+\S|[\w.-]+@[\w.-]+[^\s]*[$#]\s+|\.{1,2}\/\S|\/(?:usr|bin|sbin|opt)\/\S|[A-Za-z_]\w*=|#!\/|(?:for|while|if)\s+(?:\[\[?|\(|[A-Za-z_]\w*\s+in\b)|[<(][A-Za-z!/])/u.test(line)) {
    return true;
  }
  const head = /^[a-z][a-z0-9._-]*(?=\s|$)/u.exec(line)?.[0];
  return head !== undefined && COMMAND_HEADS.has(head);
}

function contextualCommandStart(line: string, introduction: string): boolean {
  return commandStart(line) || (EXECUTABLE.test(line) &&
    (INPUT_INTRODUCTION.test(introduction) || SHELL_ARGUMENTS.test(line)));
}

function findDnsStart(lines: string[], start: number, end: number): number | undefined {
  let first = start;
  while (first < end && lines[first].startsWith(";")) first++;
  if (first < end && lines.slice(first, end).every((line) => DNS_RECORD.test(line) || line.startsWith(";"))) {
    return start;
  }
}

function findHeredocStart(lines: string[], start: number, end: number): number | undefined {
  const delimiter = lines[end - 1];
  if (!delimiter || !/^[A-Za-z_]\w*$/u.test(delimiter)) return;
  for (let index = end - 2; index >= start; index--) {
    if (!commandStart(lines[index]) && !EXECUTABLE.test(lines[index])) continue;
    for (const match of lines[index].matchAll(HEREDOC)) {
      if ((match[1] ?? match[2] ?? match[3]) === delimiter) return index;
    }
  }
}

function commandRanges(source: Source, start: number, end: number, markup: Set<number>): Map<number, CommandRange> {
  const lines = source.compared;
  const ranges = new Map<number, CommandRange>();
  let boundary = start;

  for (let index = start; index < end; index++) {
    const line = lines[index];
    if (markup.has(index) || roleOf(line) || line === "👨‍🎓" || PROJECT.test(line) || TASK.test(line) || PLAN.test(line) || fieldOf(line)) {
      boundary = index + 1;
    }
    if (line !== "📋") continue;
    const codeEnd = trimEmpty(lines, boundary, index);
    const heredocStart = findHeredocStart(lines, boundary, codeEnd);
    let languageIndex = codeEnd - 2;
    while (languageIndex >= boundary && !CODE_LANGUAGES.has(lines[languageIndex])) languageIndex--;

    if (heredocStart !== undefined && languageIndex >= heredocStart) {
      ranges.set(heredocStart, { start: heredocStart, codeStart: heredocStart, codeEnd, end: index + 1 });
    } else if (languageIndex >= boundary) {
      const codeStart = skipEmpty(lines, languageIndex + 1, codeEnd);
      if (codeStart < codeEnd) {
        ranges.set(languageIndex, { start: languageIndex, codeStart, codeEnd, end: index + 1, context: lines[languageIndex] });
      }
    } else {
      let paragraph = codeEnd;
      while (paragraph > boundary && lines[paragraph - 1]) paragraph--;
      const previousParagraphEnd = trimEmpty(lines, boundary, paragraph);
      const introduction = lines[previousParagraphEnd - 1] ?? "";
      const dnsStart = findDnsStart(lines, paragraph, codeEnd);
      let codeStart = heredocStart ?? dnsStart ?? paragraph;
      if (heredocStart === undefined && dnsStart === undefined) {
        while (codeStart < codeEnd && !contextualCommandStart(lines[codeStart], introduction)) codeStart++;
      }
      if (codeStart < codeEnd) {
        ranges.set(codeStart, { start: codeStart, codeStart, codeEnd, end: index + 1, ...(dnsStart === undefined ? {} : { context: "DNS" }) });
      }
    }
    boundary = index + 1;
  }
  return ranges;
}

function readTicket(source: Source, start: number, end: number, isBoundary: (index: number) => boolean) {
  const lines = source.compared;
  const fields: TicketFields = {};
  let cursor = start;
  let ticketEnd = start;

  while (cursor < end) {
    const match = fieldOf(lines[cursor]);
    if (!match) break;
    const [field, firstLine] = match;
    if (fields[field] !== undefined) break;

    const next = skipEmpty(lines, cursor + 1, end);
    let valueEnd = cursor + 1;
    const continuation = next < end && !isBoundary(next) && !fieldOf(lines[next]);
    if (continuation && !firstLine) {
      valueEnd = next + 1;
      while (valueEnd < end && lines[valueEnd] && !isBoundary(valueEnd) && !fieldOf(lines[valueEnd])) valueEnd++;
    } else if (continuation && field === "requirements" && /^(?:\d+[.):]|[-*])\s+/u.test(lines[next])) {
      valueEnd = next + 1;
      while (valueEnd < end && lines[valueEnd] && !isBoundary(valueEnd) && !fieldOf(lines[valueEnd])) valueEnd++;
    }
    const value = displayText(source, next, valueEnd);
    fields[field] = [firstLine, value].filter(Boolean).join("\n");
    ticketEnd = valueEnd;
    cursor = skipEmpty(lines, valueEnd, end);
    if (isBoundary(cursor)) break;
  }

  if (!fields.task || Object.keys(fields).length < 2) return;
  const { customer, project, task, requirements } = fields;
  return {
    end: ticketEnd,
    ticket: {
      kind: "ticket" as const,
      ...(customer ? { customer } : {}),
      ...(project ? { project } : {}),
      task,
      ...(requirements ? { requirements } : {}),
      body: displayText(source, start, ticketEnd),
    },
  };
}

function parseSteps(source: Source, uses: (LineUse | undefined)[], lesson: Header, end: number, lessonId: string): Step[] {
  const start = lesson.index + 1;
  const lines = source.compared;
  const markup = markupAt(lines, start, end);
  const commands = commandRanges(source, start, end, markup);
  const quizLesson = /^Тест\s+\d+$/u.test(lesson.title);
  const steps: Step[] = [];
  let role: Role | undefined;
  let studentStart: number | undefined;
  let inProject = false;
  let index = start;

  function append(stepStart: number, stepEnd: number, content: StepContent) {
    markLines(uses, source, stepStart, stepEnd, "steps");
    steps.push({
      id: lessonId + "-step-" + (stepStart + 1),
      sourceSpan: sourceSpan(source, stepStart, stepEnd),
      sourceText: sourceText(source, stepStart, stepEnd),
      ...content,
    });
  }

  function flushStudentPrefix(before: number) {
    if (studentStart === undefined) return;
    markLines(uses, source, studentStart, before, "markup");
    studentStart = undefined;
  }

  function isBoundary(at: number): boolean {
    if (at >= end) return true;
    const line = lines[at];
    return markup.has(at) || commands.has(at) || Boolean(roleOf(line)) || line === "👨‍🎓" || line === "📋" ||
      PROJECT.test(line) || TASK.test(line) || (quizLesson && PLAN.test(line));
  }

  while (index < end) {
    const line = lines[index];
    if (!line) {
      index++;
      continue;
    }

    const nextRole = roleOf(line);
    if (nextRole === "student" || (line === "👨‍🎓" && roleOf(lines[skipEmpty(lines, index + 1, end)] ?? "") === "student")) {
      studentStart ??= index;
      role = "student";
      index++;
      continue;
    }

    if (nextRole === "teacher" || markup.has(index) || line === "👨‍🎓" || line === "📋") {
      flushStudentPrefix(index);
      if (nextRole) role = nextRole;
      markLines(uses, source, index, index + 1, "markup");
      index++;
      continue;
    }

    const project = PROJECT.exec(line);
    if (project) {
      flushStudentPrefix(index);
      if (Number(project[2]) !== lesson.ordinal + 1 || Number(project[3]) !== lesson.total) {
        throw new Error("Project ordinal does not match the lesson at line " + (index + 1));
      }
      inProject = true;
      role = undefined;
      append(index, index + 1, { kind: "task", instructions: project[1] });
      index++;
      continue;
    }

    const command = commands.get(index);
    if (command) {
      flushStudentPrefix(index);
      append(command.start, command.end, {
        kind: "command",
        command: displayText(source, command.codeStart, command.codeEnd),
        ...(command.context ? { context: command.context } : {}),
      });
      index = command.end;
      continue;
    }

    const ticket = readTicket(source, index, end, isBoundary);
    if (ticket) {
      flushStudentPrefix(index);
      append(index, ticket.end, ticket.ticket);
      index = ticket.end;
      continue;
    }

    const plan = quizLesson ? PLAN.exec(line) : null;
    const task = TASK.test(line);
    let explicitlyMarked = BUTTON.test(line);
    let cursor = index + 1;
    while (cursor < end && !isBoundary(cursor)) {
      if (fieldOf(lines[cursor]) && readTicket(source, cursor, end, isBoundary)) break;
      if (BUTTON.test(lines[cursor])) {
        const standalone = !lines[cursor].replace(BUTTON, "").trim();
        if (standalone && !explicitlyMarked && lines[cursor - 1]) {
          explicitlyMarked = true;
          cursor++;
        }
        break;
      }
      cursor++;
    }
    const stepEnd = trimEmpty(lines, index, cursor);
    const text = displayText(source, index, stepEnd);

    if (plan) {
      flushStudentPrefix(index);
      append(index, stepEnd, { kind: "quiz", question: text, plan: /^[AА]$/iu.test(plan[1]) ? "A" : "B" });
    } else if (task) {
      flushStudentPrefix(index);
      append(index, stepEnd, { kind: "task", instructions: text });
    } else if (role === "student" || explicitlyMarked) {
      const label = text.split("\n").filter((line) => !BUTTON.test(line) || line.replace(BUTTON, "").trim())
        .map((line) => BUTTON.test(line) ? line.replace(BUTTON, "").trimEnd() : line).join("\n").trimEnd();
      if (label) {
        append(studentStart ?? index, stepEnd, { kind: "student_choice", label });
        studentStart = undefined;
      } else {
        flushStudentPrefix(index);
        markLines(uses, source, index, stepEnd, "markup");
      }
    } else if (inProject || role === "teacher") {
      append(index, stepEnd, inProject ? { kind: "task", instructions: text } : { kind: "teacher_message", text });
    }
    index = cursor;
  }

  flushStudentPrefix(end);
  for (let index = 0; index + 1 < steps.length; index++) {
    const step = steps[index];
    if (step.kind === "student_choice") step.nextStepId = steps[index + 1].id;
  }
  return steps;
}

function groupLessons(lessons: Lesson[], branchId: string): Module[] {
  const modules: Module[] = [];
  for (const lesson of lessons) {
    const introduction = lesson.sourceOrdinal === 1;
    const firstTest = /^Тест\s+1$/u.test(lesson.title);
    if (introduction || /^Часть\s+1\./u.test(lesson.title) || firstTest || modules.length === 0) {
      modules.push({
        id: branchId === "linux" && introduction ? "linux-introduction"
          : branchId === "linux" && firstTest ? "linux-tests"
          : branchId + "-group-" + lesson.sourceOrdinal,
        title: introduction ? "Введение" : firstTest ? "Итоговые тесты" : lesson.title,
        sourceSpan: { ...lesson.sourceSpan },
        lessons: [],
      });
    }
    const current = modules[modules.length - 1];
    current.lessons.push(lesson);
    current.sourceSpan.endLine = lesson.sourceSpan.endLine;
  }
  return modules;
}

function reportCoverage(source: Source, uses: (LineUse | undefined)[], sourceTitle?: string): CoverageReport {
  const report: CoverageReport = {
    path: source.path, ...(sourceTitle ? { sourceTitle } : {}), sourceLineCount: source.original.length, nonEmpty: 0,
    steps: 0, structure: 0, markup: 0, unrecognizedCount: 0, coverage: 0, unrecognized: [],
  };
  source.compared.forEach((line, index) => {
    if (!line) return;
    report.nonEmpty++;
    const use = uses[index];
    if (use) report[use]++;
    else report.unrecognized.push({ path: source.path, line: index + 1, text: source.original[index] });
  });
  report.unrecognizedCount = report.unrecognized.length;
  if (report.nonEmpty > 0) report.coverage = (report.nonEmpty - report.unrecognizedCount) / report.nonEmpty;
  return report;
}

export function parseCourseContent(raw: string, path: string, branchId: string, expectedTotal?: number): {
  branch: Branch; coverage: CoverageReport; lessonTotal: number;
} {
  const original = raw ? raw.split("\n") : [];
  if (original.at(-1) === "") original.pop();
  const compared = original.map((line) => line.trim());
  const source = { path, original, compared };
  const uses = new Array<LineUse | undefined>(original.length);
  const headers: Header[] = [];
  compared.forEach((line, index) => {
    const match = LESSON.exec(line);
    if (!match) return;
    const [, title, ordinalText, totalText] = match;
    const ordinal = Number(ordinalText);
    const total = Number(totalText);
    const requiredTotal = expectedTotal ?? headers[0]?.total ?? total;
    if (!Number.isSafeInteger(ordinal) || !Number.isSafeInteger(total) || ordinal < 1 || ordinal > total ||
        (branchId === "linux" && ordinal === total) || total !== requiredTotal ||
        ordinal <= (headers.at(-1)?.ordinal ?? 0)) {
      throw new Error("Unexpected lesson ordinal or total at line " + (index + 1));
    }
    headers.push({ index, title, ordinal, total });
  });
  if (headers.length === 0) throw new Error(branchId === "linux" ? "No Linux lesson headers" : "No lesson headers in " + path);
  const sourceTitle = headers[0].index > 0 ? compared[0] : undefined;
  if (sourceTitle) markLines(uses, source, 0, 1, "structure");

  const lessons = headers.map((header, index): Lesson => {
    const end = headers[index + 1]?.index ?? original.length;
    const id = branchId + "-" + header.ordinal;
    markLines(uses, source, header.index, header.index + 1, "structure");
    return {
      id,
      sourceOrdinal: header.ordinal,
      title: header.title,
      sourceSpan: sourceSpan(source, header.index, end),
      steps: parseSteps(source, uses, header, end, id),
    };
  });

  return {
    branch: { id: branchId, modules: groupLessons(lessons, branchId) },
    coverage: reportCoverage(source, uses, sourceTitle),
    lessonTotal: headers[0].total,
  };
}

export function parseLinuxContent(raw: string, path: string, expectedTotal = 98): { branch: Branch; coverage: CoverageReport } {
  const { branch, coverage } = parseCourseContent(raw, path, "linux", expectedTotal);
  return { branch, coverage };
}
