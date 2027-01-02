const DIRECTORY_ORIGIN = "https://tampa-directory.pages.dev";
const EVENTS_ORIGIN = "https://tampa-events.pages.dev";
const APEX = "https://thetampascoop.com";

const HOST_STYLE = `<style>
#scoop-host-bar{position:sticky;top:0;z-index:60;background:#0F5C6E;color:#FFF6EA;border-bottom:4px solid #F4A23D;font:650 14px/1.3 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
#scoop-host-bar .in{max-width:1100px;margin:0 auto;padding:8px 16px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 16px}
#scoop-host-bar a{color:#FECD6E;text-decoration:none}
#scoop-host-bar a:hover{color:#fff}
#scoop-host-bar nav{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center}
#scoop-host-bar a.ig{display:inline-flex;align-items:center;line-height:0;color:#FECD6E}
#scoop-host-bar a.ig svg{width:18px;height:18px;display:block}
#scoop-host-bar a.ig:hover,#scoop-host-bar a.ig:focus-visible{color:#fff}
#scoop-host-bar form{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
#scoop-host-bar input[type=email]{padding:7px 10px;border:0;border-radius:8px;font:16px system-ui,sans-serif;min-width:11rem}
#scoop-host-bar button{padding:7px 12px;border:0;border-radius:8px;background:#FECD6E;color:#0B3F4C;font:700 14px system-ui,sans-serif;cursor:pointer}
#scoop-host-bar .hp{position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden}
#scoop-host-bar .msg{font-size:13px;min-height:1em}
#scoop-host-bar .ts{flex:0 0 100%}
[data-testid="scoop-nav"]{top:52px !important}
</style>`;

const CANONICAL_SYNC = `<script>
(function(){
  function sync(){
    var u=location.href.split("#")[0];
    var c=document.querySelector('link[rel="canonical"]'); if(c) c.href=u;
    var og=document.querySelector('meta[property="og:url"]'); if(og) og.setAttribute("content",u);
  }
  var _p=history.pushState, _r=history.replaceState;
  history.pushState=function(){var a=_p.apply(this,arguments);sync();return a};
  history.replaceState=function(){var a=_r.apply(this,arguments);sync();return a};
  window.addEventListener("popstate",sync);
})();
</script>`;

function hostBar(kind) {
  const current = kind === "directory" ? "directory" : "events";
  return `<div id="scoop-host-bar">
  <div class="in">
    <nav aria-label="The Tampa Scoop">
      <a href="/">The Tampa Scoop</a>
      <a href="/guides/">Guides</a>
      <a href="/events/"${current === "events" ? ' aria-current="page"' : ""}>Events</a>
      <a href="/directory/"${current === "directory" ? ' aria-current="page"' : ""}>Directory</a>
      <a class="ig" href="https://www.instagram.com/thetampascoop/" target="_blank" rel="noopener" aria-label="The Tampa Scoop on Instagram"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.4" cy="6.6" r="1.1" fill="currentColor" stroke="none"/></svg></a>
    </nav>
    <form class="scoop-host-signup" action="/api/subscribe" method="post" novalidate>
      <label class="hp" aria-hidden="true">Leave this empty<input type="text" name="company" tabindex="-1" autocomplete="off"></label>
      <input type="hidden" name="form" value="top">
      <input type="hidden" name="page" value="${kind}">
      <input type="email" name="email" placeholder="Your email" aria-label="Your email" autocomplete="email" required>
      <button type="submit">Subscribe free</button>
      <span class="msg" role="status" aria-live="polite"></span>
    </form>
  </div>
</div>
<script src="/js/signup.js?v=20261214b" defer></script>`;
}

function originPath(pathname, prefix) {
  if (pathname === prefix || pathname === `${prefix}/`) return "/";
  return pathname.slice(prefix.length) || "/";
}

function rewriteHtml(html, prefix, publicUrl, kind) {
  let out = html;
  out = out.replace(/(href|src)="\/(assets\/|favicon\.png|apple-touch-icon\.png)/g, `$1="${prefix}/$2`);
  out = out.replaceAll('src="/assets/', `src="${prefix}/assets/`);
  out = out.replaceAll('href="/assets/', `href="${prefix}/assets/`);
  if (!/rel="canonical"/i.test(out)) {
    out = out.replace("</head>", `<link rel="canonical" href="${publicUrl}">\n</head>`);
  }
  if (!/id="scoop-host-bar"/.test(out)) {
    out = out.replace("</head>", `${HOST_STYLE}\n${CANONICAL_SYNC}\n</head>`);
    out = out.replace(/<body([^>]*)>/i, `<body$1>\n${hostBar(kind)}\n`);
  }
  return out;
}

function rewriteJs(js, prefix) {
  if (js.includes(`basename:"${prefix}"`)) return js;
  const needle = ",{children:";
  const idx = js.lastIndexOf(needle);
  if (idx === -1) return js;
  return `${js.slice(0, idx)},{basename:"${prefix}",children:${js.slice(idx + needle.length)}`;
}

export async function proxyApp(request, prefix, kind) {
  const url = new URL(request.url);
  const origin = kind === "directory" ? DIRECTORY_ORIGIN : EVENTS_ORIGIN;
  let path = originPath(url.pathname, prefix);

  // Directory documents use a trailing slash, matching the rest of thetampascoop.com.
  if (
    kind === "directory" &&
    request.method === "GET" &&
    path !== "/" &&
    !path.endsWith("/") &&
    !/\.[a-z0-9]+$/i.test(path) &&
    path !== "/sitemap.xml"
  ) {
    return Response.redirect(`${APEX}${prefix}${path}/${url.search}`, 301);
  }

  const dest = origin + path + url.search;
  const headers = new Headers(request.headers);
  headers.set("X-Scoop-Proxy", "1");
  headers.delete("host");
  const upstream = await fetch(dest, {
    method: request.method,
    headers,
    body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
    redirect: "manual",
  });

  if (upstream.status >= 300 && upstream.status < 400) {
    const location = upstream.headers.get("location") || "";
    const next = location.startsWith("http")
      ? location.replace(origin, `${APEX}${prefix}`).replace(`${APEX}${prefix}//`, `${APEX}${prefix}/`)
      : `${APEX}${prefix}${location.startsWith("/") ? location : `/${location}`}`;
    return Response.redirect(next, upstream.status);
  }

  const contentType = upstream.headers.get("content-type") || "";
  const outHeaders = new Headers(upstream.headers);
  outHeaders.set("x-scoop-proxy", kind);
  outHeaders.set("access-control-allow-origin", "*");
  outHeaders.delete("content-encoding");
  outHeaders.delete("content-length");

  if (contentType.includes("javascript") || path.endsWith(".js")) {
    const js = rewriteJs(await upstream.text(), prefix);
    outHeaders.set("content-type", "application/javascript; charset=utf-8");
    return new Response(js, { status: upstream.status, headers: outHeaders });
  }

  if (contentType.includes("text/html")) {
    const publicUrl = `${APEX}${url.pathname.endsWith("/") || url.pathname === prefix ? url.pathname : `${url.pathname}/`}`;
    const html = rewriteHtml(await upstream.text(), prefix, publicUrl, kind);
    outHeaders.set("content-type", "text/html; charset=utf-8");
    return new Response(html, { status: upstream.status, headers: outHeaders });
  }

  return new Response(upstream.body, { status: upstream.status, headers: outHeaders });
}
