// 301 tampa-directory.pages.dev (GET/HEAD, documents only) to https://thetampascoop.com/directory/...
// The Scoop site proxy sends X-Scoop-Proxy: 1 so it can still fetch this origin.
// Do not redirect /assets/* or static files. Do not redirect POST.
const APEX = "https://thetampascoop.com";
const PREFIX = "/directory";

export async function onRequest(context) {
  const req = context.request;
  if (req.headers.get("X-Scoop-Proxy") === "1") return context.next();
  const method = req.method.toUpperCase();
  if (method === "POST") return context.next();
  const url = new URL(req.url);
  if (url.pathname.startsWith("/assets/")) return context.next();
  if (/\.(js|css|png|jpe?g|webp|gif|svg|ico|woff2?|map|webmanifest)$/i.test(url.pathname)) return context.next();
  const rest = url.pathname === "/" ? "/" : url.pathname;
  let destPath;
  if (rest === "/" || rest === "") destPath = PREFIX + "/";
  else if (rest.startsWith(PREFIX + "/") || rest === PREFIX) destPath = rest;
  else destPath = PREFIX + rest;
  if (destPath === PREFIX) destPath = PREFIX + "/";
  const dest = APEX + destPath + url.search;
  return Response.redirect(dest, 301);
}
