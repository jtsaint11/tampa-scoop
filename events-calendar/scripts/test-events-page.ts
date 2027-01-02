/** Events page: live read from the Events tab (via the tool gateway), empty state, filters, guides. */
import { assert, runPublicTest } from "./publicTest";

await runPublicTest(
  "Events page (desktop)",
  async ({ page, goto, shot, errors }) => {
    await goto("/");
    // Count line comes from the real Convex action -> Google Sheets read.
    await page
      .getByTestId("event-count")
      .getByText(/upcoming event/)
      .waitFor({ timeout: 30000 });
    const countText =
      (await page.getByTestId("event-count").textContent()) ?? "";
    console.log("count line:", countText);
    const n = Number(countText.match(/(\d+) upcoming/)?.[1] ?? NaN);
    assert(!Number.isNaN(n), "headline shows a numeric live count");
    assert(
      (await page.getByTestId("load-error").count()) === 0,
      "no load error",
    );

    if (n === 0) {
      await page.getByTestId("empty-calendar").waitFor();
      assert(
        (await page.getByTestId("event-card").count()) === 0,
        "no invented events",
      );
    } else {
      assert(
        (await page.getByTestId("event-card").count()) > 0,
        "cards rendered",
      );
      const cardText =
        (await page.getByTestId("event-card").first().textContent()) ?? "";
      assert(
        !/\d{1,5}\s+\S+\s+(Ave|Avenue|St|Street|Blvd|Dr|Drive|Rd|Hwy)\b/i.test(
          cardText,
        ),
        "event cards do not show a street address",
      );
    }
    assert(
      await page.getByTestId("submit-cta").first().isVisible(),
      "submit CTA visible above the fold",
    );
    assert(
      (await page.getByTestId("submit-cta").first().textContent())?.includes(
        "Submit an event",
      ),
      "submit CTA label is Submit an event",
    );
    assert(
      (await page.getByTestId("signup-banner").count()) === 0,
      "hero has no extra signup banner",
    );
    assert(
      (await page.getByTestId("footer-signup-banner").count()) === 1,
      "footer keeps the signup banner",
    );
    const subscribe = page.getByTestId("subscribe-button").first();
    assert(await subscribe.isVisible(), "subscribe button is visible");
    assert(
      ((await subscribe.textContent()) ?? "").trim() === "Subscribe free",
      "subscribe label is Subscribe free",
    );
    assert(
      (await subscribe.getAttribute("href")) ===
        "https://thetampascoop.com/#signup",
      "subscribe goes to thetampascoop.com signup",
    );

    // Filters update the URL and survive reload.
    await page.getByRole("button", { name: "This weekend" }).click();
    await page.getByRole("button", { name: "Live Music" }).click();
    await page.getByTestId("neighborhood-select").selectOption("Ybor City");
    await page.getByRole("button", { name: /Free only/ }).click();
    await page.getByRole("searchbox").fill("jazz");
    await page.waitForTimeout(300);
    const url = new URL(page.url());
    assert(url.searchParams.get("date") === "weekend", "date filter in URL");
    assert(
      url.searchParams.get("category") === "Live Music",
      "category in URL",
    );
    assert(
      url.searchParams.get("neighborhood") === "Ybor City",
      "neighborhood in URL",
    );
    assert(url.searchParams.get("free") === "1", "free in URL");
    assert(url.searchParams.get("q") === "jazz", "search in URL");
    await page.getByRole("button", { name: "Clear filters" }).first().click();
    await page.waitForTimeout(300);
    assert(new URL(page.url()).search === "", "clear filters resets URL");

    // Guides section links into filtered views.
    await page.locator("#guides").scrollIntoViewIfNeeded();
    assert((await page.locator("#guides a").count()) === 6, "6 guide cards");
    const yborBlurb =
      (await page
        .getByRole("link", { name: /Ybor City nights/ })
        .textContent()) ?? "";
    assert(
      yborBlurb.includes("Ybor City"),
      "Ybor guide names the neighborhood",
    );
    assert(
      !/7th Avenue|7th Ave/i.test(yborBlurb),
      "Ybor guide does not use a street name as the location",
    );
    await page.getByRole("link", { name: /Live music in Tampa/ }).click();
    await page.waitForTimeout(400);
    assert(
      new URL(page.url()).searchParams.get("category") === "Live Music",
      "guide applies filter",
    );
    await goto("/");
    await page
      .getByTestId("event-count")
      .getByText(/upcoming event/)
      .waitFor({ timeout: 30000 });
    await shot("events-desktop.png");

    // Submit entry point navigates to the form.
    await page.getByTestId("submit-cta").first().click();
    await page
      .getByRole("heading", { name: "Submit Your Tampa Event" })
      .waitFor();

    // A real listing shows venue and neighborhood, never a street address.
    await goto("/");
    await page
      .getByTestId("event-count")
      .getByText(/upcoming event/)
      .waitFor({ timeout: 30000 });
    if (await page.getByTestId("event-card").count()) {
      await page.getByTestId("event-card").first().click();
      await page
        .getByText("Where", { exact: true })
        .waitFor({ timeout: 30000 });
      const where = (await page.locator("aside").textContent()) ?? "";
      assert(
        !/\d{1,5}\s+\S+\s+(Ave|Avenue|St|Street|Blvd|Dr|Drive|Rd|Hwy)\b/i.test(
          where,
        ),
        "event detail Where section does not show a street address",
      );
      const maps = page.locator('aside a[href*="google.com/maps"]');
      if (await maps.count()) {
        const mapsText = (await maps.first().textContent()) ?? "";
        assert(
          !/\d{1,5}\s+\S+\s+(Ave|Avenue|St|Street|Blvd|Dr|Drive|Rd|Hwy)\b/i.test(
            mapsText,
          ),
          "maps link text is a venue or neighborhood name",
        );
      }
    }

    // Unknown event key shows a friendly not-found, never a fake event.
    await goto("/events/does-not-exist");
    await page.getByTestId("event-not-found").waitFor({ timeout: 30000 });

    const real = errors.filter(e => !/favicon|ERR_BLOCKED/.test(e));
    assert(real.length === 0, `no console errors: ${real.join(" | ")}`);
  },
);

await runPublicTest(
  "Events page (mobile)",
  async ({ page, goto, shot }) => {
    await goto("/");
    await page
      .getByTestId("event-count")
      .getByText(/upcoming event/)
      .waitFor({ timeout: 30000 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    assert(
      overflow <= 1,
      `no horizontal page overflow on mobile (got ${overflow}px)`,
    );

    // Standalone preview / old host: keep the existing scoop-nav fallback.
    assert(
      await page.getByTestId("scoop-nav").isVisible(),
      "standalone fallback header is present",
    );
    assert(
      (await page.getByTestId("scoop-section-nav").count()) === 0,
      "section strip is unused in standalone mode",
    );
    assert(
      await page.getByRole("button", { name: "Open menu" }).isVisible(),
      "standalone mobile header has a menu button",
    );
    const mobileSubscribe = page
      .locator('[data-testid="subscribe-button"]:visible')
      .first();
    assert(
      await mobileSubscribe.isVisible(),
      "standalone mobile header has Subscribe free",
    );
    assert(
      ((await mobileSubscribe.textContent()) ?? "").trim() === "Subscribe free",
      "mobile subscribe label is Subscribe free",
    );
    await page.getByRole("button", { name: "Open menu" }).click();
    assert(
      await page.getByRole("navigation", { name: "Mobile" }).isVisible(),
      "mobile menu opens",
    );
    await page.getByRole("button", { name: "Close menu" }).click();

    // Unified host owns the global bar; the app drops its duplicate chrome.
    await page.evaluate(() => {
      document.body.dataset.scoopHost = "unified";
    });
    await page.getByTestId("scoop-section-nav").waitFor({ state: "attached" });
    assert(
      (await page.getByTestId("scoop-nav").count()) === 0,
      "unified mode removes the fallback header",
    );
    assert(
      (await page.getByRole("button", { name: "Open menu" }).count()) === 0,
      "unified mode removes the hamburger",
    );
    assert(
      !(await page.getByTestId("scoop-section-nav").isVisible()),
      "section strip stays hidden below 900px",
    );
    const unifiedOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    assert(
      unifiedOverflow <= 1,
      `no horizontal page overflow in unified mobile (got ${unifiedOverflow}px)`,
    );
    await shot("events-mobile.png");
  },
  { width: 390, height: 844 },
);

await runPublicTest(
  "Events page (unified desktop nav)",
  async ({ page, goto }) => {
    await page.addInitScript(() => {
      const apply = () => {
        if (document.body) document.body.dataset.scoopHost = "unified";
      };
      apply();
      document.addEventListener("DOMContentLoaded", apply);
    });
    await goto("/");
    await page
      .getByTestId("event-count")
      .getByText(/upcoming event/)
      .waitFor({ timeout: 30000 });
    const sectionNav = page.getByTestId("scoop-section-nav");
    await sectionNav.waitFor();
    assert(
      (await page.getByTestId("scoop-nav").count()) === 0,
      "unified desktop removes fallback scoop-nav",
    );
    assert(
      await sectionNav.isVisible(),
      "cream section strip is visible at desktop width",
    );
    assert(
      (await sectionNav.getAttribute("aria-label")) === "Events",
      "section strip is labeled Events",
    );
    assert(
      (await sectionNav
        .getByRole("link", { name: "Calendar" })
        .getAttribute("aria-current")) === "page",
      "Calendar is current on the events home",
    );
    await sectionNav.getByRole("link", { name: "This weekend" }).click();
    await page.waitForTimeout(300);
    assert(
      new URL(page.url()).searchParams.get("date") === "weekend",
      "This weekend uses the weekend date filter",
    );
    assert(
      (await sectionNav
        .getByRole("link", { name: "This weekend" })
        .getAttribute("aria-current")) === "page",
      "This weekend is current when filtered",
    );
    assert(
      (await sectionNav
        .getByRole("link", { name: "Local directory" })
        .getAttribute("href")) === "/directory/",
      "Local directory points at /directory/",
    );
    await sectionNav.getByRole("link", { name: "Submit an event" }).click();
    await page
      .getByRole("heading", { name: "Submit Your Tampa Event" })
      .waitFor();
    assert(
      (await page
        .getByTestId("scoop-section-nav")
        .getByRole("link", { name: "Submit an event" })
        .getAttribute("aria-current")) === "page",
      "Submit an event is current on the form",
    );
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    assert(
      overflow <= 1,
      `no horizontal page overflow on unified desktop (got ${overflow}px)`,
    );
  },
);
