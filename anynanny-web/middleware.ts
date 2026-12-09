import { headersForDemoIsolation, isInteractiveDemoPath } from "@/lib/demo/shell-path";
import { createSupabaseMiddlewareClient } from "@/lib/supabase/middleware-client";
import { shouldForwardRootAuthCallback } from "@/lib/auth/root-auth-callback";
import {
  DOMAIN_SEPARATION_ENABLED,
  DOMAIN_SEPARATION_REDIRECT_STATUS,
  classifySiteRequest,
  resolvePublicSiteHost
} from "@/lib/hosts/site-classifier";
import { anynannyNowUserFacingEnabled } from "@/lib/broadcast/now-user-facing";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

function hasSupabaseAuthCookie(request: NextRequest): boolean {
  return request.cookies.getAll().some((cookie) => cookie.name.includes("-auth-token"));
}

function logMiddleware(step: string, pathname: string) {
  console.info("[middleware]", step, pathname);
}

function continueRequest(req: NextRequest, pathname: string) {
  return NextResponse.next({
    request: { headers: headersForDemoIsolation(req.headers, pathname) }
  });
}

export async function middleware(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  logMiddleware("enter", pathname);

  // Auth routes stay outside session refresh. They still cannot carry a demo marker.
  if (pathname === "/auth" || pathname.startsWith("/auth/")) {
    logMiddleware("next-auth", pathname);
    return continueRequest(req, pathname);
  }

  if (DOMAIN_SEPARATION_ENABLED) {
    const decision = classifySiteRequest({
      host: resolvePublicSiteHost({
        host: req.headers.get("host") || req.nextUrl.host,
        forwardedHost: req.headers.get("x-forwarded-host")
      }),
      pathname,
      search: req.nextUrl.search,
      domainSeparationEnabled: DOMAIN_SEPARATION_ENABLED
    });
    if (decision.serving.mode === "redirect-to-www") {
      logMiddleware("redirect-www", pathname);
      return NextResponse.redirect(decision.serving.location, DOMAIN_SEPARATION_REDIRECT_STATUS);
    }
  }

  // Explicit recovery that fell back to Site URL arrives as `/?type=recovery`.
  // Generic signup `/?code=` is not recovery and must not be forwarded here.
  if (shouldForwardRootAuthCallback(pathname, searchParams)) {
    logMiddleware("redirect-recovery", pathname);
    const dest = req.nextUrl.clone();
    dest.pathname = "/auth/reset-password";
    return NextResponse.redirect(dest);
  }

  if (isInteractiveDemoPath(pathname)) {
    logMiddleware("next-interactive-demo", pathname);
    return continueRequest(req, pathname);
  }

  if (
    !anynannyNowUserFacingEnabled() &&
    (pathname === "/parent/broadcast" ||
      pathname.startsWith("/parent/broadcast/") ||
      pathname === "/parent/search/broadcast-radar" ||
      pathname.startsWith("/parent/search/broadcast-radar/"))
  ) {
    logMiddleware("redirect-now-deactivated", pathname);
    const dest = req.nextUrl.clone();
    dest.pathname = "/parent/dashboard";
    dest.search = "";
    return NextResponse.redirect(dest);
  }

  // Anonymous questionnaire. Do not refresh or read an authenticated session.
  if (pathname === "/api/demo/feedback") {
    logMiddleware("next-demo-feedback", pathname);
    return continueRequest(req, pathname);
  }

  if (!hasSupabaseAuthCookie(req)) {
    logMiddleware("next-anonymous", pathname);
    return continueRequest(req, pathname);
  }

  try {
    // `@supabase/ssr` correctly decodes `base64-...` auth cookies (auth-helpers does not).
    // getUser() refreshes session cookies for Server Components. Do not remove it
    // after the supabase-js deadlock fix; the result itself is unused here.
    const { supabase, getResponse } = createSupabaseMiddlewareClient(req);
    logMiddleware("before-getUser", pathname);
    await supabase.auth.getUser();
    logMiddleware("after-getUser", pathname);
    return getResponse();
  } catch {
    // Ignore corrupt/legacy token noise on public pages; continue the request.
    logMiddleware("catch-next", pathname);
    return continueRequest(req, pathname);
  }
}

export const config = {
  matcher: [
    "/((?!_next/|favicon.ico|sw\\.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4)$).*)"
  ]
};
