import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MarketingContentArticle } from "@/components/marketing/marketing-content-article";
import { buildMarketingContentLinks } from "@/lib/marketing/content-links";
import {
  SITTER_CHAPTERS,
  buildContentStructuredData,
  contentCanonical,
  contentPageBySlug
} from "@/lib/marketing/content-pages";
import {
  MARKETING_HOME_OG_ALT,
  MARKETING_HOME_OG_HEIGHT,
  MARKETING_HOME_OG_URL,
  MARKETING_HOME_OG_WIDTH
} from "@/lib/marketing/marketing-home";
import { utmSearchFromRecord } from "@/lib/marketing/student-jobs";
import styles from "@/components/marketing/welcome-topic-page.module.css";

type GuidePageProps = {
  params: Promise<{ guide: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export function generateStaticParams() {
  return SITTER_CHAPTERS.map((chapter) => ({ guide: chapter.slug }));
}

export async function generateMetadata({ params }: GuidePageProps): Promise<Metadata> {
  const { guide } = await params;
  const page = contentPageBySlug(guide);
  if (!page || !SITTER_CHAPTERS.some((chapter) => chapter.slug === guide)) return {};
  const canonical = contentCanonical(page.path);
  return {
    title: page.seoTitle,
    description: page.description,
    alternates: { canonical },
    robots: { index: true, follow: true },
    openGraph: {
      title: page.seoTitle,
      description: page.description,
      url: canonical,
      siteName: "AnyNanny",
      locale: "he_IL",
      type: "website",
      images: [
        {
          url: MARKETING_HOME_OG_URL,
          width: MARKETING_HOME_OG_WIDTH,
          height: MARKETING_HOME_OG_HEIGHT,
          alt: MARKETING_HOME_OG_ALT,
          type: "image/png"
        }
      ]
    }
  };
}

export default async function SitterGuidePage({ params, searchParams }: GuidePageProps) {
  const { guide } = await params;
  const page = contentPageBySlug(guide);
  if (!page || !SITTER_CHAPTERS.some((chapter) => chapter.slug === guide)) notFound();
  const links = buildMarketingContentLinks(utmSearchFromRecord(await searchParams));
  const structuredData = buildContentStructuredData(page);
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c")
        }}
      />
      <MarketingContentArticle page={page} links={links} className={styles.page} />
    </>
  );
}
