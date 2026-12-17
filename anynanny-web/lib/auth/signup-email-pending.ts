import { EMAIL_VERIFIED_PATH } from "@/lib/auth/email-verification";

/** Shown after signup only while the address still has to be confirmed. */
export const SIGNUP_EMAIL_PENDING_TITLE = "ההרשמה עדיין לא הושלמה!";
export const SIGNUP_EMAIL_PENDING_BODY = "שלחנו לך מייל אימות לכתובת";
export const SIGNUP_EMAIL_PENDING_INSTRUCTION =
  "להשלמת ההרשמה, יש ללחוץ על הקישור במייל שנשלח מכתובת:";
export const SIGNUP_EMAIL_PENDING_SENDER = "support@anynanny.org";
export const SIGNUP_EMAIL_PENDING_SPAM =
  "המייל לא הגיע? כדאי לבדוק גם בתיקיית הספאם.";
export const SIGNUP_EMAIL_PENDING_RESEND = "שלחו לי שוב את המייל";
export const SIGNUP_EMAIL_RESENT_NOTICE = "שלחנו את המייל שוב.";

export const RESEND_COOLDOWN_SECONDS = 60;

const RATE_LIMIT_MESSAGE =
  "אפשר לשלוח מייל נוסף רק אחרי שההמתנה מסתיימת.";
const NETWORK_MESSAGE = "אין חיבור כרגע. בדקו את הרשת ונסו שוב.";
const GENERIC_MESSAGE = "לא הצלחנו לשלוח את המייל כרגע. נסו שוב בעוד רגע.";

export type SignupVerificationUser = {
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
  identities?: Array<unknown> | null;
} | null;

export type SignupResendError = {
  message?: string;
  status?: number;
  code?: string;
  name?: string;
} | null;

export type SignupResendFailure =
  | { kind: "rate_limit"; retryAfterSeconds: number; message: string }
  | { kind: "network"; message: string }
  | { kind: "generic"; message: string };

export type SignupResendLock = { current: boolean };

export type SignupResendRunResult =
  | { status: "ignored" }
  | { status: "sent" }
  | { status: "failed"; failure: SignupResendFailure; cooldownSeconds: number };

/**
 * Same callback the signup request already uses.
 * The address itself stays out of the URL.
 */
export function signupEmailRedirectTo(origin: string): string {
  return `${origin.replace(/\/+$/, "")}${EMAIL_VERIFIED_PATH}`;
}

/**
 * Confirmation is required only when Supabase created an unconfirmed user
 * and did not return a session. An empty identities list is the existing-account
 * response: no confirmation mail was sent.
 */
export function signupRequiresEmailVerification(input: {
  session: unknown | null;
  user: SignupVerificationUser;
}): boolean {
  if (input.session || !input.user) return false;
  if (input.user.email_confirmed_at || input.user.confirmed_at) return false;
  if (Array.isArray(input.user.identities) && input.user.identities.length === 0) {
    return false;
  }
  return true;
}

export function signupResendCooldownLabel(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const unit = safe === 1 ? "שנייה" : "שניות";
  return `אפשר לשלוח שוב בעוד ${safe} ${unit}`;
}

function rateLimitSeconds(message: string): number {
  const match = message.match(/(\d+)\s*seconds?/i);
  if (!match) return RESEND_COOLDOWN_SECONDS;
  const parsed = Number(match[1]);
  if (!Number.isFinite(parsed) || parsed <= 0) return RESEND_COOLDOWN_SECONDS;
  return Math.min(parsed, 3600);
}

export function classifySignupResendError(error: SignupResendError): SignupResendFailure {
  if (!error) return { kind: "generic", message: GENERIC_MESSAGE };

  const message = error.message ?? "";
  const code = (error.code ?? "").toLowerCase();
  const name = error.name ?? "";
  const blob = `${code} ${name} ${message}`.toLowerCase();

  const rateLimited =
    error.status === 429 ||
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit" ||
    /over_email_send_rate_limit|over_request_rate_limit|rate limit|too many requests|only request this after/.test(
      blob
    );

  if (rateLimited) {
    return {
      kind: "rate_limit",
      retryAfterSeconds: rateLimitSeconds(message),
      message: RATE_LIMIT_MESSAGE
    };
  }

  const network =
    error.status === 0 ||
    name === "AuthRetryableFetchError" ||
    name === "TypeError" ||
    code === "retryable_fetch" ||
    /failed to fetch|networkerror|load failed|network request failed|fetch failed/.test(blob);

  if (network) return { kind: "network", message: NETWORK_MESSAGE };
  return { kind: "generic", message: GENERIC_MESSAGE };
}

/**
 * One in-flight resend. A cooldown or a held lock never reaches the network.
 */
export async function runSignupVerificationResend(input: {
  lock: SignupResendLock;
  cooldownSeconds: number;
  email: string;
  resend: (email: string) => Promise<{ error: SignupResendError }>;
}): Promise<SignupResendRunResult> {
  if (input.lock.current || input.cooldownSeconds > 0) {
    return { status: "ignored" };
  }

  const email = input.email.trim();
  if (!email) {
    return {
      status: "failed",
      failure: { kind: "generic", message: GENERIC_MESSAGE },
      cooldownSeconds: 0
    };
  }

  input.lock.current = true;
  try {
    const { error } = await input.resend(email);
    if (!error) return { status: "sent" };
    const failure = classifySignupResendError(error);
    return {
      status: "failed",
      failure,
      cooldownSeconds: failure.kind === "rate_limit" ? failure.retryAfterSeconds : 0
    };
  } catch (err: unknown) {
    const failure = classifySignupResendError(
      err instanceof Error
        ? { message: err.message, name: err.name }
        : { message: "Failed to fetch", name: "TypeError", status: 0 }
    );
    return {
      status: "failed",
      failure,
      cooldownSeconds: failure.kind === "rate_limit" ? failure.retryAfterSeconds : 0
    };
  } finally {
    input.lock.current = false;
  }
}
