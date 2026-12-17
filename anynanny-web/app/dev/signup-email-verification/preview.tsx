"use client";

import { SignupEmailVerificationScreen } from "@/components/auth/signup-email-verification-screen";

const PREVIEW_EMAIL = "preview@example.com";

export function SignupEmailVerificationPreview() {
  return (
    <SignupEmailVerificationScreen
      email={PREVIEW_EMAIL}
      resendSignupEmail={async () => {
        await new Promise((resolve) => {
          window.setTimeout(resolve, 400);
        });
        return { error: null };
      }}
    />
  );
}
