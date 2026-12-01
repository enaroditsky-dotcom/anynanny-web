import type { DemoFeedbackSubmission } from "./types";

export function sameDemoFeedbackPayload(left: DemoFeedbackSubmission, right: DemoFeedbackSubmission): boolean {
  return (
    left.demoRole === right.demoRole &&
    left.entrySource === right.entrySource &&
    left.clarityRating === right.clarityRating &&
    left.simplicityRating === right.simplicityRating &&
    left.supportsSitterRating === right.supportsSitterRating &&
    left.supportsParentRating === right.supportsParentRating &&
    left.questionnaireVersion === right.questionnaireVersion &&
    left.submissionId === right.submissionId
  );
}

/** Matches public.submit_demo_feedback: identical retries are accepted and never overwrite. */
export function decideDemoFeedbackWrite(
  existing: DemoFeedbackSubmission | null,
  next: DemoFeedbackSubmission
): "insert" | "accepted" | "conflict" {
  if (!existing) return "insert";
  return sameDemoFeedbackPayload(existing, next) ? "accepted" : "conflict";
}
