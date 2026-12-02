import { expect, test } from "bun:test";
import { objectPositionFromImageUrl } from "../src/lib/imageFocal";

const signed =
  "https://img.evbuc.com/https%3A%2F%2Fcdn.evbuc.com%2Fimages%2F1191713350%2F1%2Foriginal.jpg?crop=focalpoint&fit=crop&w=940&auto=format%2Ccompress&q=75&sharp=10&fp-x=0.502&fp-y=0.238&s=abc";

test("reads fp-x and fp-y from a signed Eventbrite URL", () => {
  expect(objectPositionFromImageUrl(signed)).toBe("50.2% 23.8%");
});

test("keeps corner and near-edge focal points", () => {
  expect(
    objectPositionFromImageUrl("https://img.evbuc.com/a.jpg?fp-x=0&fp-y=1"),
  ).toBe("0% 100%");
  expect(
    objectPositionFromImageUrl(
      "https://img.evbuc.com/a.jpg?fp-x=0.005&fp-y=0.005",
    ),
  ).toBe("0.5% 0.5%");
});

test("centers when the focal point is missing, partial, or invalid", () => {
  expect(objectPositionFromImageUrl("https://img.evbuc.com/a.jpg?w=940")).toBe(
    "center",
  );
  expect(
    objectPositionFromImageUrl("https://img.evbuc.com/a.jpg?fp-x=0.5"),
  ).toBe("center");
  expect(
    objectPositionFromImageUrl("https://img.evbuc.com/a.jpg?fp-y=0.2"),
  ).toBe("center");
  expect(
    objectPositionFromImageUrl("https://img.evbuc.com/a.jpg?fp-x=1.5&fp-y=0.2"),
  ).toBe("center");
  expect(
    objectPositionFromImageUrl(
      "https://img.evbuc.com/a.jpg?fp-x=nope&fp-y=0.2",
    ),
  ).toBe("center");
  expect(
    objectPositionFromImageUrl(
      "https://img.evbuc.com/a.jpg?fp-x=-0.1&fp-y=0.2",
    ),
  ).toBe("center");
  expect(objectPositionFromImageUrl("not a url")).toBe("center");
  expect(objectPositionFromImageUrl("")).toBe("center");
});
