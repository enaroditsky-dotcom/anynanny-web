"use client";

import { MarketingConversionSection } from "@/components/marketing/marketing-conversion-section";
import { MarketingBreadcrumbs, MarketingEditorialBody } from "@/components/marketing/marketing-editorial-body";
import type { MarketingContentLinks } from "@/lib/marketing/content-links";
import { contentPageByPath } from "@/lib/marketing/content-pages";
import { PARENTS_LANDING_H1 } from "@/lib/marketing/parents-landing";
import { MarketingPrivacyLink } from "@/components/marketing/marketing-privacy-link";
import styles from "./parents-landing.module.css";

const PARENTS_ILLUSTRATION = {
  src: "/marketing/story/chapter-3-artwork.png",
  alt: "אבא ואמא יושבים בבית קפה, מחזיקים ידיים ליד קפה ונר"
} as const;

export function ParentsLanding({
  parentHref,
  webAppHref,
  campaignSearch: _campaignSearch = "",
  links
}: {
  parentHref: string;
  webAppHref: string;
  campaignSearch?: string;
  links: MarketingContentLinks;
}) {
  const parentsPage = contentPageByPath("/parents");
  const contentLinks = {
    ...links,
    app: webAppHref,
    "parent-search": parentHref
  };
  return (
    <div className={styles.page} dir="rtl">
      <main className={styles.main}>
        {parentsPage ? <MarketingBreadcrumbs items={parentsPage.breadcrumbs} /> : null}
        <h1 className={styles.heroTitle}>{PARENTS_LANDING_H1}</h1>
        <div className={styles.stage}>
          <img
            className={styles.illustration}
            src={PARENTS_ILLUSTRATION.src}
            alt={PARENTS_ILLUSTRATION.alt}
            decoding="async"
          />
          {parentsPage ? (
            <div className={styles.copy}>
              <MarketingEditorialBody page={parentsPage} links={contentLinks} />
            </div>
          ) : null}
        </div>
        <MarketingConversionSection audience="parent" links={contentLinks} pageId="parents" />
      </main>
      <MarketingPrivacyLink />
    </div>
  );
}
