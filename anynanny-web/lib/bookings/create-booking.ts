import type { SupabaseClient } from "@supabase/supabase-js";

import {
  BOOKING_SOURCE_DIRECT,
  isBookingSource,
  type BookingRow,
  type BookingSource
} from "@/lib/bookings/constants";

import { sitterWindowIsAvailable } from "@/lib/bookings/sitter-window-availability";
import {
  resolveShiftTimeWindow,
  sitterHasOverlappingActiveShift
} from "@/lib/bookings/sitter-shift-overlap";
import { PARENT_PAYMENT_DISPUTE_BLOCKS_NEW_BOOKING_MESSAGE } from "@/lib/billing/manual-payment-lifecycle";
import { assertMarketplacePairAllowed } from "@/lib/safety/enforcement";
import { isSupabaseRpcUnavailableError } from "@/lib/supabase/postgrest-schema";
import {
  PARENT_MAY_REQUEST_SITTER_RPC,
  SITTER_ACCEPTS_VERIFIED_PARENTS_ONLY_MESSAGE
} from "@/lib/trust/request-recipient-filters";

export { validateShiftWindow } from "@/lib/shift-requests/create-shift-request";

export const SITTER_UNAVAILABLE_FOR_WINDOW_MESSAGE =
  "הבייביסיטר כבר אינה פנויה בשעות שבחרת. חזור לחיפוש כדי למצוא בייביסיטר אחרת.";

export async function createBooking(
  supabase: SupabaseClient,
  parentId: string,
  input: {
    sitterId: string;

    /** Calendar start day of the shift (`bookings.booking_date`). */
    bookingDate: string;

    /** Calendar end day. `end_time` itself stores the complete timestamptz. */
    endBookingDate: string;

    startIso: string;
    endIso: string;

    /** Snapshot of the sitter's hourly rate at booking time. */
    hourlyRateNis: number;

    /**
     * Origin of the pending request.
     * Defaults to `direct` only for backward-compatible callers.
     */
    bookingSource?: BookingSource;
  }
): Promise<{
  booking: BookingRow | null;
  error: string | null;
}> {
  const parentIdTrimmed = parentId.trim();
  const sitterIdTrimmed = input.sitterId.trim();

  if (!parentIdTrimmed) {
    return {
      booking: null,
      error: "חסר מזהה הורה ליצירת ההזמנה."
    };
  }

  if (!sitterIdTrimmed) {
    return {
      booking: null,
      error: "חסר מזהה בייביסיטר ליצירת ההזמנה."
    };
  }

  const hourlyRateNis = Number(input.hourlyRateNis);
  const bookingSource: BookingSource = isBookingSource(input.bookingSource)
    ? input.bookingSource
    : BOOKING_SOURCE_DIRECT;

  /*
   * אסור ליצור הזמנה עם מחיר fallback שרירותי.
   * המחיר שנשמר כאן הוא Snapshot של המחיר שההורה
   * ראה בזמן ביצוע ההזמנה.
   */
  if (
    !Number.isFinite(hourlyRateNis) ||
    hourlyRateNis <= 0
  ) {
    return {
      booking: null,
      error:
        "לא ניתן ליצור הזמנה ללא תעריף תקין של הבייביסיטר."
    };
  }

  const pairCheck = await assertMarketplacePairAllowed(
    supabase,
    parentIdTrimmed,
    sitterIdTrimmed
  );
  if (!pairCheck.ok) {
    return { booking: null, error: pairCheck.error };
  }

  const { data: hasDispute, error: disputeErr } = await supabase.rpc(
    "parent_has_unresolved_payment_dispute",
    { p_parent_id: parentIdTrimmed }
  );
  if (!disputeErr && hasDispute === true) {
    return {
      booking: null,
      error: PARENT_PAYMENT_DISPUTE_BLOCKS_NEW_BOOKING_MESSAGE
    };
  }

  const proposed = resolveShiftTimeWindow({
    booking_date: input.bookingDate,
    start_time: input.startIso,
    end_time: input.endIso
  });

  const acceptance = await supabase.rpc(PARENT_MAY_REQUEST_SITTER_RPC, {
    p_sitter_id: sitterIdTrimmed
  });
  if (!acceptance.error && acceptance.data === false) {
    return {
      booking: null,
      error: SITTER_ACCEPTS_VERIFIED_PARENTS_ONLY_MESSAGE
    };
  }
  if (acceptance.error && !isSupabaseRpcUnavailableError(acceptance.error)) {
    console.warn("[createBooking] verified-parent preference:", acceptance.error.message);
  }

  if (proposed) {
    const rpcAvailability = await sitterWindowIsAvailable(
      supabase,
      sitterIdTrimmed,
      input.startIso,
      input.endIso
    );

    if (rpcAvailability.usedRpc) {
      if (rpcAvailability.available === false) {
        return {
          booking: null,
          error: SITTER_UNAVAILABLE_FOR_WINDOW_MESSAGE
        };
      }
    } else {
      const overlapping = await sitterHasOverlappingActiveShift(
        supabase,
        sitterIdTrimmed,
        proposed
      );
      if (overlapping) {
        return {
          booking: null,
          error: SITTER_UNAVAILABLE_FOR_WINDOW_MESSAGE
        };
      }
    }
  }

  const { data, error } = await supabase.rpc("submit_booking_request", {
    p_sitter_id: sitterIdTrimmed,
    p_booking_date: input.bookingDate,
    p_start_time: input.startIso,
    p_end_time: input.endIso,
    p_hourly_rate_nis: hourlyRateNis,
    p_booking_source: bookingSource
  });

  if (error) {
    const message = error.message ?? "";
    const lower = message.toLowerCase();

    if (message.includes(SITTER_ACCEPTS_VERIFIED_PARENTS_ONLY_MESSAGE)) {
      return {
        booking: null,
        error: SITTER_ACCEPTS_VERIFIED_PARENTS_ONLY_MESSAGE
      };
    }

    if (message.includes("קיים תשלום שטרם אושר")) {
      return {
        booking: null,
        error: PARENT_PAYMENT_DISPUTE_BLOCKS_NEW_BOOKING_MESSAGE
      };
    }

    if (
      lower.includes("row-level security") ||
      lower.includes("policy")
    ) {
      return {
        booking: null,
        error:
          "אין הרשאה לשלוח בקשה. ודאו שהתחברתם כהורה."
      };
    }

    if (
      lower.includes("bookings") &&
      lower.includes("schema cache")
    ) {
      return {
        booking: null,
        error:
          "טבלת bookings עדיין לא זמינה — הריצו את המיגרציה ב-Supabase."
      };
    }

    if (
      lower.includes("booking_source") &&
      (
        lower.includes("column") ||
        lower.includes("schema cache")
      )
    ) {
      return {
        booking: null,
        error:
          "השדה booking_source עדיין לא קיים או לא נטען בטבלת bookings."
      };
    }

    if (
      lower.includes("hourly_rate_nis") &&
      (
        lower.includes("column") ||
        lower.includes("schema cache")
      )
    ) {
      return {
        booking: null,
        error:
          "השדה hourly_rate_nis עדיין לא קיים או לא נטען בטבלת bookings."
      };
    }

    return {
      booking: null,
      error: message || "יצירת ההזמנה נכשלה."
    };
  }

  const row = (data ?? {}) as {
    ok?: boolean;
    reason?: string | null;
    status?: string | null;
  } & Partial<BookingRow>;
  if (!row.ok || !row.id || row.status !== "pending") {
    if (row.reason === "daily_limit") {
      return { booking: null, error: "אפשר לשלוח עד 8 פניות היכרות או בקשות משמרת ביום." };
    }
    if (row.reason === "unavailable") {
      return { booking: null, error: SITTER_UNAVAILABLE_FOR_WINDOW_MESSAGE };
    }
    if (row.reason === "unverified_parent") {
      return { booking: null, error: SITTER_ACCEPTS_VERIFIED_PARENTS_ONLY_MESSAGE };
    }
    if (row.reason === "payment_dispute") {
      return { booking: null, error: PARENT_PAYMENT_DISPUTE_BLOCKS_NEW_BOOKING_MESSAGE };
    }
    if (row.reason === "blocked" || row.reason === "suspended") {
      return { booking: null, error: "לא ניתן לשלוח בקשה." };
    }
    return { booking: null, error: "יצירת ההזמנה נכשלה." };
  }

  return {
    booking: row as BookingRow,
    error: null
  };
}