import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  RESEND_COOLDOWN_SECONDS,
  SIGNUP_EMAIL_PENDING_BODY,
  SIGNUP_EMAIL_PENDING_INSTRUCTION,
  SIGNUP_EMAIL_PENDING_SENDER,
  SIGNUP_EMAIL_PENDING_RESEND,
  SIGNUP_EMAIL_PENDING_SPAM,
  SIGNUP_EMAIL_PENDING_TITLE,
  classifySignupResendError,
  runSignupVerificationResend,
  signupEmailRedirectTo,
  signupRequiresEmailVerification,
  signupResendCooldownLabel
} from "../lib/auth/signup-email-pending";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

const screen = read("components/auth/signup-email-verification-screen.tsx");
const register = read("app/register/page.tsx");
const signUp = read("app/auth/sign-up/page.tsx");
const previewPage = read("app/dev/signup-email-verification/page.tsx");
const preview = read("app/dev/signup-email-verification/preview.tsx");
const shell = read("components/app-shell-gate.tsx");
const helper = read("lib/auth/signup-email-pending.ts");

assert.equal(SIGNUP_EMAIL_PENDING_TITLE, "ההרשמה עדיין לא הושלמה!");
assert.equal(SIGNUP_EMAIL_PENDING_BODY, "שלחנו לך מייל אימות לכתובת");
assert.equal(
  SIGNUP_EMAIL_PENDING_INSTRUCTION,
  "להשלמת ההרשמה, יש ללחוץ על הקישור במייל שנשלח מכתובת:"
);
assert.equal(SIGNUP_EMAIL_PENDING_SENDER, "support@anynanny.org");
assert.equal(SIGNUP_EMAIL_PENDING_SENDER, SIGNUP_EMAIL_PENDING_SENDER.toLowerCase());
assert.equal(
  SIGNUP_EMAIL_PENDING_SPAM,
  "המייל לא הגיע? כדאי לבדוק גם בתיקיית הספאם."
);
assert.equal(SIGNUP_EMAIL_PENDING_RESEND, "שלחו לי שוב את המייל");
assert.equal(RESEND_COOLDOWN_SECONDS, 60);
assert.equal(signupResendCooldownLabel(60), "אפשר לשלוח שוב בעוד 60 שניות");
assert.equal(signupResendCooldownLabel(1), "אפשר לשלוח שוב בעוד 1 שנייה");
assert.equal(
  signupEmailRedirectTo("https://www.anynanny.org"),
  "https://www.anynanny.org/auth/verified"
);
assert.equal(
  signupEmailRedirectTo("http://192.168.1.20:3000/"),
  "http://192.168.1.20:3000/auth/verified"
);

assert.equal(
  signupRequiresEmailVerification({
    session: null,
    user: { identities: [{ id: "email" }], email_confirmed_at: null }
  }),
  true
);
assert.equal(
  signupRequiresEmailVerification({
    session: { access_token: "present" },
    user: { identities: [{ id: "email" }] }
  }),
  false
);
assert.equal(
  signupRequiresEmailVerification({
    session: null,
    user: { identities: [], email_confirmed_at: null }
  }),
  false
);
assert.equal(
  signupRequiresEmailVerification({
    session: null,
    user: { identities: [{ id: "email" }], email_confirmed_at: "2026-01-01T00:00:00Z" }
  }),
  false
);
assert.equal(signupRequiresEmailVerification({ session: null, user: null }), false);
assert.equal(
  signupRequiresEmailVerification({
    session: null,
    user: { confirmed_at: null }
  }),
  true
);

const rateLimit = classifySignupResendError({
  status: 429,
  message: "For security purposes, you can only request this after 17 seconds."
});
assert.equal(rateLimit.kind, "rate_limit");
if (rateLimit.kind === "rate_limit") assert.equal(rateLimit.retryAfterSeconds, 17);
assert.doesNotMatch(rateLimit.message, /For security purposes|17/);

const codedLimit = classifySignupResendError({
  status: 429,
  code: "over_email_send_rate_limit",
  message: "Email rate limit exceeded"
});
assert.equal(codedLimit.kind, "rate_limit");
if (codedLimit.kind === "rate_limit") assert.equal(codedLimit.retryAfterSeconds, 60);

const network = classifySignupResendError({
  message: "Failed to fetch",
  name: "TypeError"
});
assert.equal(network.kind, "network");
assert.doesNotMatch(network.message, /Failed to fetch|@/);

const generic = classifySignupResendError({
  status: 400,
  message: "Unable to validate email address: secret@example.com"
});
assert.equal(generic.kind, "generic");
assert.equal(generic.message.includes("secret@example.com"), false);

async function main() {
const secret = "secret@example.com";
let calls = 0;
const sent = await runSignupVerificationResend({
  lock: { current: false },
  cooldownSeconds: 0,
  email: `  ${secret}  `,
  resend: async (email) => {
    calls += 1;
    assert.equal(email, secret);
    return { error: null };
  }
});
assert.equal(sent.status, "sent");
assert.equal(calls, 1);
assert.equal(JSON.stringify(sent).includes(secret), false);

const lock = { current: false };
let parallelCalls = 0;
const first = runSignupVerificationResend({
  lock,
  cooldownSeconds: 0,
  email: secret,
  resend: async () => {
    parallelCalls += 1;
    await new Promise((resolve) => setTimeout(resolve, 20));
    return { error: null };
  }
});
const second = await runSignupVerificationResend({
  lock,
  cooldownSeconds: 0,
  email: secret,
  resend: async () => {
    parallelCalls += 1;
    return { error: null };
  }
});
assert.equal(second.status, "ignored");
assert.equal((await first).status, "sent");
assert.equal(parallelCalls, 1);

let cooledCalls = 0;
const cooled = await runSignupVerificationResend({
  lock: { current: false },
  cooldownSeconds: 60,
  email: secret,
  resend: async () => {
    cooledCalls += 1;
    return { error: null };
  }
});
assert.equal(cooled.status, "ignored");
assert.equal(cooledCalls, 0);

const limited = await runSignupVerificationResend({
  lock: { current: false },
  cooldownSeconds: 0,
  email: secret,
  resend: async () => ({
    error: {
      status: 429,
      code: "over_request_rate_limit",
      message: "For security purposes, you can only request this after 45 seconds."
    }
  })
});
assert.equal(limited.status, "failed");
if (limited.status === "failed") {
  assert.equal(limited.cooldownSeconds, 45);
  assert.equal(JSON.stringify(limited).includes(secret), false);
}

const offline = await runSignupVerificationResend({
  lock: { current: false },
  cooldownSeconds: 0,
  email: secret,
  resend: async () => {
    throw new TypeError("Failed to fetch");
  }
});
assert.equal(offline.status, "failed");
if (offline.status === "failed") {
  assert.equal(offline.failure.kind, "network");
  assert.equal(offline.cooldownSeconds, 0);
  assert.equal(JSON.stringify(offline).includes(secret), false);
}

assert.match(screen, /SIGNUP_EMAIL_PENDING_TITLE/);
assert.match(screen, /SIGNUP_EMAIL_PENDING_BODY/);
assert.match(screen, /SIGNUP_EMAIL_PENDING_INSTRUCTION/);
assert.match(screen, /SIGNUP_EMAIL_PENDING_SENDER/);
assert.match(screen, /SIGNUP_EMAIL_PENDING_SPAM/);
assert.match(screen, /SIGNUP_EMAIL_PENDING_RESEND/);
assert.match(screen, /\{email\}/);
assert.match(screen, /dir="rtl"/);
assert.match(screen, /dir="ltr"/);
assert.match(screen, /100dvh/);
assert.match(screen, /clamp\(/);
assert.doesNotMatch(screen, /overflow-hidden|overflow:\s*hidden/);
assert.doesNotMatch(screen, /כדי להמשיך בהרשמה/);
assert.doesNotMatch(helper, /כדי להמשיך בהרשמה/);
assert.match(screen, /AnyNannyScreenBrand/);
assert.doesNotMatch(screen, /alert\(|useRouter|router\.(push|replace)|location\.(assign|replace|href)/);
assert.doesNotMatch(screen, /console\.(log|info|debug|warn|error)/);
assert.doesNotMatch(helper, /console\.(log|info|debug|warn|error)/);

assert.match(register, /signupRequiresEmailVerification\(\{/);
assert.match(
  register,
  /if \(signupRequiresEmailVerification\(\{[\s\S]*?\}\)\) \{\s*setPassword\(""\);\s*setPendingVerificationEmail\(submittedEmail\);\s*return;\s*\}/
);
assert.match(register, /SignupEmailVerificationScreen/);
assert.match(register, /type: "signup"/);
assert.match(register, /emailRedirectTo: signupEmailRedirectTo\(window\.location\.origin\)/);
assert.match(register, /router\.push\(\s*isExpert/);
assert.doesNotMatch(register, /alert\(/);
assert.doesNotMatch(register, /ההרשמה הצליחה/);

assert.match(signUp, /signupRequiresEmailVerification\(\{/);
assert.match(signUp, /SignupEmailVerificationScreen/);
assert.match(signUp, /type: 'signup'/);
assert.match(signUp, /emailRedirectTo: signupEmailRedirectTo\(window\.location\.origin\)/);
assert.match(signUp, /resolvePostAuthPath\(supabase, data\.session\.user\.id/);
assert.doesNotMatch(signUp, /alert\(/);

assert.match(previewPage, /process\.env\.NODE_ENV === "development"/);
assert.match(previewPage, /notFound\(\)/);
assert.ok(
  previewPage.indexOf('require("./preview")') >
    previewPage.indexOf('process.env.NODE_ENV === "development"')
);
assert.doesNotMatch(previewPage, /preview@example.com|supabase|service_role/);
assert.match(preview, /SignupEmailVerificationScreen/);
assert.match(preview, /preview@example.com/);
assert.doesNotMatch(preview, /getSupabaseBrowserClient|supabase\.auth|service_role|console\./);
assert.match(shell, /\/dev\/signup-email-verification/);

console.log("signup-email-pending: ok");
}

void main();
