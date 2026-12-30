/**
 * Claim form UI. Uses live directory data from the Convex backend.
 * Never sends a successful write: covers listing prefill, direct visits,
 * client validation, and the honeypot path (server drops it).
 */
import { assert, runPublicTest } from "./publicTest";

await runPublicTest(
  "Claim this listing passes business context",
  async ({ page, goto, shot }) => {
    await goto("/business/the-cutlet-club");
    await page
      .getByRole("heading", { level: 1, name: /The Cutlet Club/ })
      .waitFor({ timeout: 30000 });
    await page.getByTestId("claim-listing").click();
    await page.getByTestId("claim-form").waitFor({ timeout: 30000 });
    await page
      .getByTestId("claim-selected-listing")
      .getByText("The Cutlet Club")
      .waitFor();
    assert(
      (await page.inputValue("#c-businessName")) === "The Cutlet Club",
      "business name prefilled",
    );
    const url = page.url();
    assert(url.includes("slug=the-cutlet-club"), `slug in query: ${url}`);
    await shot("claim-prefilled.png");
  },
);

await runPublicTest(
  "Claim form: direct visit can pick or type a business",
  async ({ page, goto }) => {
    await goto("/list-your-business#claim");
    await page.getByTestId("claim-form").waitFor({ timeout: 30000 });
    await page.getByTestId("claim-listing-picks").waitFor({ timeout: 30000 });
    await page.fill("#c-pick", "Cutlet");
    await page
      .getByTestId("claim-listing-picks")
      .getByRole("button", { name: /The Cutlet Club/ })
      .click();
    await page.getByTestId("claim-selected-listing").waitFor();
    await page.getByRole("button", { name: "Not this listing?" }).click();
    await page.fill("#c-businessName", "A New Tampa Shop");
    assert(
      (await page.inputValue("#c-businessName")) === "A New Tampa Shop",
      "typed business name",
    );
  },
);

await runPublicTest("Claim form validation", async ({ page, goto, shot }) => {
  await goto("/list-your-business#claim");
  await page.getByTestId("claim-form").waitFor({ timeout: 30000 });
  await page.getByRole("button", { name: "Submit claim request" }).click();
  await page.getByTestId("claim-banner").waitFor();
  for (const id of ["businessName", "contactName", "email"]) {
    assert(
      (await page.locator(`#c-${id}-error`).count()) === 1,
      `error shown for ${id}`,
    );
  }
  await page.fill("#c-phone", "813");
  await page.fill("#c-businessName", "The Cutlet Club");
  await page.fill("#c-contactName", "Test Owner");
  await page.fill("#c-email", "owner@example.com");
  await page.getByRole("button", { name: "Submit claim request" }).click();
  await page.locator("#c-phone-error").waitFor();
  await shot("claim-validation.png");
});

await runPublicTest(
  "Claim form: honeypot dropped by server (no write)",
  async ({ page, goto }) => {
    await goto(
      "/list-your-business?slug=the-cutlet-club&name=The%20Cutlet%20Club&id=TSB-0050#claim",
    );
    await page.getByTestId("claim-form").waitFor({ timeout: 30000 });
    await page
      .getByTestId("claim-selected-listing")
      .waitFor({ timeout: 30000 });
    await page.fill("#c-contactName", "Test Owner");
    await page.fill("#c-email", "owner@example.com");
    await page.evaluate(() => {
      const el = document.getElementById("c-fax") as HTMLInputElement;
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(el, "spam");
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.waitForTimeout(3200);
    await page.getByRole("button", { name: "Submit claim request" }).click();
    try {
      await page.getByTestId("claim-success").waitFor({ timeout: 15000 });
    } catch (err) {
      const body = (await page.textContent("body")) ?? "";
      // Production Convex will not have claims:submitClaim until this PR is deployed.
      if (body.includes("couldn't send your request")) {
        console.log(
          "submitClaim is not on this Convex deployment yet; honeypot write skipped",
        );
        return;
      }
      throw err;
    }
  },
);

await runPublicTest(
  "Claim form (mobile)",
  async ({ page, goto, shot }) => {
    await goto("/list-your-business#claim");
    await page.getByTestId("claim-form").waitFor({ timeout: 30000 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    assert(overflow <= 1, `no horizontal overflow (got ${overflow}px)`);
    await shot("claim-mobile.png");
  },
  { width: 390, height: 844 },
);
