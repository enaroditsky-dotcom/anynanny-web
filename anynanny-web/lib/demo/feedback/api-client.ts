import type { DemoFeedbackFailure, DemoFeedbackResult, DemoFeedbackStore } from "./types";

/** The only browser request the interactive demo may make for business data. */
export function createApiDemoFeedbackStore(): DemoFeedbackStore {
  return {
    async submit(input: unknown): Promise<DemoFeedbackResult> {
      let response: Response;
      try {
        response = await fetch("/api/demo/feedback", {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify(input),
          credentials: "same-origin",
          cache: "no-store"
        });
      } catch {
        return { ok: false, reason: "unavailable" };
      }
      if (!response.ok) return { ok: false, reason: failureForStatus(response.status) };
      let payload: unknown = null;
      try {
        payload = (await response.json()) as unknown;
      } catch {
        return { ok: false, reason: "unavailable" };
      }
      if (!payload || typeof payload !== "object" || (payload as { ok?: unknown }).ok !== true) {
        return { ok: false, reason: "unavailable" };
      }
      return { ok: true };
    }
  };
}

function failureForStatus(status: number): DemoFeedbackFailure {
  if (status === 409) return "conflict";
  if (status === 429) return "rate_limited";
  if (status === 400 || status === 413 || status === 415) return "invalid";
  return "unavailable";
}
