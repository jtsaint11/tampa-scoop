import { proxyApp } from "./lib/proxy.js";

const APEX_HOST = "thetampascoop.com";

function withSecurityHeaders(response) {
  const headers = new Headers(response.headers);
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  if (!headers.has("x-frame-options")) headers.set("x-frame-options", "DENY");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const host = url.hostname.toLowerCase();

  if (host === "www.thetampascoop.com" || host === "tampa-scoop-signup.pages.dev") {
    return Response.redirect(`https://${APEX_HOST}${url.pathname}${url.search}`, 301);
  }

  if (url.pathname === "/directory" || url.pathname.startsWith("/directory/")) {
    return withSecurityHeaders(await proxyApp(context.request, "/directory", "directory"));
  }
  if (url.pathname === "/events" || url.pathname.startsWith("/events/")) {
    return withSecurityHeaders(await proxyApp(context.request, "/events", "events"));
  }

  // Guide and hub URLs on this site use a trailing slash.
  if (
    context.request.method === "GET" &&
    url.pathname !== "/" &&
    !url.pathname.endsWith("/") &&
    !/\.[a-z0-9]+$/i.test(url.pathname) &&
    !url.pathname.startsWith("/api/")
  ) {
    return Response.redirect(`${url.pathname}/${url.search}`, 308);
  }

  const response = await context.next();
  if (response.status !== 404) return withSecurityHeaders(response);

  const notFound = await context.env.ASSETS.fetch(new URL("/404.html", url.origin));
  return withSecurityHeaders(
    new Response(notFound.body, {
      status: 404,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    }),
  );
}
