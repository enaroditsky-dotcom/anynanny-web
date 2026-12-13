"use client";

import { useState } from "react";
import {
  SEARCH_BROADCAST_DECLINE_LABEL,
  SEARCH_BROADCAST_INTERESTED_LABEL
} from "@/lib/broadcast/search-broadcast";

export function SearchBroadcastResponseActions({
  broadcastId,
  onDone
}: {
  broadcastId: string;
  onDone: () => void;
}) {
  const [pending, setPending] = useState<"interested" | "declined" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function respond(decision: "interested" | "declined") {
    if (pending) return;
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
    <div className="mt-2.5 flex flex-wrap items-center justify-end gap-2" data-search-broadcast-response>
      {error ? <p className="w-full text-[12px] text-rose-800">{error}</p> : null}
      <button
        type="button"
        className="inline-flex min-h-11 items-center rounded-xl border border-current/20 bg-white/80 px-2.5 text-[12px] font-semibold"
        disabled={pending != null}
        onClick={() => void respond("declined")}
      >
        {pending === "declined" ? "שולחים…" : SEARCH_BROADCAST_DECLINE_LABEL}
      </button>
      <button
        type="button"
        className="inline-flex min-h-11 items-center rounded-xl bg-[#001F3F] px-3 text-[12px] font-bold text-white"
        disabled={pending != null}
        onClick={() => void respond("interested")}
      >
        {pending === "interested" ? "שולחים…" : SEARCH_BROADCAST_INTERESTED_LABEL}
      </button>
    </div>
  );
}
