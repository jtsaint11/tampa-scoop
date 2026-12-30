import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action, internalMutation } from "./_generated/server";
import { loadDirectory } from "./directory";
import {
  type ClaimInput,
  nowInTampa,
  type PublicBusiness,
  todayInTampa,
  validateClaim,
} from "./lib/directory";
import {
  type GuardedResult,
  guardedWrite,
  type Reservation,
} from "./lib/guardedWrite";
import { addRows, CLAIMS_TAB, GatewayError } from "./sheetsGateway";

// ---- Spam protection settings -------------------------------------------
const HOUR = 60 * 60 * 1000;
export const LIMITS = {
  "client:v2": { max: 3, windowMs: HOUR }, // per browser
  "email:v2": { max: 5, windowMs: 24 * HOUR }, // per requester email
  "global:v2": { max: 40, windowMs: HOUR }, // whole site (kept even when a write fails)
  "duplicate:v2": { max: 1, windowMs: 24 * HOUR }, // same email + listing
} as const;
/** Records removed again when the sheet write fails. */
export const RELEASE_ON_FAILURE = new Set<string>([
  "client:v2",
  "email:v2",
  "duplicate:v2",
]);
const MIN_FILL_MS = 3000; // humans take longer than 3s to fill this form
const LISTING_ORIGIN = "https://thetampascoop.com/directory";

/** Neutralise spreadsheet formula injection (values are USER_ENTERED). */
export function safeText(s: string): string {
  const t = s.replace(/\r\n?/g, "\n").trim();
  return /^[=+\-@\t]/.test(t) ? `'${t}` : t;
}

/** Column order of the Claim Requests sheet. */
export const CLAIM_COLUMNS = [
  "Claim ID",
  "Submitted At",
  "Business Name",
  "Business ID",
  "Listing Slug",
  "Listing URL",
  "Contact Name",
  "Role",
  "Email",
  "Phone",
  "Website or Social",
  "Want Quote Requests",
  "Updates or Notes",
  "Status",
  "Verified By",
  "Verified At",
  "Source Page URL",
] as const;

export function listingUrlFor(slug: string): string {
  const clean = slug.trim();
  return clean ? `${LISTING_ORIGIN}/business/${clean}` : "";
}

/**
 * Builds the cell values for one Claim Requests row.
 * Status is always New; Verified By / Verified At stay blank for Justin.
 */
export function buildClaimRow(
  c: ClaimInput,
  listing: Pick<PublicBusiness, "name" | "slug" | "businessId"> | null,
  claimId: string,
  submittedAt: string,
): string[] {
  const slug = listing?.slug || c.listingSlug.trim();
  const name = listing?.name || c.businessName.trim();
  const businessId = listing?.businessId || c.businessId.trim();
  const hasPhone = Boolean(c.phone.trim());
  return [
    claimId, // Claim ID
    submittedAt, // Submitted At (America/New_York, same as Quote Requests)
    safeText(name), // Business Name
    safeText(businessId), // Business ID
    safeText(slug), // Listing Slug
    listingUrlFor(slug), // Listing URL
    safeText(c.contactName), // Contact Name
    safeText(c.role), // Role
    c.email.trim(), // Email
    hasPhone ? `'${c.phone.trim()}` : "", // Phone (kept as text)
    safeText(c.websiteOrSocial), // Website or Social
    c.wantQuoteRequests ? "TRUE" : "FALSE", // Want Quote Requests
    safeText(c.notes).slice(0, 1000), // Updates or Notes
    "New", // Status
    "", // Verified By
    "", // Verified At
    /^https:\/\/\S+$/.test(c.sourcePageUrl)
      ? c.sourcePageUrl.slice(0, 300)
      : "", // Source Page URL
  ];
}

async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(s),
  );
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Atomically checks every rate limit and, if all pass, records the attempt.
 * Returns the ids of the records to delete if the sheet write then fails.
 */
export const checkAndRecordRate = internalMutation({
  args: { keys: v.array(v.object({ kind: v.string(), keyHash: v.string() })) },
  returns: v.object({
    blocked: v.union(v.null(), v.string()),
    releaseIds: v.array(v.id("claimLog")),
  }),
  handler: async (ctx, { keys }) => {
    const now = Date.now();
    for (const { kind, keyHash } of keys) {
      const limit = LIMITS[kind as keyof typeof LIMITS];
      if (!limit) continue;
      const recent = await ctx.db
        .query("claimLog")
        .withIndex("by_kind_key_at", q =>
          q
            .eq("kind", kind)
            .eq("keyHash", keyHash)
            .gt("at", now - limit.windowMs),
        )
        .take(limit.max);
      if (recent.length >= limit.max) return { blocked: kind, releaseIds: [] };
    }
    const releaseIds: Id<"claimLog">[] = [];
    for (const { kind, keyHash } of keys) {
      const id = await ctx.db.insert("claimLog", { kind, keyHash, at: now });
      if (RELEASE_ON_FAILURE.has(kind)) releaseIds.push(id);
    }
    const old = await ctx.db
      .query("claimLog")
      .withIndex("by_kind_key_at")
      .take(200);
    for (const doc of old) {
      if (doc.at < now - 2 * 24 * HOUR || !(doc.kind in LIMITS))
        await ctx.db.delete(doc._id);
    }
    return { blocked: null, releaseIds };
  },
});

/** Deletes the records of an attempt whose sheet write failed. */
export const releaseRate = internalMutation({
  args: { ids: v.array(v.id("claimLog")) },
  returns: v.null(),
  handler: async (ctx, { ids }) => {
    for (const id of ids) {
      if (await ctx.db.get(id)) await ctx.db.delete(id);
    }
    return null;
  },
});

const failure = v.object({
  ok: v.literal(false),
  reason: v.union(
    v.literal("invalid"),
    v.literal("rate_limited"),
    v.literal("duplicate"),
    v.literal("unavailable"),
  ),
  message: v.string(),
  fieldErrors: v.record(v.string(), v.string()),
});

function matchListing(
  businesses: PublicBusiness[],
  input: Pick<ClaimInput, "listingSlug" | "businessId" | "businessName">,
): PublicBusiness | null {
  const slug = input.listingSlug.trim();
  if (slug) {
    const bySlug = businesses.find(b => b.slug === slug);
    if (bySlug) return bySlug;
  }
  const id = input.businessId.trim();
  if (id) {
    const byId = businesses.find(b => b.businessId === id);
    if (byId) return byId;
  }
  const name = input.businessName.trim().toLowerCase();
  if (!name) return null;
  const byName = businesses.filter(b => b.name.toLowerCase() === name);
  return byName.length === 1 ? byName[0] : null;
}

/**
 * PUBLIC (anonymous) write: appends one row to the Claim Requests tab.
 * Nothing else in the workbook is touched. Justin verifies by hand, then
 * ticks Claimed on the Businesses sheet.
 */
export const submitClaim = action({
  args: {
    businessName: v.string(),
    businessId: v.string(),
    listingSlug: v.string(),
    contactName: v.string(),
    role: v.string(),
    email: v.string(),
    phone: v.string(),
    websiteOrSocial: v.string(),
    wantQuoteRequests: v.boolean(),
    notes: v.string(),
    sourcePageUrl: v.string(),
    fax: v.string(), // honeypot: must be empty
    elapsedMs: v.number(),
    clientId: v.string(),
  },
  returns: v.union(
    v.object({ ok: v.literal(true), claimId: v.string() }),
    failure,
  ),
  handler: async (ctx, input) => {
    const today = todayInTampa();
    const fakeId = `CLM-${today.replace(/-/g, "")}-${Date.now().toString(36).slice(-6).toUpperCase()}`;
    if (input.fax.trim() !== "" || input.elapsedMs < MIN_FILL_MS) {
      console.warn("Claim request dropped by spam trap");
      return { ok: true as const, claimId: fakeId };
    }

    const fieldErrors = validateClaim(input);
    if (Object.keys(fieldErrors).length > 0) {
      return {
        ok: false as const,
        reason: "invalid" as const,
        message: "Please fix the highlighted fields.",
        fieldErrors,
      };
    }

    let listing: PublicBusiness | null = null;
    try {
      const { data } = await loadDirectory(ctx);
      listing = matchListing(data.businesses, input);
    } catch {
      // Directory lookup is best-effort: still log the claim for manual review.
      listing = null;
    }

    const email = input.email.trim().toLowerCase();
    const listingKey =
      listing?.slug ||
      input.listingSlug.trim() ||
      input.businessName.trim().toLowerCase();
    const keys = [
      {
        kind: "duplicate:v2",
        keyHash: await sha256(`${email}|${listingKey}`),
      },
      {
        kind: "client:v2",
        keyHash: await sha256(input.clientId.slice(0, 64) || "none"),
      },
      { kind: "email:v2", keyHash: await sha256(email) },
      { kind: "global:v2", keyHash: "all" },
    ];
    const claimId = `CLM-${today.replace(/-/g, "")}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const values = buildClaimRow(input, listing, claimId, nowInTampa());

    const result: GuardedResult<number> = await guardedWrite<
      number,
      Id<"claimLog">
    >({
      reserve: (): Promise<Reservation<Id<"claimLog">>> =>
        ctx.runMutation(internal.claims.checkAndRecordRate, { keys }),
      release: async ids => {
        await ctx.runMutation(internal.claims.releaseRate, { ids });
      },
      write: async (): Promise<number> => {
        const record: Record<string, string> = {};
        CLAIM_COLUMNS.forEach((h, i) => {
          record[h] = values[i] ?? "";
        });
        const [created] = await addRows(CLAIMS_TAB, [record]);
        const row = created?.rowNumber ?? 0;
        return row;
      },
    });

    if (result.kind === "blocked") {
      if (result.by === "duplicate:v2") {
        return {
          ok: false as const,
          reason: "duplicate" as const,
          message:
            "We already have a claim request from you for this listing today. No need to send it again.",
          fieldErrors: {},
        };
      }
      return {
        ok: false as const,
        reason: "rate_limited" as const,
        message:
          "Too many requests in a short time. Please try again in an hour.",
        fieldErrors: {},
      };
    }
    if (result.kind === "ok") {
      console.log(`Claim request ${claimId} written to row ${result.value}`);
      return { ok: true as const, claimId };
    }
    const e = result.error;
    console.error("Claim request write failed", claimId, e);
    return {
      ok: false as const,
      reason: "unavailable" as const,
      message:
        e instanceof GatewayError && e.code === "needs_approval"
          ? "Claim requests are paused while we finish setting up. Please try again later."
          : "We couldn't send your request right now. Please try again in a few minutes.",
      fieldErrors: {},
    };
  },
});
