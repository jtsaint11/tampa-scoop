/* The Tampa Scoop signup forms: first-touch attribution + Cloudflare Turnstile.
   Used by the homepage, guides, 404, and the host bar on /events/ and /directory/.
   Docs: ops/growth/utm-naming.md. Keep this file free of backslashes and template strings
   (it is also safe to inline). */
(function(){
  var SITEKEY = "0x4AAAAAAGvXqxWjgIrsPFHk";
  var UTM_KEYS = ["utm_source","utm_medium","utm_campaign","utm_content"];
  var TOUCH_DAYS = 30;
  var OWN = /(^|[.])thetampascoop[.]com$|(^|[.])tampa-scoop-signup[.]pages[.]dev$/;

  function cleanUtm(v){ return String(v == null ? "" : v).trim().toLowerCase().replace(/[^a-z0-9._-]+/g,"_").replace(/^_+|_+$/g,"").slice(0,64); }

  // First touch: the first visit that arrived with UTMs or from another site. Kept 30 days.
  function readTouch(){
    try { var t = JSON.parse(localStorage.getItem("scoop_touch") || "null"); if (t && t.exp > Date.now()) return t; } catch(e){}
    try { var s = JSON.parse(sessionStorage.getItem("scoop_utm") || "null"); if (s) return s; } catch(e){}
    return null;
  }
  var touch = readTouch();
  if (!touch) {
    var u = {}, any = false, q = new URLSearchParams(location.search);
    UTM_KEYS.forEach(function(k){ var v = cleanUtm(q.get(k)); if (v) { u[k] = v; any = true; } });
    var rh = "";
    try { if (document.referrer) { rh = new URL(document.referrer).hostname.toLowerCase(); if (OWN.test(rh)) rh = ""; } } catch(e){ rh = ""; }
    if (rh) { u.ref = rh; any = true; }
    if (any) {
      u.landing = location.pathname.slice(0,200);
      u.exp = Date.now() + TOUCH_DAYS*86400000;
      touch = u;
      try { localStorage.setItem("scoop_touch", JSON.stringify(u)); } catch(e){}
      try { sessionStorage.setItem("scoop_utm", JSON.stringify(u)); } catch(e){}
    }
  }

  var OK = "You're in. Check your inbox for a welcome email.";
  var q0 = new URLSearchParams(location.search);
  var m0 = document.querySelector(".hero .msg, .box .msg");
  if (m0 && q0.get("subscribed")) { m0.className = "msg ok"; m0.textContent = OK; }
  else if (m0 && q0.get("error")) { m0.className = "msg err"; m0.textContent = "That didn't go through. Check your email and try again."; }

  // Turnstile loads only once someone starts using a form.
  var tsState = 0, tsQueue = [];
  window.scoopTurnstileLoaded = function(){ tsState = 2; tsQueue.splice(0).forEach(function(fn){ fn(); }); };
  function loadTurnstile(){
    if (tsState) return;
    tsState = 1;
    var s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=scoopTurnstileLoaded";
    s.async = true; s.defer = true;
    s.onerror = function(){ tsState = 3; tsQueue.splice(0); document.querySelectorAll("form.signup, form.scoop-host-signup").forEach(function(f){ if (f._pending) { f._pending = 0; done(f, false, "The spam check didn't load. If you use a content blocker, allow challenges.cloudflare.com and try again."); } }); };
    document.head.appendChild(s);
  }
  function msgOf(f){ return f.querySelector(".msg") || f.nextElementSibling; }
  function say(f, cls, text){ var m = msgOf(f); if (m) { m.className = "msg" + (cls ? " " + cls : ""); m.textContent = text; } }
  function busy(f, on){ var b = f.querySelector("button"); if (!b) return; b.disabled = on; b.textContent = on ? "Signing you up..." : "Subscribe free"; }
  function done(f, ok, text){ busy(f, false); say(f, ok ? "ok" : "err", text); }
  function resetToken(f){ f._ts = ""; try { if (window.turnstile && f._tsId != null) window.turnstile.reset(f._tsId); } catch(e){} }

  function arm(f){
    if (f._armed) return;
    f._armed = 1;
    loadTurnstile();
    var box = document.createElement("div");
    box.className = "ts";
    f.appendChild(box);
    var render = function(){
      f._tsId = window.turnstile.render(box, {
        sitekey: SITEKEY, action: "signup", appearance: "interaction-only", size: "flexible", "refresh-expired": "auto",
        callback: function(t){ f._ts = t; if (f._pending) { f._pending = 0; send(f); } },
        "expired-callback": function(){ f._ts = ""; },
        "error-callback": function(){ f._ts = ""; if (f._pending) { f._pending = 0; done(f, false, "We couldn't confirm you're a person. Refresh the page and try again."); } }
      });
    };
    if (tsState === 2) render(); else tsQueue.push(render);
  }

  function send(f){
    var em = f.querySelector("input[type=email]");
    var payload = { email: (em.value || "").trim(), company: f.company ? f.company.value : "", form: f.form ? f.form.value : "top", turnstile: f._ts };
    if (f.page) payload.page = f.page.value;
    if (touch) { UTM_KEYS.forEach(function(k){ if (touch[k]) payload[k] = touch[k]; }); if (touch.ref) payload.ref = touch.ref; if (touch.landing) payload.landing = touch.landing; }
    fetch("/api/subscribe", { method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json" }, body: JSON.stringify(payload) })
      .then(function(r){ return r.json().catch(function(){ return { ok: false }; }); })
      .then(function(d){ if (d.ok) { done(f, true, d.message || OK); f.reset(); } else { done(f, false, d.message || "Something went wrong on our end. Try again in a minute."); } })
      .catch(function(){ done(f, false, "Couldn't reach the server. Check your connection and try again."); })
      .then(function(){ resetToken(f); });
  }

  document.querySelectorAll("form.signup, form.scoop-host-signup").forEach(function(f){
    var em = f.querySelector("input[type=email]");
    ["focusin","pointerdown","touchstart"].forEach(function(ev){ f.addEventListener(ev, function(){ arm(f); }, { passive: true }); });
    f.addEventListener("submit", function(e){
      e.preventDefault();
      var v = (em.value || "").trim();
      if (!/^[^@ ]+@[^@ ]+[.][^@ ]+$/.test(v)) { say(f, "err", "That email doesn't look right. Mind checking it?"); em.focus(); return; }
      arm(f);
      busy(f, true); say(f, "", "");
      if (tsState === 3) { done(f, false, "The spam check didn't load. If you use a content blocker, allow challenges.cloudflare.com and try again."); return; }
      if (f._ts) { send(f); return; }
      f._pending = 1;
      say(f, "", "Checking you're a person...");
      setTimeout(function(){ if (f._pending) { f._pending = 0; done(f, false, "That's taking longer than it should. If a checkbox shows up, tick it, then hit Subscribe again."); } }, 20000);
    });
  });
})();
