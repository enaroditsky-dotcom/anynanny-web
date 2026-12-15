/**
 * Privacy Policy v1.2 is in force.
 * `published` and `publicationDateLabel` change together.
 * A date without publication, or publication without a date, leaves v1.2 inactive.
 */
export const PRIVACY_POLICY_V12_VERSION = "1.2" as const;
export const PRIVACY_POLICY_V13_VERSION = "1.3" as const;
export const PRIVACY_POLICY_IN_FORCE_VERSION = "1.1" as const;
export const PRIVACY_POLICY_PREPARATION_DATE_LABEL = "19 בנובמבר 2026";

export const PRIVACY_POLICY_RELEASE: {
  published: boolean;
  publicationDateLabel: string | null;
} = {
  published: true,
  publicationDateLabel: "20 בנובמבר 2026"
};

/**
 * Version 1.3 is prepared and is not the version written on acceptance
 * until published is true and a publication date is set.
 * Flipping this does not update existing profile rows.
 */
export const PRIVACY_POLICY_V13_PREPARATION_DATE_LABEL = "6 בדצמבר 2026";
export const PRIVACY_POLICY_V13_RELEASE: {
  published: boolean;
  publicationDateLabel: string | null;
} = {
  published: true,
  publicationDateLabel: "8 בדצמבר 2026"
};

/**
 * Version 1.4 is published. A search broadcast does not reveal a phone number,
 * and a positive reply is not a shift or a commitment.
 * `published` and `publicationDateLabel` change together. A date without
 * publication, or publication without a date, leaves 1.4 inactive.
 * Publishing does not update existing profile rows and does not require
 * a database migration. privacy_version is free text.
 */
export const PRIVACY_POLICY_V14_VERSION = "1.4" as const;
export const PRIVACY_POLICY_V14_PREPARATION_DATE_LABEL = "13 בדצמבר 2026";
export const PRIVACY_POLICY_V14_RELEASE: {
  published: boolean;
  publicationDateLabel: string | null;
} = {
  published: true,
  publicationDateLabel: "14 בדצמבר 2026"
};

export function isPrivacyPolicyV12InForce(): boolean {
  return (
    PRIVACY_POLICY_RELEASE.published &&
    Boolean(PRIVACY_POLICY_RELEASE.publicationDateLabel?.trim())
  );
}

export function isPrivacyPolicyV13InForce(): boolean {
  return (
    PRIVACY_POLICY_V13_RELEASE.published &&
    Boolean(PRIVACY_POLICY_V13_RELEASE.publicationDateLabel?.trim())
  );
}

export function isPrivacyPolicyV14InForce(): boolean {
  return (
    PRIVACY_POLICY_V14_RELEASE.published &&
    Boolean(PRIVACY_POLICY_V14_RELEASE.publicationDateLabel?.trim())
  );
}

/** Version written on a new acceptance. A prepared draft is not recorded. */
export function acceptedPrivacyDocVersion():
  | typeof PRIVACY_POLICY_V14_VERSION
  | typeof PRIVACY_POLICY_V13_VERSION
  | typeof PRIVACY_POLICY_V12_VERSION
  | typeof PRIVACY_POLICY_IN_FORCE_VERSION {
  if (isPrivacyPolicyV14InForce()) return PRIVACY_POLICY_V14_VERSION;
  if (isPrivacyPolicyV13InForce()) return PRIVACY_POLICY_V13_VERSION;
  return isPrivacyPolicyV12InForce() ? PRIVACY_POLICY_V12_VERSION : PRIVACY_POLICY_IN_FORCE_VERSION;
}

export function privacyPolicyMetadataDescription(): string {
  if (isPrivacyPolicyV14InForce()) {
    return `מדיניות הפרטיות של פלטפורמת AnyNanny, גרסה 1.4. מועד פרסום: ${PRIVACY_POLICY_V14_RELEASE.publicationDateLabel}.`;
  }
  if (isPrivacyPolicyV13InForce()) {
    return `מדיניות הפרטיות של פלטפורמת AnyNanny, גרסה 1.3. מועד פרסום: ${PRIVACY_POLICY_V13_RELEASE.publicationDateLabel}.`;
  }
  if (isPrivacyPolicyV12InForce()) {
    return `מדיניות הפרטיות של פלטפורמת AnyNanny, גרסה 1.2. מועד פרסום: ${PRIVACY_POLICY_RELEASE.publicationDateLabel}.`;
  }
  return `מדיניות הפרטיות של פלטפורמת AnyNanny, גרסה 1.2. מועד הכנה: ${PRIVACY_POLICY_PREPARATION_DATE_LABEL}. המסמך טרם פורסם.`;
}
