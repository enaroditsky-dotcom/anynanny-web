"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { useOnlineRetryNonce } from "@/lib/auth/use-online-retry-nonce";
import { AnynannySystemConversation } from "@/components/broadcast/anynanny-system-conversation";
import { ParentBookingChatInbox } from "@/components/chat/booking-chat-inbox";
import { InquiryChatThread } from "@/components/inquiries/inquiry-chat-thread";
import { findChatBookingForParentSitter } from "@/lib/chat/booking-messages";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { browserAuthFailureMessage, resolveBrowserAuth } from "@/lib/supabase/browser-auth";

function ParentMessagesInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sitterIdFromQuery = searchParams.get("sitter_id")?.trim() ?? "";
  const inquiryIdFromQuery = searchParams.get("inquiry")?.trim() ?? "";
  const { isLoading, signedIn, effectiveRole } = useAuth();
  const authRetry = useOnlineRetryNonce();
  const [deepLinkError, setDeepLinkError] = useState<string | null>(null);

  const openChatWithSitter = useCallback(
    async (sitterId: string) => {
      const auth = await resolveBrowserAuth();
      if (!auth.ok) {
        if (auth.reason === "unavailable") {
          authRetry.noteUnavailable();
          if (authRetry.exhausted) {
            setDeepLinkError(browserAuthFailureMessage(auth.reason, "יש להתחבר מחדש"));
          }
          return;
        }
        authRetry.noteSettled();
        setDeepLinkError(browserAuthFailureMessage(auth.reason, "יש להתחבר מחדש"));
        return;
      }
      authRetry.noteSettled();

      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        setDeepLinkError("Supabase לא זמין");
        return;
      }

      const { bookingId, error } = await findChatBookingForParentSitter(supabase, auth.userId, sitterId);
      if (error || !bookingId) {
        setDeepLinkError(error ?? "לא ניתן לפתוח שיחה");
        return;
      }

      router.replace(`/parent/chat/${encodeURIComponent(bookingId)}`);
    },
    [authRetry.exhausted, authRetry.noteSettled, authRetry.noteUnavailable, router]
  );

  useEffect(() => {
    if (isLoading || !signedIn || effectiveRole !== "parent") return;
    if (inquiryIdFromQuery) return;
    if (sitterIdFromQuery) {
      void openChatWithSitter(sitterIdFromQuery);
    }
  }, [authRetry.nonce, effectiveRole, inquiryIdFromQuery, isLoading, openChatWithSitter, signedIn, sitterIdFromQuery]);

  if (inquiryIdFromQuery) {
    return <InquiryChatThread inquiryId={inquiryIdFromQuery} role="parent" messagesHref="/parent/messages" />;
  }

  if (sitterIdFromQuery && !deepLinkError) {
    return (
      <section className="rounded-2xl border border-navy-header/10 bg-white p-6 text-center shadow-sm">
        <MessageCircle className="mx-auto h-8 w-8 text-navy-header" strokeWidth={1.75} />
        <p className="mt-3 text-sm text-navy-700">פותחים שיחה…</p>
      </section>
    );
  }

  return (
    <>
      {deepLinkError ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-right text-xs text-rose-900">
          {deepLinkError}
        </p>
      ) : null}
      {!sitterIdFromQuery ? (
        <>
          <AnynannySystemConversation />
          <ParentBookingChatInbox />
        </>
      ) : null}
    </>
  );
}

export default function ParentMessagesPage() {
  return (
    <main className="mx-auto w-full max-w-md space-y-4 bg-[#FDFBF6] py-2" dir="rtl">
      <Suspense
        fallback={
          <p className="text-right text-sm text-slate-600" dir="rtl">
            טוען הודעות…
          </p>
        }
      >
        <ParentMessagesInner />
      </Suspense>
    </main>
  );
}
