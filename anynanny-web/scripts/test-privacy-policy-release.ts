import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createLegalAcceptanceRecord } from "../lib/legal/acceptance";
import { shouldShowPrivacyPolicyV12Notice } from "../lib/legal/privacy-policy-notice";
import { shouldShowPrivacyPolicyV13Notice } from "../lib/legal/privacy-policy-notice";
import {
  acceptedPrivacyDocVersion,
  isPrivacyPolicyV12InForce,
  isPrivacyPolicyV13InForce,
  isPrivacyPolicyV14InForce,
  privacyPolicyMetadataDescription,
  PRIVACY_POLICY_RELEASE,
  PRIVACY_POLICY_V13_RELEASE,
  PRIVACY_POLICY_V14_RELEASE
} from "../lib/legal/privacy-release";
import { shouldShowPrivacyPolicyV14Notice } from "../lib/legal/privacy-policy-notice";
import {
  INQUIRY_PHONE_DISCLOSURE_POLICY_TEXT,
  INQUIRY_PHONE_DISCLOSURE_POLICY_TEXT_V14,
  SITTER_PHONE_DISCLOSURE_COPY,
  SITTER_PHONE_DISCLOSURE_COPY_V14
} from "../lib/legal/inquiry-phone-disclosure";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

assert.equal(PRIVACY_POLICY_RELEASE.published, true);
assert.equal(PRIVACY_POLICY_RELEASE.publicationDateLabel, "20 בנובמבר 2026");
assert.equal(isPrivacyPolicyV12InForce(), true);
assert.equal(acceptedPrivacyDocVersion(), "1.4");
assert.match(privacyPolicyMetadataDescription(), /גרסה 1\.4\. מועד פרסום: 14 בדצמבר 2026/);
assert.doesNotMatch(privacyPolicyMetadataDescription(), /טרם פורסם/);

const record = createLegalAcceptanceRecord("2026-11-20T00:00:00.000Z");
assert.equal(record.privacy_version, "1.4");
assert.equal(record.terms_version, "1.1");

const existing = {
  inForce: true,
  authenticated: true,
  privacyAcceptedAt: "2026-08-01T00:00:00.000Z",
  privacyVersion: "1.1",
  dismissed: false
};
assert.equal(shouldShowPrivacyPolicyV12Notice(existing), true);
assert.equal(shouldShowPrivacyPolicyV12Notice({ ...existing, inForce: false }), false);
assert.equal(shouldShowPrivacyPolicyV12Notice({ ...existing, privacyVersion: "1.2" }), false);
assert.equal(shouldShowPrivacyPolicyV12Notice({ ...existing, dismissed: true }), false);
assert.equal(shouldShowPrivacyPolicyV12Notice({ ...existing, privacyAcceptedAt: null }), false);
assert.equal(shouldShowPrivacyPolicyV12Notice({ ...existing, authenticated: false }), false);
assert.equal(
  shouldShowPrivacyPolicyV12Notice({ ...existing, privacyVersion: null }),
  true
);

const notice = read("components/legal/privacy-policy-update-notice.tsx");
const acceptance = read("lib/legal/acceptance.ts");
const shell = read("components/app-shell-gate.tsx");
assert.match(notice, /isPrivacyPolicyV12InForce/);
assert.match(notice, /role="status"/);
assert.match(notice, /סגירת ההודעה אינה הסכמה חדשה/);
assert.match(notice, /מסירת מספר הטלפון ליצירת קשר מיד אחרי פניית היכרות או בקשת משמרת/);
assert.match(notice, /שיחה בפניית היכרות גם בלי הזמנה/);
assert.doesNotMatch(notice, /יש לאשר מחדש|חובה לאשר/);
assert.match(notice, /localStorage/);
assert.doesNotMatch(notice, /persistLegalAcceptanceIfUnset|signOut|\.update\(/);
assert.match(acceptance, /if \(!row\.privacy_accepted_at\?\.trim\(\)\)/);
assert.doesNotMatch(acceptance, /privacy_version: PRIVACY_DOC_VERSION/);
assert.doesNotMatch(acceptance, /\.update\(patch\).*privacy_version/s);

assert.equal(PRIVACY_POLICY_V13_RELEASE.published, true);
assert.equal(PRIVACY_POLICY_V13_RELEASE.publicationDateLabel, "8 בדצמבר 2026");
assert.equal(isPrivacyPolicyV13InForce(), true);
assert.equal(acceptedPrivacyDocVersion(), "1.4");
assert.equal(shouldShowPrivacyPolicyV13Notice({ ...existing, inForce: false, privacyVersion: "1.2" }), false);
assert.equal(shouldShowPrivacyPolicyV13Notice({ ...existing, inForce: true, privacyVersion: "1.2" }), true);
assert.equal(shouldShowPrivacyPolicyV13Notice({ ...existing, inForce: true, privacyVersion: "1.3" }), false);
assert.match(read("components/legal/privacy-policy-document.tsx"), /isPrivacyPolicyV13InForce/);
assert.match(read("components/legal/privacy-policy-document.tsx"), /INQUIRY_PHONE_DISCLOSURE_POLICY_TEXT/);
assert.match(read("lib/legal/inquiry-phone-disclosure.ts"), /אין צורך באישור הבייביסיטרית/);
assert.match(read("lib/legal/inquiry-phone-disclosure.ts"), /מספר שכבר הוצג/);
assert.match(notice, /PRIVACY_V13_NOTICE_DISMISSED_KEY/);
assert.match(read("lib/legal/privacy-policy-notice.ts"), /anynanny\.privacy-v13-notice-dismissed/);
assert.match(notice, /shouldShowPrivacyPolicyV13Notice/);
assert.match(notice, /אינה הסכמה חדשה/);
assert.match(shell, /PrivacyPolicyUpdateNotice/);

assert.equal(PRIVACY_POLICY_V14_RELEASE.published, true);
assert.equal(PRIVACY_POLICY_V14_RELEASE.publicationDateLabel, "14 בדצמבר 2026");
assert.equal(isPrivacyPolicyV14InForce(), true);
assert.equal(acceptedPrivacyDocVersion(), "1.4");
assert.equal(shouldShowPrivacyPolicyV14Notice({ ...existing, inForce: false, privacyVersion: "1.3" }), false);
assert.equal(shouldShowPrivacyPolicyV14Notice({ ...existing, inForce: true, privacyVersion: "1.3" }), true);
assert.equal(shouldShowPrivacyPolicyV14Notice({ ...existing, inForce: true, privacyVersion: "1.4" }), false);
assert.equal(shouldShowPrivacyPolicyV14Notice({ ...existing, inForce: true, privacyVersion: "1.3", dismissed: true }), false);
assert.doesNotMatch(INQUIRY_PHONE_DISCLOSURE_POLICY_TEXT, /72 שעות|לכל הבייביסיטריות/);
assert.doesNotMatch(SITTER_PHONE_DISCLOSURE_COPY, /72 שעות|לכל הבייביסיטריות/);
assert.match(INQUIRY_PHONE_DISCLOSURE_POLICY_TEXT_V14, /פנייה לכל הבייביסיטריות/);
assert.match(INQUIRY_PHONE_DISCLOSURE_POLICY_TEXT_V14, /שליחת פנייה כזו אינה מוסרת מספר טלפון/);
assert.match(INQUIRY_PHONE_DISCLOSURE_POLICY_TEXT_V14, /תשובה חיובית של בייביסיטרית לפנייה כזו גם היא אינה מוסרת מספר טלפון/);
assert.match(INQUIRY_PHONE_DISCLOSURE_POLICY_TEXT_V14, /אינה אישור משמרת ואינה התחייבות/);
assert.match(INQUIRY_PHONE_DISCLOSURE_POLICY_TEXT_V14, /מספר הטלפון המלא נמסר רק בפניית היכרות או בבקשת משמרת/);
assert.doesNotMatch(INQUIRY_PHONE_DISCLOSURE_POLICY_TEXT_V14, /72 שעות|נמענות המורשית|מסירה מיידית מותרת לאותו הורה/);
assert.match(SITTER_PHONE_DISCLOSURE_COPY_V14, /אינה מוסרת את המספר/);
assert.match(SITTER_PHONE_DISCLOSURE_COPY_V14, /אינה אישור משמרת ואינה התחייבות/);
assert.match(SITTER_PHONE_DISCLOSURE_COPY_V14, /מספר שכבר הוצג נשאר אצל ההורה/);
assert.doesNotMatch(SITTER_PHONE_DISCLOSURE_COPY_V14, /72 שעות|נמענות המורשית/);
assert.match(notice, /אינן מוסרות מספר טלפון, אינן מאשרות משמרת ואינן יוצרות התחייבות/);
assert.doesNotMatch(notice, /72 שעות|נמענת מורשית|מסירה מיידית/);
assert.match(read("components/legal/privacy-policy-document.tsx"), /אינה בתוקף עד פרסומה/);
assert.match(read("components/sitter/sitter-personal-area.tsx"), /isPrivacyPolicyV14InForce/);

console.log("Privacy Policy release checks passed.");
