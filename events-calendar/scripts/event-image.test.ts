/** Focal-point parser for Eventbrite cover URLs (no network). */
import { expect, test } from "bun:test";
import { objectPositionFromImageUrl } from "../src/lib/eventImage";

const cover = (query: string) =>
  `https://img.evbuc.com/https%3A%2F%2Fcdn.evbuc.com%2Fimages%2F1%2Foriginal.jpg?${query}`;

test("reads fp-x and fp-y as object-position percentages", () => {
  expect(
    objectPositionFromImageUrl(
      cover("crop=focalpoint&w=940&fp-x=0.502&fp-y=0.238&s=abc"),
    ),
  ).toBe("50.2% 23.8%");
  expect(
    objectPositionFromImageUrl(
      cover("fp-x=0.481060606061&fp-y=0.535447761194"),
    ),
  ).toBe("48.11% 53.54%");
  expect(objectPositionFromImageUrl(cover("fp-x=0&fp-y=1"))).toBe("0% 100%");
  expect(objectPositionFromImageUrl(cover("fp-x=1.0&fp-y=0.0"))).toBe(
    "100% 0%",
  );
  expect(objectPositionFromImageUrl(cover("fp-x=%200.5%20&fp-y=.25"))).toBe(
    "50% 25%",
  );
});

test("centers when the focal point is missing or unusable", () => {
  expect(objectPositionFromImageUrl(cover("w=940&s=abc"))).toBe("center");
  expect(objectPositionFromImageUrl(cover("fp-x=0.5"))).toBe("center");
  expect(objectPositionFromImageUrl(cover("fp-y=0.4"))).toBe("center");
  expect(objectPositionFromImageUrl(cover("fp-x=1.2&fp-y=0.5"))).toBe("center");
  expect(objectPositionFromImageUrl(cover("fp-x=-0.1&fp-y=0.5"))).toBe(
    "center",
  );
  expect(objectPositionFromImageUrl(cover("fp-x=foo&fp-y=0.5"))).toBe("center");
  expect(objectPositionFromImageUrl(cover("fp-x=50%&fp-y=50%"))).toBe("center");
  expect(objectPositionFromImageUrl("not a url")).toBe("center");
  expect(objectPositionFromImageUrl("")).toBe("center");
  expect(
    objectPositionFromImageUrl("https://img.evbuc.com/x#fp-x=0.2&fp-y=0.2"),
  ).toBe("center");
});
