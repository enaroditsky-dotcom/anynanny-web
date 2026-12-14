import type { ComponentType } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: "Search broadcast response preview",
  robots: { index: false, follow: false }
};

/**
 * Development-only visual preview.
 * `next build` inlines NODE_ENV as "production" and drops the development branch.
 */
export default function DevSearchBroadcastResponsePreviewPage() {
  if (process.env.NODE_ENV === "development") {
    const { SearchBroadcastResponsePreview } = require("./preview") as {
      SearchBroadcastResponsePreview: ComponentType;
    };
    return <SearchBroadcastResponsePreview />;
  }

  notFound();
}
