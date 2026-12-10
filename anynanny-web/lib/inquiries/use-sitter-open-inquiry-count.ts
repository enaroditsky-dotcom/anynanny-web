"use client";

import { useCallback, useEffect, useState } from "react";
import { countOpenIntroductoryInquiriesForSitter } from "@/lib/inquiries/open-count";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

/** Open introductory inquiries for the signed-in sitter. Reloads when the dashboard is shown again. */
export function useSitterOpenInquiryCount(
  sitterId: string | null,
  enabled = true,
  refreshKey = 0
): number {
  const [count, setCount] = useState(0);

  const refresh = useCallback(async () => {
    if (!sitterId || !enabled) {
      setCount(0);
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const { data, error } = await supabase.rpc("list_my_inquiries");
    if (error || !Array.isArray(data)) return;
    setCount(countOpenIntroductoryInquiriesForSitter(data, sitterId));
  }, [sitterId, enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh, refreshKey]);

  useEffect(() => {
    if (!sitterId || !enabled) return;
    const onVisible = () => {
      if (document.visibilityState === "hidden") return;
      void refresh();
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [sitterId, enabled, refresh]);

  return count;
}
