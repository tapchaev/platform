import type { Step } from "../../../../packages/content/contract";
import type { PlayerStep } from "../../app/branches/linux/lessons/[lessonId]/lesson-player";

export function toPlayerStep(step: Step): PlayerStep {
  switch (step.kind) {
    case "teacher_message":
      return { kind: step.kind, text: step.text };
    case "student_choice":
      return { kind: step.kind, label: step.label };
    case "command":
      return { kind: step.kind, text: step.command, context: step.context };
    case "ticket":
      return {
        kind: step.kind,
        text: step.task,
        customer: step.customer,
        project: step.project,
        requirements: step.requirements,
      };
    case "task":
      return { kind: step.kind, text: step.instructions };
    case "quiz":
      return { kind: step.kind, text: step.question, plan: step.plan, choices: step.choices };
  }
}
