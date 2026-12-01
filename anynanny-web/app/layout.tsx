import "./globals.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { headers } from "next/headers";
import { Varela_Round } from "next/font/google";
import { RootProductionBoundary } from "@/components/demo/root-production-boundary";
import { INTERACTIVE_DEMO_REQUEST_HEADER } from "@/lib/demo/shell-path";

const varelaRound = Varela_Round({
  subsets: ["hebrew", "latin"],
  weight: "400",
  display: "swap",
  variable: "--font-varela-round",
  fallback: ["system-ui", "Segoe UI", "Arial", "sans-serif"]
});

export const metadata: Metadata = {
  title: "AnyNanny",
  description: "Babysitting marketplace for parents and sitters.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" }
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }]
  },
  appleWebApp: {
    capable: true,
    title: "AnyNanny",
    statusBarStyle: "default"
  }
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const headerList = await headers();
  const hostHeader = headerList.get("host")?.trim() || "";
  const forwardedHost = headerList.get("x-forwarded-host")?.split(",")[0]?.trim() || "";
  const siteHost = hostHeader || forwardedHost;
  const interactiveDemoRequest = headerList.get(INTERACTIVE_DEMO_REQUEST_HEADER) === "1";

  return (
    <html lang="he" className={varelaRound.variable} suppressHydrationWarning>
      <body className={`${varelaRound.className} bg-[#FDFBF6] font-sans antialiased`} suppressHydrationWarning>
        <RootProductionBoundary siteHost={siteHost} serverDemoRequest={interactiveDemoRequest}>
          {children}
        </RootProductionBoundary>
      </body>
    </html>
  );
}
