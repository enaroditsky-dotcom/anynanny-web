"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AuthProvider } from "@/components/auth-provider";
import { AppShellGate } from "@/components/app-shell-gate";
import { ServiceWorkerRegister } from "@/components/push/service-worker-register";
import { shouldIsolateInteractiveDemo } from "@/lib/demo/shell-path";

/**
 * The root layout cannot drop providers with a nested layout: ancestors stay
 * mounted. This boundary skips them only while the URL is the interactive demo.
 * Every other path keeps the production shell, including client navigations.
 */
export function RootProductionBoundary({
  children,
  siteHost,
  serverDemoRequest
}: {
  children: ReactNode;
  siteHost: string;
  serverDemoRequest: boolean;
}) {
  const pathname = usePathname();
  const demo = shouldIsolateInteractiveDemo(pathname, serverDemoRequest);
  if (demo) return children;

  return (
    <>
      <ServiceWorkerRegister />
      <AuthProvider>
        <AppShellGate siteHost={siteHost}>{children}</AppShellGate>
      </AuthProvider>
    </>
  );
}
