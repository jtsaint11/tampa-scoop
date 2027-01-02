const PUBLICATION_ID = "pub_70361159-9f75-498c-a7a5-88cf427f2cf0";
const EMAIL_RE = /^[^@ ]+@[^@ ]+[.][^@ ]+$/;

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

async function readPayload(request) {
  const type = request.headers.get("content-type") || "";
  if (type.includes("application/json")) return { kind: "json", data: await request.json() };
  const form = await request.formData();
  return {
    kind: "form",
    data: {
      email: String(form.get("email") || ""),
      company: String(form.get("company") || ""),
      form: String(form.get("form") || "top"),
      page: String(form.get("page") || "home"),
    },
  };
}

async function verifyTurnstile(secret, token, ip) {
  if (!secret) return true;
  if (!token) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body,
  });
  const data = await res.json();
  return Boolean(data.success);
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === "GET" || request.method === "HEAD") {
    return json(405, { ok: false, message: "Use POST." });
  }
  if (request.method !== "POST") {
    return json(405, { ok: false, message: "Use POST." });
  }

  let payload;
  try {
    payload = await readPayload(request);
  } catch {
    return json(400, { ok: false, message: "That email doesn't look right. Mind checking it?" });
  }

  const email = String(payload.data.email || "").trim();
  const honeypot = String(payload.data.company || "").trim();
  const fail = message => {
    if (payload.kind === "form") {
      const page = String(payload.data.page || "home");
      return Response.redirect(`https://thetampascoop.com/guides/${page}/?error=1`, 303);
    }
    return json(400, { ok: false, message });
  };

  if (honeypot) {
    if (payload.kind === "form") return Response.redirect("https://thetampascoop.com/?subscribed=1", 303);
    return json(200, { ok: true, message: "You're in. Check your inbox for a welcome email." });
  }
  if (!EMAIL_RE.test(email)) return fail("That email doesn't look right. Mind checking it?");

  if (payload.kind === "json") {
    const ok = await verifyTurnstile(env.TURNSTILE_SECRET, payload.data.turnstile, request.headers.get("cf-connecting-ip"));
    if (!ok) return json(400, { ok: false, message: "We couldn't confirm you're a person. Refresh the page and try again." });
  }

  if (!env.BEEHIIV_API_KEY) {
    return json(500, { ok: false, message: "Something went wrong on our end. Try again in a minute." });
  }

  const beehiivBody = {
    email,
    reactivate_existing: true,
    send_welcome_email: true,
    utm_source: payload.data.utm_source || "website",
    utm_medium: payload.data.utm_medium || "organic",
    utm_campaign: payload.data.utm_campaign || payload.data.page || "signup",
    referring_site: payload.data.ref || "https://thetampascoop.com",
  };

  const res = await fetch(`https://api.beehiiv.com/v2/publications/${PUBLICATION_ID}/subscriptions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.BEEHIIV_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(beehiivBody),
  });

  if (!res.ok) {
    return json(502, { ok: false, message: "Something went wrong on our end. Try again in a minute." });
  }

  if (payload.kind === "form") {
    return Response.redirect("https://thetampascoop.com/?subscribed=1", 303);
  }
  return json(200, { ok: true, message: "You're in. Check your inbox for a welcome email." });
}
