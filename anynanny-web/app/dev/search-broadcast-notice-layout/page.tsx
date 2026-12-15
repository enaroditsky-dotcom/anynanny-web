import type { ComponentType } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: "Search broadcast notice layout",
  robots: { index: false, follow: false }
};

/** Development-only layout check under the real application header. */
export default function DevSearchBroadcastNoticeLayoutPage() {
  if (process.env.NODE_ENV === "development") {
    const { SearchBroadcastNoticeLayoutPreview } = require("./preview") as {
      SearchBroadcastNoticeLayoutPreview: ComponentType;
    };
    return <SearchBroadcastNoticeLayoutPreview />;
  }
  notFound();
}
