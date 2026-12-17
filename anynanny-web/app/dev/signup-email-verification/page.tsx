import type { ComponentType } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: "אימות אימייל",
  robots: { index: false, follow: false }
};

/**
 * Development-only visual preview.
 * `next build` inlines NODE_ENV as "production" and drops the development branch.
 */
export default function DevSignupEmailVerificationPage() {
  if (process.env.NODE_ENV === "development") {
    const { SignupEmailVerificationPreview } = require("./preview") as {
      SignupEmailVerificationPreview: ComponentType;
    };
    return <SignupEmailVerificationPreview />;
  }

  notFound();
}
