import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WelcomeTopicPage } from "@/components/marketing/welcome-topic-page";
import { buildMarketingContentLinks } from "@/lib/marketing/content-links";
import {
  MARKETING_CONTENT_PAGES,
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

const TOPIC_SLUGS = new Set(["meet", "life", "trust", "preview", "respect", "sitters"]);

type TopicPageProps = {
  params: Promise<{ topic: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export function generateStaticParams() {
  return MARKETING_CONTENT_PAGES.filter((page) => TOPIC_SLUGS.has(page.slug)).map((page) => ({
    topic: page.slug
  }));
}

export async function generateMetadata({ params }: TopicPageProps): Promise<Metadata> {
  const { topic: slug } = await params;
  const page = contentPageBySlug(slug);
  if (!page || !TOPIC_SLUGS.has(page.slug)) return {};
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

export default async function MarketingTopicPage({ params, searchParams }: TopicPageProps) {
  const { topic: slug } = await params;
  const page = contentPageBySlug(slug);
  if (!page || !TOPIC_SLUGS.has(page.slug)) notFound();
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
      <WelcomeTopicPage page={page} links={links} />
    </>
  );
}
