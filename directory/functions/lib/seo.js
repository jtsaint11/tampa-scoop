/** Shared directory SEO helpers for Pages Functions and unit tests. */

export const APEX = "https://thetampascoop.com";
export const PREFIX = "/directory";
export const DEFAULT_CONVEX_URL = "https://ardent-cuttlefish-812.convex.cloud";

export const HOME_TITLE =
  "Tampa Business Directory | Restaurants, Coffee and Local Pros";
export const HOME_DESCRIPTION =
  "Browse verified Tampa businesses by category: restaurants, coffee shops, HVAC, roofers, plumbers and more. Every listing is checked by The Tampa Scoop.";
export const LIST_TITLE = "List Your Tampa Business | Free Directory Listing";
export const LIST_DESCRIPTION =
  "Add or claim a free Tampa Scoop directory listing. Basic listings are free, checked by a person, and never pay-to-play.";

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function withSlash(pathname) {
  if (!pathname) return "/";
  const clean = pathname.split("?")[0].split("#")[0];
  if (clean === "/") return "/";
  return clean.endsWith("/") ? clean : `${clean}/`;
}

export function stripSlash(pathname) {
  if (!pathname || pathname === "/") return "/";
  return pathname.replace(/\/+$/, "") || "/";
}

/** Canonical public URL on thetampascoop.com, always with a trailing slash. */
export function canonicalUrl(originPath) {
  const path = withSlash(
    originPath === "/"
      ? PREFIX
      : `${PREFIX}${stripSlash(originPath) === "/" ? "" : stripSlash(originPath)}`,
  );
  return `${APEX}${path === `${PREFIX}` ? `${PREFIX}/` : path}`;
}

export function publicPath(originPath) {
  const stripped = stripSlash(originPath);
  if (stripped === "/") return `${PREFIX}/`;
  return `${PREFIX}${stripped}/`;
}

export function parseRoute(pathname) {
  const path = stripSlash(pathname);
  if (path === "/" || path === "") return { kind: "home" };
  if (path === "/list-your-business") return { kind: "list" };
  if (path === "/sitemap.xml") return { kind: "sitemap" };
  const business = path.match(/^\/business\/([^/]+)$/);
  if (business)
    return { kind: "business", slug: decodeURIComponent(business[1]) };
  const category = path.match(/^\/category\/([^/]+)$/);
  if (category)
    return { kind: "category", slug: decodeURIComponent(category[1]) };
  return { kind: "other", path };
}

export function isDocumentPath(pathname) {
  const route = parseRoute(pathname);
  return route.kind !== "other" || !/\.[a-z0-9]+$/i.test(pathname);
}

function categoryBySlug(data, slug) {
  return (data.categories || []).find(c => c.slug === slug) || null;
}

function businessBySlug(data, slug) {
  return (data.businesses || []).find(b => b.slug === slug) || null;
}

export function pageModel(route, data) {
  if (route.kind === "home") {
    const n = (data.businesses || []).length;
    const m = (data.categories || []).length;
    return {
      status: 200,
      title: HOME_TITLE,
      description: HOME_DESCRIPTION,
      canonical: canonicalUrl("/"),
      ogType: "website",
      heading: "Tampa Business Directory",
      body: homeBody(data, n, m),
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: HOME_TITLE,
        url: canonicalUrl("/"),
        description: HOME_DESCRIPTION,
        isPartOf: {
          "@type": "WebSite",
          name: "The Tampa Scoop",
          url: `${APEX}/`,
        },
      },
    };
  }
  if (route.kind === "list") {
    return {
      status: 200,
      title: LIST_TITLE,
      description: LIST_DESCRIPTION,
      canonical: canonicalUrl("/list-your-business"),
      ogType: "website",
      heading: "List your Tampa business",
      body: listBody(),
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: LIST_TITLE,
        url: canonicalUrl("/list-your-business"),
        description: LIST_DESCRIPTION,
        isPartOf: {
          "@type": "WebSite",
          name: "The Tampa Scoop",
          url: `${APEX}/`,
        },
      },
    };
  }
  if (route.kind === "category") {
    const cat = categoryBySlug(data, route.slug);
    if (!cat) return notFoundModel("category");
    const listings = (data.businesses || []).filter(
      b => b.categorySlug === cat.slug,
    );
    const title = `${cat.headline || cat.name} | The Tampa Scoop Directory`;
    const description = `${cat.name} in Tampa, FL: ${listings.length} verified ${listings.length === 1 ? "listing" : "listings"} on The Tampa Scoop directory.`;
    return {
      status: 200,
      title,
      description,
      canonical: canonicalUrl(`/category/${cat.slug}`),
      ogType: "website",
      heading: cat.headline || cat.name,
      body: categoryBody(cat, listings, data.categories || []),
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: title,
        url: canonicalUrl(`/category/${cat.slug}`),
        description,
        isPartOf: {
          "@type": "WebSite",
          name: "The Tampa Scoop",
          url: `${APEX}/`,
        },
      },
    };
  }
  if (route.kind === "business") {
    const biz = businessBySlug(data, route.slug);
    if (!biz) return notFoundModel("business");
    const place = [biz.neighborhood, "Tampa, FL"].filter(Boolean).join(", ");
    const title = `${biz.name} | ${biz.category} in Tampa, FL | The Tampa Scoop`;
    const description = biz.description
      ? `${biz.name} is a ${biz.category.toLowerCase()} listing in ${place}. ${biz.description}`.slice(
          0,
          160,
        )
      : `${biz.name} is listed under ${biz.category} in ${place} on The Tampa Scoop directory.`;
    return {
      status: 200,
      title,
      description,
      canonical: canonicalUrl(`/business/${biz.slug}`),
      ogType: "website",
      heading: biz.name,
      body: businessBody(biz, data),
      jsonLd: businessJsonLd(biz),
    };
  }
  return null;
}

function notFoundModel(kind) {
  const title =
    kind === "category"
      ? "Category not found | Tampa Business Directory"
      : "Listing not found | Tampa Business Directory";
  return {
    status: 404,
    title,
    description:
      "That directory page isn't available. Browse categories and verified Tampa listings instead.",
    canonical: canonicalUrl("/"),
    ogType: "website",
    heading:
      kind === "category"
        ? "Category not found"
        : "This listing isn't available",
    body: `<p>That ${kind === "category" ? "category" : "listing"} isn't in the Tampa directory. <a href="${PREFIX}/">Back to the directory</a>.</p>`,
    jsonLd: null,
    robots: "noindex",
  };
}

function homeBody(data, n, m) {
  const cats = (data.categories || [])
    .map(
      c =>
        `<li><a href="${PREFIX}/category/${escapeHtml(c.slug)}/">${escapeHtml(c.name)}</a> · ${Number(c.count) || 0}</li>`,
    )
    .join("");
  const featured = (data.businesses || [])
    .filter(b => b.featured)
    .slice(0, 8)
    .map(
      b =>
        `<li><a href="${PREFIX}/business/${escapeHtml(b.slug)}/">${escapeHtml(b.name)}</a> · ${escapeHtml(b.category)}</li>`,
    )
    .join("");
  const all = (data.businesses || [])
    .map(
      b =>
        `<li><a href="${PREFIX}/business/${escapeHtml(b.slug)}/">${escapeHtml(b.name)}</a> · ${escapeHtml(b.category)}${b.neighborhood ? ` · ${escapeHtml(b.neighborhood)}` : ""}</li>`,
    )
    .join("");
  return `
    <p>Find trusted local businesses in Tampa, FL. Browse ${n} ${n === 1 ? "business" : "businesses"} across ${m} ${m === 1 ? "category" : "categories"}.</p>
    <p><a href="${PREFIX}/list-your-business/">List your business</a></p>
    <h2>Browse by category</h2>
    <ul>${cats}</ul>
    ${featured ? `<h2>Featured Tampa businesses</h2><ul>${featured}</ul>` : ""}
    <h2>All published listings</h2>
    <ul>${all}</ul>
  `;
}

function listBody() {
  return `
    <p>Basic listings are free. We add businesses after checking them against official sources, so nothing on this directory is pay-to-play or scraped.</p>
    <p><a href="${PREFIX}/">Back to the Tampa directory</a></p>
  `;
}

function categoryBody(cat, listings, categories) {
  const items = listings
    .map(
      b =>
        `<li><a href="${PREFIX}/business/${escapeHtml(b.slug)}/">${escapeHtml(b.name)}</a>${b.neighborhood ? ` · ${escapeHtml(b.neighborhood)}` : ""}${b.description ? ` — ${escapeHtml(b.description)}` : ""}</li>`,
    )
    .join("");
  const others = categories
    .filter(c => c.slug !== cat.slug)
    .slice(0, 8)
    .map(
      c =>
        `<li><a href="${PREFIX}/category/${escapeHtml(c.slug)}/">${escapeHtml(c.name)}</a></li>`,
    )
    .join("");
  return `
    <p><a href="${PREFIX}/">Directory</a> › ${escapeHtml(cat.name)}</p>
    <p>${listings.length} ${listings.length === 1 ? "business" : "businesses"} in Tampa.</p>
    ${items ? `<ul>${items}</ul>` : `<p>No verified ${escapeHtml(cat.name.toLowerCase())} listed yet.</p>`}
    <p><a href="${PREFIX}/list-your-business/">List your business</a></p>
    ${others ? `<h2>More Tampa services</h2><ul>${others}</ul>` : ""}
  `;
}

function businessBody(biz, data) {
  const others = (data.businesses || [])
    .filter(b => b.categorySlug === biz.categorySlug && b.slug !== biz.slug)
    .slice(0, 6)
    .map(
      b =>
        `<li><a href="${PREFIX}/business/${escapeHtml(b.slug)}/">${escapeHtml(b.name)}</a></li>`,
    )
    .join("");
  const rows = [
    biz.category
      ? `<li>Category: <a href="${PREFIX}/category/${escapeHtml(biz.categorySlug)}/">${escapeHtml(biz.category)}</a></li>`
      : "",
    biz.neighborhood
      ? `<li>Neighborhood: ${escapeHtml(biz.neighborhood)}</li>`
      : "",
    biz.phone ? `<li>Phone: ${escapeHtml(biz.phone)}</li>` : "",
    biz.website
      ? `<li>Website: <a href="${escapeHtml(biz.website)}" rel="noopener noreferrer">${escapeHtml(biz.website)}</a></li>`
      : "",
    biz.hours ? `<li>Hours: ${escapeHtml(biz.hours)}</li>` : "",
    biz.services ? `<li>Services: ${escapeHtml(biz.services)}</li>` : "",
    biz.lastVerified
      ? `<li>Last verified: ${escapeHtml(biz.lastVerified)}</li>`
      : "",
  ]
    .filter(Boolean)
    .join("");
  return `
    <p><a href="${PREFIX}/">Directory</a> › <a href="${PREFIX}/category/${escapeHtml(biz.categorySlug)}/">${escapeHtml(biz.category)}</a> › ${escapeHtml(biz.name)}</p>
    ${biz.description ? `<p>${escapeHtml(biz.description)}</p>` : ""}
    <ul>${rows}</ul>
    ${others ? `<h2>Other ${escapeHtml(biz.category)} in Tampa</h2><ul>${others}</ul>` : ""}
  `;
}

function businessJsonLd(biz) {
  const data = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: biz.name,
    url: canonicalUrl(`/business/${biz.slug}`),
    description: biz.description || undefined,
    telephone: biz.phone || undefined,
    image: biz.logoUrl || undefined,
  };
  if (biz.address) {
    data.address = {
      "@type": "PostalAddress",
      streetAddress: biz.address,
      addressLocality: "Tampa",
      addressRegion: "FL",
      postalCode: biz.zip || undefined,
    };
  }
  return data;
}

export function renderSitemap(data) {
  const urls = [
    canonicalUrl("/"),
    canonicalUrl("/list-your-business"),
    ...(data.categories || []).map(c => canonicalUrl(`/category/${c.slug}`)),
    ...(data.businesses || []).map(b => canonicalUrl(`/business/${b.slug}`)),
  ];
  const today = new Date().toISOString().slice(0, 10);
  const body = urls
    .map(
      loc =>
        `  <url><loc>${escapeHtml(loc)}</loc><lastmod>${today}</lastmod></url>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

function upsertTag(html, pattern, replacement) {
  if (pattern.test(html)) return html.replace(pattern, replacement);
  return html.replace("</head>", `${replacement}\n</head>`);
}

export function applySeoToHtml(html, model) {
  let out = html;
  out = upsertTag(
    out,
    /<title>[^<]*<\/title>/i,
    `<title>${escapeHtml(model.title)}</title>`,
  );
  out = upsertTag(
    out,
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${escapeHtml(model.description)}" />`,
  );
  out = upsertTag(
    out,
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${escapeHtml(model.canonical)}" />`,
  );
  const extras = [
    `<meta property="og:type" content="${escapeHtml(model.ogType || "website")}" />`,
    `<meta property="og:site_name" content="The Tampa Scoop" />`,
    `<meta property="og:title" content="${escapeHtml(model.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(model.description)}" />`,
    `<meta property="og:url" content="${escapeHtml(model.canonical)}" />`,
    `<meta property="og:image" content="${APEX}/og.jpg" />`,
    model.robots
      ? `<meta name="robots" content="${escapeHtml(model.robots)}" />`
      : `<meta name="robots" content="index,follow" />`,
    model.jsonLd
      ? `<script type="application/ld+json">${JSON.stringify(model.jsonLd)}</script>`
      : "",
  ]
    .filter(Boolean)
    .join("\n    ");
  if (!/property="og:title"/i.test(out)) {
    out = out.replace("</head>", `    ${extras}\n  </head>`);
  } else {
    out = out.replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${escapeHtml(model.title)}" />`,
    );
    out = out.replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${escapeHtml(model.description)}" />`,
    );
    out = out.replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${escapeHtml(model.canonical)}" />`,
    );
  }
  const crawlable = `<div id="seo-prerender"><h1>${escapeHtml(model.heading)}</h1>${model.body}</div>`;
  if (/<div id="root"><\/div>/.test(out)) {
    out = out.replace(
      '<div id="root"></div>',
      `${crawlable}\n    <div id="root"></div>`,
    );
  } else if (/<div id="root">/.test(out)) {
    out = out.replace(
      /<div id="root">[\s\S]*?<\/div>/,
      `${crawlable}\n    <div id="root"></div>`,
    );
  } else {
    out = out.replace("</body>", `${crawlable}\n  </body>`);
  }
  return out;
}

export async function loadDirectory(convexUrl = DEFAULT_CONVEX_URL) {
  const res = await fetch(`${convexUrl.replace(/\/$/, "")}/api/action`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      path: "directory:getDirectory",
      args: {},
      format: "json",
    }),
  });
  if (!res.ok) throw new Error(`Convex directory HTTP ${res.status}`);
  const payload = await res.json();
  if (payload.status && payload.status !== "success") {
    throw new Error(payload.errorMessage || "Convex directory action failed");
  }
  return payload.value || payload;
}
