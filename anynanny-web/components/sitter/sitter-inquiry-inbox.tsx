"use client";

import { useCallback, useEffect, useState } from "react";
import { inquiryReasonMessage, type InquiryStatus } from "@/lib/inquiries/messages";

type InboxRow = {
  id: string;
  status: InquiryStatus;
  body: string;
  createdAt: string;
  expiresAt: string;
  counterpartName: string | null;
};

const STATUS_LABEL: Record<InquiryStatus, string> = {
  open: "ממתינה",
  acknowledged: "אושר יצירת קשר",
  declined: "נדחתה",
  expired: "פגה"
};

export function SitterInquiryInbox() {
  const [rows, setRows] = useState<InboxRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/sitter/inquiries", { credentials: "same-origin" });
      const data = (await response.json().catch(() => null)) as { inquiries?: InboxRow[]; error?: string } | null;
      if (!response.ok) {
        setError("לא ניתן לטעון את הפניות.");
        setRows([]);
        return;
      }
      setError(null);
      setRows(Array.isArray(data?.inquiries) ? data.inquiries : []);
    } catch {
      setError("לא ניתן לטעון את הפניות.");
      setRows([]);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function decide(id: string, decision: "acknowledge" | "decline") {
    setBusyId(id);
    setError(null);
    try {
      const response = await fetch("/api/sitter/inquiries", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inquiryId: id, decision })
      });
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        setError(data?.error || inquiryReasonMessage(null));
        return;
      }
      await load();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="space-y-3 text-right" dir="rtl" aria-label="פניות היכרות">
      <h1 className="text-lg font-bold text-[#001F3F]">פניות היכרות</h1>
      {error ? <p className="text-sm font-bold text-rose-700">{error}</p> : null}
      {!loaded ? (
        <p className="text-sm text-slate-600">טוען פניות…</p>
      ) : !error && rows.length === 0 ? (
        <p className="text-sm text-slate-600">אין פניות כרגע.</p>
      ) : null}
      <ul className="space-y-3">
        {rows.map((row) => (
          <li key={row.id} className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[#001F3F]">{row.counterpartName || "הורה"}</span>
              <span className="text-xs font-semibold text-slate-500">{STATUS_LABEL[row.status] || row.status}</span>
            </div>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{row.body}</p>
            {row.status === "open" ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busyId === row.id}
                  onClick={() => void decide(row.id, "acknowledge")}
                  className="min-h-11 rounded-xl bg-[#001F3F] px-2 text-sm font-bold text-white disabled:opacity-70"
                >
                  מאשרת יצירת קשר
                </button>
                <button
                  type="button"
                  disabled={busyId === row.id}
                  onClick={() => void decide(row.id, "decline")}
                  className="min-h-11 rounded-xl border border-slate-300 bg-white px-2 text-sm font-bold text-[#001F3F] disabled:opacity-70"
                >
                  דוחה את הפנייה
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
