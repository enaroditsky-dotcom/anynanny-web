import type { ReactNode } from "react";
import { MarketingConversionSection } from "@/components/marketing/marketing-conversion-section";
import { MarketingCopyright } from "@/components/marketing/marketing-copyright";
import {
  MarketingBreadcrumbs,
  MarketingEditorialBody,
  MarketingSitterGuideNav
} from "@/components/marketing/marketing-editorial-body";
import type { MarketingContentLinks } from "@/lib/marketing/content-links";
import type { MarketingContentPage } from "@/lib/marketing/content-pages";
import styles from "./marketing-editorial.module.css";

const GUIDE_SLUGS = new Set(["profile", "schedule", "choose", "reputation"]);

export function MarketingContentHeading({ page }: { page: MarketingContentPage }) {
  return (
    <h1 className={styles.heading}>{page.h1}</h1>
  );
}

export function MarketingContentArticle({
  page,
  links,
  className,
  header
}: {
  page: MarketingContentPage;
  links: MarketingContentLinks;
  className?: string;
  header?: ReactNode;
}) {
  return (
    <article className={className} dir="rtl" data-content-page={page.slug}>
      <MarketingBreadcrumbs items={page.breadcrumbs} />
      {header ?? <MarketingContentHeading page={page} />}
      <MarketingEditorialBody page={page} links={links} />
      {GUIDE_SLUGS.has(page.slug) ? <MarketingSitterGuideNav currentSlug={page.slug} /> : null}
      <MarketingConversionSection audience={page.audience} links={links} pageId={page.slug} />
      <MarketingCopyright />
    </article>
  );
}
