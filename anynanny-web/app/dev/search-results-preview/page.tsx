import type { ComponentType } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: "Search results preview",
  robots: { index: false, follow: false }
};

/**
 * Development-only visual preview.
 * `next build` inlines NODE_ENV as "production" and drops the development branch.
 */
export default function DevSearchResultsPreviewPage() {
  if (process.env.NODE_ENV === "development") {
    const { SearchResultsPreview } = require("./preview") as {
      SearchResultsPreview: ComponentType;
    };
    return <SearchResultsPreview />;
  }

  notFound();
}
