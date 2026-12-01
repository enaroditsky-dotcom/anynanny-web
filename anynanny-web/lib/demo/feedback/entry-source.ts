import { demoEntrySource } from "@/lib/demo/shell/completion-cta";
import type { DemoFeedbackEntrySource } from "./types";

/** Missing `from` is a direct visit. A validated app path is `app`. Everything else is marketing. */
export function demoFeedbackEntrySource(from: string | null | undefined): DemoFeedbackEntrySource {
  if (typeof from !== "string" || from.trim() === "") return "direct";
  return demoEntrySource(from) === "application" ? "app" : "marketing";
}
