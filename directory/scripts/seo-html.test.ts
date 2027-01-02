import { describe, expect, test } from "bun:test";
import {
  applySeoToHtml,
  canonicalUrl,
  HOME_TITLE,
  LIST_TITLE,
  pageModel,
  parseRoute,
  renderSitemap,
} from "../functions/lib/seo.js";

const data = {
  categories: [
    {
      name: "Restaurants",
      slug: "restaurants",
      headline: "Best Restaurants in Tampa, FL",
      count: 1,
    },
    {
      name: "Coffee Shops",
      slug: "coffee-shops",
      headline: "Best Coffee Shops in Tampa, FL",
      count: 1,
    },
  ],
  businesses: [
    {
      slug: "the-cutlet-club",
      name: "The Cutlet Club",
      category: "Restaurants",
      categorySlug: "restaurants",
      neighborhood: "Other Tampa",
      description: "Italian-American chicken cutlet heroes, curbside pickup",
      address: "10422 N Dale Mabry Hwy, Tampa, FL 33618",
      phone: "(813) 733-7580",
      website: "https://thecutletclub.com",
      zip: "33618",
      hours: "Thu-Sun 5-9pm",
      featured: false,
    },
  ],
};

describe("directory SEO helpers", () => {
  test("canonical URLs use a trailing slash", () => {
    expect(canonicalUrl("/")).toBe("https://thetampascoop.com/directory/");
    expect(canonicalUrl("/list-your-business")).toBe(
      "https://thetampascoop.com/directory/list-your-business/",
    );
    expect(canonicalUrl("/business/the-cutlet-club")).toBe(
      "https://thetampascoop.com/directory/business/the-cutlet-club/",
    );
  });

  test("home and list pages have distinct titles", () => {
    const home = pageModel(parseRoute("/"), data);
    const list = pageModel(parseRoute("/list-your-business"), data);
    expect(home?.title).toBe(HOME_TITLE);
    expect(list?.title).toBe(LIST_TITLE);
    expect(home?.title).not.toBe(list?.title);
    expect(home?.body).toContain('href="/directory/category/restaurants/"');
    expect(home?.body).toContain('href="/directory/business/the-cutlet-club/"');
  });

  test("unknown slugs are 404 models", () => {
    expect(
      pageModel(parseRoute("/business/does-not-exist-xyz"), data)?.status,
    ).toBe(404);
    expect(
      pageModel(parseRoute("/category/does-not-exist-xyz"), data)?.status,
    ).toBe(404);
  });

  test("sitemap lists home, list, categories and businesses", () => {
    const xml = renderSitemap(data);
    expect(xml).toContain("<urlset");
    expect(xml).toContain("https://thetampascoop.com/directory/</loc>");
    expect(xml).toContain(
      "https://thetampascoop.com/directory/list-your-business/</loc>",
    );
    expect(xml).toContain(
      "https://thetampascoop.com/directory/category/coffee-shops/</loc>",
    );
    expect(xml).toContain(
      "https://thetampascoop.com/directory/business/the-cutlet-club/</loc>",
    );
  });

  test("applySeoToHtml writes unique metadata and crawlable links", () => {
    const html = `<!doctype html><html><head><title>Tampa Business Directory</title><meta name="description" content="generic" /></head><body><div id="root"></div></body></html>`;
    const model = pageModel(parseRoute("/business/the-cutlet-club"), data)!;
    const out = applySeoToHtml(html, model);
    expect(out).toContain(
      "<title>The Cutlet Club | Restaurants in Tampa, FL | The Tampa Scoop</title>",
    );
    expect(out).toContain(
      'rel="canonical" href="https://thetampascoop.com/directory/business/the-cutlet-club/"',
    );
    expect(out).toContain('href="/directory/category/restaurants/"');
    expect(out).toContain("The Cutlet Club");
  });
});
