import type { Metadata } from "next";
import { HanukkahLanding } from "@/components/marketing/hanukkah-landing";
import {
  HANUKKAH_CANONICAL,
  HANUKKAH_DESCRIPTION,
  HANUKKAH_H1,
  HANUKKAH_OG_DESCRIPTION,
  HANUKKAH_OG_IMAGE_ALT,
  HANUKKAH_OG_IMAGE_HEIGHT,
  HANUKKAH_OG_IMAGE_URL,
  HANUKKAH_OG_IMAGE_WIDTH,
  HANUKKAH_OG_TITLE,
  HANUKKAH_TITLE,
  hanukkahWebAppHref,
  utmSearchFromRecord
} from "@/lib/marketing/hanukkah";

export const metadata: Metadata = {
  title: HANUKKAH_TITLE,
  description: HANUKKAH_DESCRIPTION,
  alternates: {
    canonical: HANUKKAH_CANONICAL
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true
    }
  },
  openGraph: {
    title: HANUKKAH_OG_TITLE,
    description: HANUKKAH_OG_DESCRIPTION,
    url: HANUKKAH_CANONICAL,
    siteName: "AnyNanny",
    locale: "he_IL",
    type: "website",
    images: [
      {
        url: HANUKKAH_OG_IMAGE_URL,
        width: HANUKKAH_OG_IMAGE_WIDTH,
        height: HANUKKAH_OG_IMAGE_HEIGHT,
        alt: HANUKKAH_OG_IMAGE_ALT
      }
    ]
  },
  twitter: {
    card: "summary_large_image",
    title: HANUKKAH_OG_TITLE,
    description: HANUKKAH_OG_DESCRIPTION,
    images: [HANUKKAH_OG_IMAGE_URL]
  }
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      "@id": `${HANUKKAH_CANONICAL}#webpage`,
      url: HANUKKAH_CANONICAL,
      name: HANUKKAH_H1,
      description: HANUKKAH_DESCRIPTION,
      inLanguage: "he",
      isPartOf: {
        "@type": "WebSite",
        name: "AnyNanny",
        url: "https://www.anynanny.org/"
      }
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "AnyNanny",
          item: "https://www.anynanny.org/"
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "חנוכה",
          item: HANUKKAH_CANONICAL
        }
      ]
    }
  ]
};

type HanukkahPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function HanukkahPage({ searchParams }: HanukkahPageProps) {
  const params = await searchParams;
  const webAppHref = hanukkahWebAppHref(utmSearchFromRecord(params));

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c")
        }}
      />
      <HanukkahLanding webAppHref={webAppHref} />
    </>
  );
}
