/** Unit tests: claim row shape, validation, and failed-write retry (no network). */
import { expect, test } from "bun:test";
import {
  buildClaimRow,
  CLAIM_COLUMNS,
  LIMITS,
  listingUrlFor,
  RELEASE_ON_FAILURE,
} from "../convex/claims";
import { type ClaimInput, validateClaim } from "../convex/lib/directory";
import { guardedWrite } from "../convex/lib/guardedWrite";

const VALID: ClaimInput = {
  businessName: "The Cutlet Club",
  businessId: "TSB-0050",
  listingSlug: "the-cutlet-club",
  contactName: "Alex Owner",
  role: "Owner",
  email: "alex@example.com",
  phone: "(813) 555-0100",
  websiteOrSocial: "https://example.com",
  wantQuoteRequests: true,
  notes: "Please update Saturday hours.",
  sourcePageUrl: "https://thetampascoop.com/directory/list-your-business",
  fax: "",
};

test("validateClaim requires business name, contact name, and a real email", () => {
  expect(validateClaim(VALID)).toEqual({});
  const empty = validateClaim({
    ...VALID,
    businessName: "",
    contactName: "",
    email: "not-an-email",
  });
  expect(empty.businessName).toBeTruthy();
  expect(empty.contactName).toBeTruthy();
  expect(empty.email).toBeTruthy();
});

test("buildClaimRow writes Claim Requests columns and leaves verification blank", () => {
  const row = buildClaimRow(
    VALID,
    {
      name: "The Cutlet Club",
      slug: "the-cutlet-club",
      businessId: "TSB-0050",
    },
    "CLM-20261230-ABC123",
    "2026-12-30 13:45:00",
  );
  expect(row).toHaveLength(CLAIM_COLUMNS.length);
  const rec = Object.fromEntries(CLAIM_COLUMNS.map((h, i) => [h, row[i]]));
  expect(rec["Claim ID"]).toBe("CLM-20261230-ABC123");
  expect(rec["Submitted At"]).toBe("2026-12-30 13:45:00");
  expect(rec["Business Name"]).toBe("The Cutlet Club");
  expect(rec["Business ID"]).toBe("TSB-0050");
  expect(rec["Listing Slug"]).toBe("the-cutlet-club");
  expect(rec["Listing URL"]).toBe(listingUrlFor("the-cutlet-club"));
  expect(rec["Want Quote Requests"]).toBe("TRUE");
  expect(rec.Status).toBe("New");
  expect(rec["Verified By"]).toBe("");
  expect(rec["Verified At"]).toBe("");
});

/** In-memory copy of checkAndRecordRate / releaseRate semantics. */
function fakeRateStore() {
  const log: { id: number; kind: string; keyHash: string; at: number }[] = [];
  let next = 1;
  return {
    log,
    reserve: async (keys: { kind: string; keyHash: string }[]) => {
      const now = Date.now();
      for (const { kind, keyHash } of keys) {
        const limit = LIMITS[kind as keyof typeof LIMITS];
        const n = log.filter(
          e =>
            e.kind === kind &&
            e.keyHash === keyHash &&
            e.at > now - limit.windowMs,
        ).length;
        if (n >= limit.max)
          return { blocked: kind, releaseIds: [] as number[] };
      }
      const releaseIds: number[] = [];
      for (const { kind, keyHash } of keys) {
        const id = next++;
        log.push({ id, kind, keyHash, at: now });
        if (RELEASE_ON_FAILURE.has(kind)) releaseIds.push(id);
      }
      return { blocked: null, releaseIds };
    },
    release: async (ids: number[]) => {
      for (const id of ids) {
        const i = log.findIndex(e => e.id === id);
        if (i >= 0) log.splice(i, 1);
      }
    },
  };
}

const KEYS = [
  { kind: "duplicate:v2", keyHash: "me@example.com|the-cutlet-club" },
  { kind: "client:v2", keyHash: "browser" },
  { kind: "email:v2", keyHash: "me@example.com" },
  { kind: "global:v2", keyHash: "all" },
];

test("first claim write fails, retry succeeds (not blocked as duplicate)", async () => {
  const store = fakeRateStore();
  let attempts = 0;
  const write = async () => {
    attempts++;
    if (attempts === 1) throw new Error("needs_approval");
    return 4;
  };
  const first = await guardedWrite({
    reserve: () => store.reserve(KEYS),
    release: store.release,
    write,
  });
  expect(first.kind).toBe("failed");
  expect(store.log.map(e => e.kind)).toEqual(["global:v2"]);
  const retry = await guardedWrite({
    reserve: () => store.reserve(KEYS),
    release: store.release,
    write,
  });
  expect(retry).toEqual({ kind: "ok", value: 4 });
  const again = await guardedWrite({
    reserve: () => store.reserve(KEYS),
    release: store.release,
    write,
  });
  expect(again).toEqual({ kind: "blocked", by: "duplicate:v2" });
});
