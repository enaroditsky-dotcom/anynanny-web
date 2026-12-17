"use client";

import { useEffect, useRef, useState } from "react";
import { AnyNannyScreenBrand } from "@/components/brand/anynanny-screen-brand";
import {
  RESEND_COOLDOWN_SECONDS,
  SIGNUP_EMAIL_PENDING_BODY,
  SIGNUP_EMAIL_PENDING_INSTRUCTION,
  SIGNUP_EMAIL_PENDING_RESEND,
  SIGNUP_EMAIL_PENDING_SENDER,
  SIGNUP_EMAIL_PENDING_SPAM,
  SIGNUP_EMAIL_PENDING_TITLE,
  SIGNUP_EMAIL_RESENT_NOTICE,
  runSignupVerificationResend,
  signupResendCooldownLabel,
  type SignupResendError,
  type SignupResendLock
} from "@/lib/auth/signup-email-pending";

type SignupEmailVerificationScreenProps = {
  email: string;
  resendSignupEmail: (email: string) => Promise<{ error: SignupResendError }>;
};

function VerificationEnvelope() {
  return (
    <svg
      viewBox="0 0 200 168"
      className="h-[clamp(3.6rem,11dvh,5.4rem)] w-[clamp(4.3rem,13dvh,6.4rem)]"
      fill="none"
      aria-hidden="true"
    >
      <ellipse cx="100" cy="150" rx="52" ry="8" fill="#001F3F" opacity="0.08" />
      <circle cx="100" cy="78" r="64" fill="#DCE7CF" />
      <circle cx="154" cy="34" r="9" fill="#F2C7A5" />
      <circle cx="42" cy="42" r="6" fill="#FF8A8A" />
      <path
        d="M46 86 L100 40 L154 86"
        fill="#F2C7A5"
        stroke="#001F3F"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <rect
        x="62"
        y="52"
        width="76"
        height="52"
        rx="10"
        fill="#FDFBF6"
        stroke="#001F3F"
        strokeWidth="3"
      />
      <path
        d="M100 74c-4.2-5.4-12.2-2.8-12.2 4.1 0 5.6 12.2 11.4 12.2 11.4s12.2-5.8 12.2-11.4c0-6.9-8-9.5-12.2-4.1z"
        fill="#FF8A8A"
      />
      <path
        d="M40 84 L100 124 L160 84 V126c0 10-8 16-18 16H58c-10 0-18-6-18-16Z"
        fill="#FFFFFF"
        stroke="#001F3F"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M46 90 L100 120 L154 90"
        stroke="#F2C7A5"
        strokeWidth="3"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SignupEmailVerificationScreen({
  email,
  resendSignupEmail
}: SignupEmailVerificationScreenProps) {
  const lockRef = useRef<SignupResendLock>({ current: false });
  const [mounted, setMounted] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState(
    () => Date.now() + RESEND_COOLDOWN_SECONDS * 1000
  );
  const [now, setNow] = useState(() => Date.now());
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 1000);
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const secondsLeft = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));
  const coolingDown = secondsLeft > 0;

  const startCooldown = (seconds: number) => {
    const safe = Math.min(3600, Math.max(1, Math.round(seconds)));
    setCooldownUntil(Date.now() + safe * 1000);
    setNow(Date.now());
  };

  const handleResend = async () => {
    if (lockRef.current.current || secondsLeft > 0 || sending) return;
    setSending(true);
    setErrorMessage(null);
    setNotice(null);
    const result = await runSignupVerificationResend({
      lock: lockRef.current,
      cooldownSeconds: secondsLeft,
      email,
      resend: resendSignupEmail
    });
    setSending(false);
    if (result.status === "ignored") return;
    if (result.status === "sent") {
      setNotice(SIGNUP_EMAIL_RESENT_NOTICE);
      startCooldown(RESEND_COOLDOWN_SECONDS);
      return;
    }
    setErrorMessage(result.failure.message);
    if (result.cooldownSeconds > 0) startCooldown(result.cooldownSeconds);
  };

  return (
    <main
      data-signup-email-verification
      className="mx-auto flex min-h-[100dvh] w-full min-w-0 max-w-md flex-col px-[clamp(0.7rem,3.5vw,1rem)] pt-[max(0.45rem,env(safe-area-inset-top))] pb-[max(0.45rem,env(safe-area-inset-bottom))]"
      dir="rtl"
    >
      <section className="my-auto w-full min-w-0 rounded-3xl border border-[#001F3F]/10 bg-white px-[clamp(0.8rem,3.4vw,1.15rem)] py-[clamp(0.65rem,2dvh,1.1rem)] text-center shadow-soft">
        <div className="mb-[clamp(0.25rem,1dvh,0.55rem)] flex justify-center">
          <AnyNannyScreenBrand
            logoVariant="compact"
            className="!w-[clamp(6.1rem,28vw,7.6rem)]"
          />
        </div>

        <div className="mb-[clamp(0.2rem,0.8dvh,0.45rem)] flex justify-center">
          <VerificationEnvelope />
        </div>

        <h1 className="text-[clamp(1.15rem,4.8vw,1.45rem)] font-bold leading-tight text-navy-header">
          {SIGNUP_EMAIL_PENDING_TITLE}
        </h1>

        <p className="mt-[clamp(0.3rem,1.1dvh,0.55rem)] text-[clamp(0.9rem,3.5vw,1.02rem)] leading-snug text-slate-600">
          {SIGNUP_EMAIL_PENDING_BODY}
        </p>
        <p
          className="mx-auto mt-1 max-w-full break-all rounded-xl border border-[#001F3F]/10 bg-[#FDFBF6] px-2.5 py-1 text-[clamp(0.9rem,3.5vw,1.02rem)] font-bold text-navy-header"
          dir="ltr"
          translate="no"
        >
          {email}
        </p>

        <div className="mt-[clamp(0.4rem,1.3dvh,0.7rem)] rounded-2xl bg-brand-cream px-2.5 py-[clamp(0.4rem,1.2dvh,0.65rem)]">
          <p className="text-[clamp(0.92rem,3.6vw,1.05rem)] font-bold leading-snug text-navy-header">
            {SIGNUP_EMAIL_PENDING_INSTRUCTION}
          </p>
          <p
            className="mt-1 text-[clamp(0.92rem,3.6vw,1.05rem)] font-bold leading-snug text-[#165b73]"
            dir="ltr"
            translate="no"
          >
            {SIGNUP_EMAIL_PENDING_SENDER}
          </p>
        </div>

        <p className="mt-[clamp(0.3rem,1dvh,0.5rem)] text-[clamp(0.78rem,3.1vw,0.92rem)] leading-snug text-slate-500">
          {SIGNUP_EMAIL_PENDING_SPAM}
        </p>

        {mounted && coolingDown ? (
          <p
            className="mt-[clamp(0.28rem,0.9dvh,0.45rem)] text-[clamp(0.78rem,3.1vw,0.92rem)] font-semibold text-navy-header"
            aria-live="polite"
          >
            {signupResendCooldownLabel(secondsLeft)}
          </p>
        ) : null}

        <button
          type="button"
          className="mt-[clamp(0.3rem,1dvh,0.55rem)] min-h-11 w-full rounded-2xl bg-[#001F3F] px-3 py-2.5 text-[clamp(0.92rem,3.5vw,1.02rem)] font-bold text-white transition-colors hover:bg-[#003366] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#001F3F] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={coolingDown || sending}
          aria-busy={sending}
          onClick={() => {
            void handleResend();
          }}
        >
          {SIGNUP_EMAIL_PENDING_RESEND}
        </button>

        {notice ? (
          <p className="mt-2 text-[clamp(0.78rem,3.1vw,0.92rem)] font-semibold text-emerald-700" aria-live="polite">
            {notice}
          </p>
        ) : null}
        {errorMessage ? (
          <p className="mt-2 rounded-xl bg-rose-50 px-2.5 py-1.5 text-[clamp(0.78rem,3.1vw,0.92rem)] text-rose-800" role="alert">
            {errorMessage}
          </p>
        ) : null}
      </section>
    </main>
  );
}
