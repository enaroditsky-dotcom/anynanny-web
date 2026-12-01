import { decideDemoFeedbackWrite } from "./persist-decision";
import { validateDemoFeedback } from "./validate";
import type { DemoFeedbackRecord, DemoFeedbackResult, DemoFeedbackStore } from "./types";

const MEMORY_LIMIT = 30;

/** Test double. It does not write to a database. */
export function createMemoryFeedbackStore(): DemoFeedbackStore & { records(): readonly DemoFeedbackRecord[] } {
  const records: DemoFeedbackRecord[] = [];
  return {
    records() {
      return records;
    },
    async submit(input: unknown): Promise<DemoFeedbackResult> {
      const parsed = validateDemoFeedback(input);
      if (!parsed.ok) return { ok: false, reason: "invalid" };
      const existing = records.find((record) => record.submissionId === parsed.submission.submissionId) ?? null;
      const decision = decideDemoFeedbackWrite(existing, parsed.submission);
      if (decision === "accepted") return { ok: true };
      if (decision === "conflict") return { ok: false, reason: "conflict" };
      if (records.length >= MEMORY_LIMIT) return { ok: false, reason: "rate_limited" };
      records.push({
        ...parsed.submission,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString()
      });
      return { ok: true };
    }
  };
}

const sharedStore = createMemoryFeedbackStore();

export function getDemoFeedbackStore(): DemoFeedbackStore {
  return sharedStore;
}
