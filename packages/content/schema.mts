import type { Branch, CoverageReport, Manifest } from "./contract.ts";

type JsonSchema =
  | { type: "string"; minLength?: number; pattern?: string; const?: string; enum?: readonly string[] }
  | { type: "integer" | "number"; minimum: number; maximum?: number }
  | { type: "array"; items: JsonSchema; minItems?: number }
  | ObjectSchema
  | { oneOf: ObjectSchema[] };

type ObjectSchema = {
  type: "object";
  properties: Record<string, JsonSchema>;
  required: string[];
  additionalProperties: false;
};

const nonEmptyString = { type: "string", minLength: 1 } as const;
const positiveInt = { type: "integer", minimum: 1 } as const;
const count = { type: "integer", minimum: 0 } as const;

function strictObject(required: Record<string, JsonSchema>, optional: Record<string, JsonSchema> = {}): ObjectSchema {
  return {
    type: "object",
    properties: { ...required, ...optional },
    required: Object.keys(required),
    additionalProperties: false,
  };
}

function list(items: JsonSchema, minItems = 0): JsonSchema {
  return { type: "array", items, minItems };
}

const spanSchema = strictObject({ path: nonEmptyString, startLine: positiveInt, endLine: positiveInt });

function stepSchema(kind: string, required: Record<string, JsonSchema>, optional?: Record<string, JsonSchema>) {
  return strictObject({
    kind: { type: "string", const: kind },
    id: nonEmptyString,
    sourceSpan: spanSchema,
    sourceText: nonEmptyString,
    ...required,
  }, optional);
}

const stepUnion = {
  oneOf: [
    stepSchema("teacher_message", { text: nonEmptyString }),
    stepSchema("student_choice", { label: nonEmptyString }, { nextStepId: nonEmptyString }),
    stepSchema("command", { command: nonEmptyString }, { context: nonEmptyString }),
    stepSchema("ticket", { task: nonEmptyString, body: nonEmptyString }, {
      customer: nonEmptyString, project: nonEmptyString, requirements: nonEmptyString,
    }),
    stepSchema("task", { instructions: nonEmptyString }, { checkerRef: nonEmptyString }),
    stepSchema("quiz", { question: nonEmptyString }, {
      plan: { type: "string", enum: ["A", "B"] },
      choices: list(nonEmptyString, 1),
      answerRef: nonEmptyString,
    }),
  ],
};

const lessonSchema = strictObject({
  id: nonEmptyString, sourceOrdinal: positiveInt, title: nonEmptyString, sourceSpan: spanSchema, steps: list(stepUnion, 1),
});

export const branchSchema = strictObject({
  id: nonEmptyString,
  modules: list(strictObject({
    id: nonEmptyString, title: nonEmptyString, sourceSpan: spanSchema, lessons: list(lessonSchema, 1),
  }), 1),
});

export const coverageSchema = strictObject({
  path: nonEmptyString,
  sourceLineCount: positiveInt,
  nonEmpty: positiveInt,
  steps: count,
  structure: count,
  markup: count,
  unrecognizedCount: count,
  coverage: { type: "number", minimum: 0, maximum: 1 },
  unrecognized: list(strictObject({ path: nonEmptyString, line: positiveInt, text: nonEmptyString })),
}, { sourceTitle: nonEmptyString });

export const manifestSchema = strictObject({
  schemaVersion: positiveInt,
  branches: list(strictObject({
    id: nonEmptyString,
    title: nonEmptyString,
    prerequisites: list(strictObject({ anyOf: list(nonEmptyString, 1) })),
  }, {
    contentRef: nonEmptyString,
    sourceDigest: { type: "string", pattern: "^[0-9a-f]{64}$" },
  }), 1),
});

function jsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype;
}

function fail(path: string, expected: string): never {
  throw new Error("Invalid content at " + path + ": " + expected);
}

// Evaluate the JSON Schema keywords used by the content contract.
function validate(schema: JsonSchema, value: unknown, path: string): void {
  if ("oneOf" in schema) {
    // Each variant has a distinct required kind, so only one variant can validate.
    const kind = jsonObject(value) ? value.kind : undefined;
    const variant = schema.oneOf.find(({ properties }) => {
      const discriminator = properties.kind;
      return "type" in discriminator && discriminator.type === "string" && discriminator.const === kind;
    });
    if (!variant) fail(path + ".kind", "unknown step kind");
    validate(variant, value, path);
    return;
  }

  switch (schema.type) {
    case "object":
      if (!jsonObject(value)) fail(path, "expected object");
      for (const key of schema.required) {
        if (!Object.hasOwn(value, key)) fail(path + "." + key, "missing required property");
      }
      for (const [key, child] of Object.entries(value)) {
        if (!Object.hasOwn(schema.properties, key)) fail(path + "." + key, "unknown property");
        validate(schema.properties[key], child, path + "." + key);
      }
      return;
    case "array":
      if (!Array.isArray(value) || value.length < (schema.minItems ?? 0)) fail(path, "invalid array length or type");
      for (let index = 0; index < value.length; index++) validate(schema.items, value[index], path + "[" + index + "]");
      return;
    case "integer":
    case "number":
      if (typeof value !== "number" || !Number.isFinite(value) ||
        (schema.type === "integer" && !Number.isSafeInteger(value)) || value < schema.minimum ||
        (schema.maximum !== undefined && value > schema.maximum)) fail(path, "invalid numeric value");
      return;
    case "string":
      if (typeof value !== "string" || value.length < (schema.minLength ?? 0) ||
        (schema.const !== undefined && value !== schema.const) ||
        (schema.enum !== undefined && !schema.enum.includes(value)) ||
        (schema.pattern !== undefined && !new RegExp(schema.pattern, "u").test(value))) fail(path, "invalid string value");
  }
}

export function assertBranchSchema(branch: unknown): asserts branch is Branch {
  validate(branchSchema, branch, "branch");
}

export function assertCoverageSchema(coverage: unknown): asserts coverage is CoverageReport {
  validate(coverageSchema, coverage, "coverage");
}

export function assertManifestSchema(manifest: unknown): asserts manifest is Manifest {
  validate(manifestSchema, manifest, "manifest");
}
