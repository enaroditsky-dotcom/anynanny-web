import {
  DEMO_QUESTIONNAIRE_VERSION,
  type DemoFeedbackSubmission
} from "./types";

const ALLOWED_KEYS = [
  "demoRole",
  "entrySource",
  "clarityRating",
  "simplicityRating",
  "supportsSitterRating",
  "supportsParentRating",
  "questionnaireVersion",
  "submissionId"
] as const;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isDemoStarRating(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5;
}

export function validateDemoFeedback(input: unknown): { ok: true; submission: DemoFeedbackSubmission } | { ok: false } {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false };
  const record = input as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length !== ALLOWED_KEYS.length || ALLOWED_KEYS.some((key) => !Object.prototype.hasOwnProperty.call(record, key))) {
    return { ok: false };
  }
  if (record.demoRole !== "parent" && record.demoRole !== "sitter") return { ok: false };
  if (record.entrySource !== "app" && record.entrySource !== "marketing" && record.entrySource !== "direct") return { ok: false };
  if (!isDemoStarRating(record.clarityRating) || !isDemoStarRating(record.simplicityRating)) return { ok: false };
  if (typeof record.supportsSitterRating !== "boolean" || typeof record.supportsParentRating !== "boolean") return { ok: false };
  if (record.questionnaireVersion !== DEMO_QUESTIONNAIRE_VERSION) return { ok: false };
  if (typeof record.submissionId !== "string" || !UUID_PATTERN.test(record.submissionId)) return { ok: false };
  return {
    ok: true,
    submission: {
      demoRole: record.demoRole,
      entrySource: record.entrySource,
      clarityRating: record.clarityRating,
      simplicityRating: record.simplicityRating,
      supportsSitterRating: record.supportsSitterRating,
      supportsParentRating: record.supportsParentRating,
      questionnaireVersion: DEMO_QUESTIONNAIRE_VERSION,
      submissionId: record.submissionId
    }
  };
}
