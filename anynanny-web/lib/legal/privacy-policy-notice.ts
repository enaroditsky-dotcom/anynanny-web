import {
  PRIVACY_POLICY_V12_VERSION,
  PRIVACY_POLICY_V13_VERSION,
  PRIVACY_POLICY_V14_VERSION
} from "@/lib/legal/privacy-release";

/** Local dismissal only. It is not stored as privacy acceptance. */
export const PRIVACY_V12_NOTICE_DISMISSED_KEY = "anynanny.privacy-v12-notice-dismissed";
/** Separate from the 1.2 dismissal. Closing 1.2 does not hide the 1.3 notice. */
export const PRIVACY_V13_NOTICE_DISMISSED_KEY = "anynanny.privacy-v13-notice-dismissed";
/** Separate from the 1.3 dismissal. Closing 1.3 does not hide a future 1.4 notice. */
export const PRIVACY_V14_NOTICE_DISMISSED_KEY = "anynanny.privacy-v14-notice-dismissed";

export function shouldShowPrivacyPolicyV12Notice(input: {
  inForce: boolean;
  authenticated: boolean;
  privacyAcceptedAt: string | null;
  privacyVersion: string | null;
  dismissed: boolean;
}): boolean {
  if (!input.inForce || !input.authenticated || input.dismissed) return false;
  if (!input.privacyAcceptedAt?.trim()) return false;
  return input.privacyVersion?.trim() !== PRIVACY_POLICY_V12_VERSION;
}

/** Prepared for version 1.4. Inactive while that version is unpublished. Dismissal is not consent. */
export function shouldShowPrivacyPolicyV14Notice(input: {
  inForce: boolean;
  authenticated: boolean;
  privacyAcceptedAt: string | null;
  privacyVersion: string | null;
  dismissed: boolean;
}): boolean {
  if (!input.inForce || !input.authenticated || input.dismissed) return false;
  if (!input.privacyAcceptedAt?.trim()) return false;
  return input.privacyVersion?.trim() !== PRIVACY_POLICY_V14_VERSION;
}

/** Shown only after version 1.3 is published. Dismissal is not consent. */
export function shouldShowPrivacyPolicyV13Notice(input: {
  inForce: boolean;
  authenticated: boolean;
  privacyAcceptedAt: string | null;
  privacyVersion: string | null;
  dismissed: boolean;
}): boolean {
  if (!input.inForce || !input.authenticated || input.dismissed) return false;
  if (!input.privacyAcceptedAt?.trim()) return false;
  return input.privacyVersion?.trim() !== PRIVACY_POLICY_V13_VERSION;
}
