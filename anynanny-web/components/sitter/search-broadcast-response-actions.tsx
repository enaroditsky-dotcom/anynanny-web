"use client";

import { useState } from "react";
import {
  SEARCH_BROADCAST_DECLINE_LABEL,
  SEARCH_BROADCAST_INTERESTED_LABEL
} from "@/lib/broadcast/search-broadcast";

export function SearchBroadcastResponseActions({
  broadcastId,
  onDone,
  preview = false
}: {
  broadcastId: string;
  onDone: () => void;
  /** Local visual preview. Does not call the response API. */
  preview?: boolean;
}) {
  const [pending, setPending] = useState<"interested" | "declined" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function respond(decision: "interested" | "declined") {
    if (pending) return;
    if (preview) {
      onDone();
      return;
    }
    setPending(decision);
    setError(null);
    try {
      const response = await fetch("/api/sitter/search-broadcast/respond", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ broadcastId, decision })
      });
      if (!response.ok) {
        setError("לא ניתן לשלוח את התשובה.");
        setPending(null);
        return;
      }
      onDone();
    } catch {
      setError("לא ניתן לשלוח את התשובה.");
      setPending(null);
    }
  }

  return (
    <div className="mt-2 flex flex-col items-stretch gap-1.5" data-search-broadcast-response>
      {error ? <p className="text-[12px] text-rose-800">{error}</p> : null}
      <button
        type="button"
        className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#001F3F] px-3 text-center text-[12px] font-bold leading-tight text-white"
        disabled={pending != null}
        onClick={() => void respond("interested")}
      >
        {pending === "interested" ? "שולחים…" : SEARCH_BROADCAST_INTERESTED_LABEL}
      </button>
      <button
        type="button"
        className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#001F3F]/15 bg-white/70 px-3 text-center text-[12px] font-medium leading-tight text-[#001F3F]/80"
        disabled={pending != null}
        onClick={() => void respond("declined")}
      >
        {pending === "declined" ? "שולחים…" : SEARCH_BROADCAST_DECLINE_LABEL}
      </button>
    </div>
  );
}
