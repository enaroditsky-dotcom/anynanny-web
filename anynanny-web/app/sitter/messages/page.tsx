"use client";



import { useRouter, useSearchParams } from "next/navigation";

import { Suspense, useCallback, useEffect, useState } from "react";

import { MessageCircle } from "lucide-react";

import { useAuth } from "@/components/auth-provider";
import { useOnlineRetryNonce } from "@/lib/auth/use-online-retry-nonce";
import { browserAuthFailureMessage, resolveBrowserAuth } from "@/lib/supabase/browser-auth";

import { AnynannySystemConversation } from "@/components/broadcast/anynanny-system-conversation";
import { SitterBookingChatInbox } from "@/components/chat/booking-chat-inbox";
import { InquiryChatThread } from "@/components/inquiries/inquiry-chat-thread";

import { findChatBookingForParentSitter } from "@/lib/chat/booking-messages";

import { getSupabaseBrowserClient } from "@/lib/supabase/client";



function SitterMessagesInner() {

  const router = useRouter();

  const searchParams = useSearchParams();

  const parentIdFromQuery = searchParams.get("parentId")?.trim() ?? "";
  const inquiryIdFromQuery = searchParams.get("inquiry")?.trim() ?? "";

  const { isLoading, signedIn, effectiveRole } = useAuth();
  const authRetry = useOnlineRetryNonce();

  const [deepLinkError, setDeepLinkError] = useState<string | null>(null);



  const openChatWithParent = useCallback(

    async (parentId: string) => {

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



      const { bookingId, error } = await findChatBookingForParentSitter(supabase, parentId, auth.userId);

      if (error || !bookingId) {

        setDeepLinkError(error ?? "לא ניתן לפתוח שיחה");

        return;

      }



      router.replace(`/sitter/chat/${encodeURIComponent(bookingId)}`);

    },

    [authRetry.exhausted, authRetry.noteSettled, authRetry.noteUnavailable, router]

  );



  useEffect(() => {

    if (isLoading || !signedIn || effectiveRole !== "sitter") return;

    if (inquiryIdFromQuery) return;
    if (parentIdFromQuery) {

      void openChatWithParent(parentIdFromQuery);

    }

  }, [authRetry.nonce, effectiveRole, inquiryIdFromQuery, isLoading, openChatWithParent, parentIdFromQuery, signedIn]);



  if (inquiryIdFromQuery) {
    return <InquiryChatThread inquiryId={inquiryIdFromQuery} role="sitter" messagesHref="/sitter/messages" />;
  }

  if (parentIdFromQuery && !deepLinkError) {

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

      {!parentIdFromQuery ? (
        <>
          <AnynannySystemConversation />
          <SitterBookingChatInbox />
        </>
      ) : null}

    </>

  );

}



export default function SitterMessagesPage() {

  return (

    <main className="mx-auto w-full max-w-md space-y-4 bg-[#FDFBF6] py-2" dir="rtl">

      <Suspense

        fallback={

          <p className="text-right text-sm text-slate-600" dir="rtl">

            טוען הודעות…

          </p>

        }

      >

        <SitterMessagesInner />

      </Suspense>

    </main>

  );

}

