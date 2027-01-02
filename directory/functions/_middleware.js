// Directory Pages middleware:
// 1. 301 tampa-directory.pages.dev documents to https://thetampascoop.com/directory/...
//    unless the Scoop site proxy sends X-Scoop-Proxy: 1.
// 2. Serve unique titles, descriptions, canonicals, crawlable HTML, real 404s,
//    and /sitemap.xml for directory routes.

import {
  applySeoToHtml,
  DEFAULT_CONVEX_URL,
  loadDirectory,
  pageModel,
  parseRoute,
  renderSitemap,
  withSlash,
} from "./lib/seo.js";

const APEX = "https://thetampascoop.com";
const PREFIX = "/directory";

let cache = { at: 0, data: null };

async function directoryData(env) {
  const now = Date.now();
  if (cache.data && now - cache.at < 60_000) return cache.data;
  const data = await loadDirectory(env.CONVEX_URL || DEFAULT_CONVEX_URL);
  cache = { at: now, data };
  return data;
}

function isStaticAsset(pathname) {
  if (pathname.startsWith("/assets/")) return true;
  return /\.(js|css|png|jpe?g|webp|gif|svg|ico|woff2?|map|webmanifest)$/i.test(
    pathname,
  );
}

function pagesDevRedirect(request) {
  const url = new URL(request.url);
  const rest = url.pathname === "/" ? "/" : url.pathname;
  let destPath;
  if (rest === "/" || rest === "") destPath = `${PREFIX}/`;
  else if (rest.startsWith(`${PREFIX}/`) || rest === PREFIX) destPath = rest;
  else destPath = `${PREFIX}${rest}`;
  destPath = withSlash(destPath === PREFIX ? `${PREFIX}/` : destPath);
  return Response.redirect(`${APEX}${destPath}${url.search}`, 301);
}

export async function onRequest(context) {
  const req = context.request;
  const url = new URL(req.url);
  const proxied = req.headers.get("X-Scoop-Proxy") === "1";
  const method = req.method.toUpperCase();

  if (!proxied && method !== "POST" && !isStaticAsset(url.pathname)) {
    return pagesDevRedirect(req);
  }

  if (method !== "GET" && method !== "HEAD") return context.next();
  if (isStaticAsset(url.pathname)) return context.next();

  const route = parseRoute(url.pathname);
  if (route.kind === "sitemap") {
    try {
      const data = await directoryData(context.env || {});
      return new Response(renderSitemap(data), {
        status: 200,
        headers: {
          "content-type": "application/xml; charset=utf-8",
          "cache-control": "public, max-age=300",
        },
      });
    } catch (_err) {
      return new Response("Sitemap unavailable", {
        status: 503,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
  }

  // Trailing-slash canonical for directory documents.
  if (
    route.kind !== "other" &&
    url.pathname !== "/" &&
    !url.pathname.endsWith("/")
  ) {
    return Response.redirect(`${withSlash(url.pathname)}${url.search}`, 301);
  }

  if (route.kind === "other") return context.next();

  let data;
  try {
    data = await directoryData(context.env || {});
  } catch (_err) {
    return context.next();
  }

  const model = pageModel(route, data);
  if (!model) return context.next();

  const assetRes = await context.next();
  const contentType = assetRes.headers.get("content-type") || "";
  if (!contentType.includes("text/html")) return assetRes;
  const html = await assetRes.text();
  const body = applySeoToHtml(html, model);
  const headers = new Headers(assetRes.headers);
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("cache-control", "public, max-age=0, must-revalidate");
  if (model.status === 404) headers.set("x-robots-tag", "noindex");
  return new Response(method === "HEAD" ? null : body, {
    status: model.status,
    headers,
  });
}
