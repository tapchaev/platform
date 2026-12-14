export interface SourceSpan {
  path: string;
  startLine: number;
  endLine: number;
}

interface CommonStep {
  id: string;
  sourceSpan: SourceSpan;
  sourceText: string;
}

export type StepContent =
  | { kind: "teacher_message"; text: string }
  | { kind: "student_choice"; label: string; nextStepId?: string }
  | { kind: "command"; command: string; context?: string }
  | { kind: "ticket"; customer?: string; project?: string; task: string; requirements?: string; body: string }
  | { kind: "task"; instructions: string; checkerRef?: string }
  | { kind: "quiz"; question: string; plan?: "A" | "B"; choices?: string[]; answerRef?: string };

export type Step = CommonStep & StepContent;

export interface Lesson {
  id: string;
  sourceOrdinal: number;
  title: string;
  sourceSpan: SourceSpan;
  steps: Step[];
}

export interface Module {
  id: string;
  title: string;
  sourceSpan: SourceSpan;
  lessons: Lesson[];
}

export interface Branch {
  id: string;
  modules: Module[];
}

export interface BranchSummary {
  id: string;
  title: string;
  prerequisites: { anyOf: string[] }[];
  contentRef?: string;
  sourceDigest?: string;
}

export interface Manifest {
  schemaVersion: number;
  branches: BranchSummary[];
}

export interface CoverageReport {
  path: string;
  sourceTitle?: string;
  sourceLineCount: number;
  nonEmpty: number;
  steps: number;
  structure: number;
  markup: number;
  unrecognizedCount: number;
  coverage: number;
  unrecognized: { path: string; line: number; text: string }[];
}
