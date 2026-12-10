export const DEMO_QUESTIONNAIRE_VERSION = 1 as const;

export const DEMO_FEEDBACK_SAVE_ERROR = "לא הצלחנו לשמור את המשוב.\nאפשר לנסות שוב או לדלג.";

export type DemoFeedbackRole = "parent" | "sitter";
export type DemoFeedbackEntrySource = "app" | "marketing" | "direct";

/** Client payload. Identity fields are intentionally absent. */
export type DemoFeedbackSubmission = {
  demoRole: DemoFeedbackRole;
  entrySource: DemoFeedbackEntrySource;
  clarityRating: number;
  simplicityRating: number;
  supportsSitterRating: boolean;
  supportsParentRating: boolean;
  questionnaireVersion: typeof DEMO_QUESTIONNAIRE_VERSION;
  submissionId: string;
};

export type DemoFeedbackRecord = DemoFeedbackSubmission & {
  id: string;
  createdAt: string;
};

export type DemoFeedbackFailure = "invalid" | "conflict" | "rate_limited" | "unavailable";

export type DemoFeedbackResult =
  | { ok: true }
  | { ok: false; reason: DemoFeedbackFailure };

export type DemoFeedbackStore = {
  submit(input: unknown): Promise<DemoFeedbackResult>;
};
