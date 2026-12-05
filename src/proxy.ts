import { NextResponse, type NextRequest } from "next/server";
import { config as appConfig } from "@/lib/config";

/**
 * Request correlation, baseline security headers and cheap cookie-presence
 * route guards. Query strings are never logged because verification and reset
 * links carry opaque tokens there. Full session validation happens in server
 * components and route handlers via requireUser / requireStaff.
 */
export function proxy(request: NextRequest) {
  const requestId = request.headers.get("x-request-id") || globalThis.crypto.randomUUID();
  const headers = new Headers(request.headers);
  headers.set("x-request-id", requestId);

  const url = new URL(request.url);
  const { pathname } = url;
  const cookie = request.headers.get("cookie") ?? "";
  const hasUser = /(?:^|;\s*)fm_user=/.test(cookie);
  const hasViewAs = /(?:^|;\s*)fm_view_as=/.test(cookie);
  const hasAdmin = /(?:^|;\s*)fm_admin=/.test(cookie);
  const method = request.method.toUpperCase();
  const mutatingApi =
    pathname.startsWith("/api/") && ["POST", "PUT", "PATCH", "DELETE"].includes(method);
  let sameOrigin = false;
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      sameOrigin = new URL(origin).host === url.host;
    } catch {
      sameOrigin = false;
    }
  }

  function decorate(response: NextResponse): NextResponse {
    response.headers.set("x-request-id", requestId);
    response.headers.set("x-content-type-options", "nosniff");
    response.headers.set("referrer-policy", "no-referrer");
    response.headers.set("x-frame-options", "SAMEORIGIN");
    response.headers.set("permissions-policy", "camera=(), microphone=(), geolocation=()");
    if (process.env.NODE_ENV === "production") {
      response.headers.set(
        "strict-transport-security",
        "max-age=31536000; includeSubDomains; preload",
      );
    }
    return response;
  }

  let response: NextResponse;
  if (appConfig.liveMode && mutatingApi && !sameOrigin) {
    // Live deployments require a browser Origin header on state changes. This
    // blocks cross-site writes while leaving same-origin browser flows intact.
    response = NextResponse.json(
      { error: "Cross-site requests are not allowed." },
      { status: 403 },
    );
  } else if (pathname.startsWith("/admin") && pathname !== "/admin/login") {
    response = hasAdmin
      ? NextResponse.next({ request: { headers } })
      : NextResponse.redirect(new URL("/admin/login", url));
  } else {
    const protectedPrefixes = [
      "/dashboard",
      "/account",
      "/investments",
      "/portfolio",
      "/trade",
      "/wallet",
      "/credit",
      "/profile",
      "/verify",
      "/transactions",
      "/referrals",
      "/support",
      "/notifications",
    ];
    const isProtected = protectedPrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    );
    // An active view-as session authenticates the client app even when the
    // staff member does not also carry a separate fm_user cookie.
    if (isProtected && !hasUser && !hasViewAs) {
      const login = new URL("/login", url);
      login.searchParams.set("next", pathname + (url.search || ""));
      response = NextResponse.redirect(login);
    } else {
      response = NextResponse.next({ request: { headers } });
    }
  }

  console.info(
    JSON.stringify({
      ts: new Date().toISOString(),
      level: "info",
      service: "fidelis-markets",
      msg: "http.request",
      context: {
        requestId,
        method: request.method,
        path: pathname,
        ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
        status: response.status,
      },
    }),
  );

  return decorate(response);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)"],
};
