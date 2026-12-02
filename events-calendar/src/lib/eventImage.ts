/**
 * CSS object-position from an Eventbrite cover URL.
 * fp-x and fp-y are each 0–1. Both must parse; otherwise the image is centered.
 * The stored URL is never rewritten — signed img.evbuc.com links 403 if changed.
 */
export function objectPositionFromImageUrl(url: string): string {
  try {
    const params = new URL(url).searchParams;
    const x = parseUnitInterval(params.get("fp-x"));
    const y = parseUnitInterval(params.get("fp-y"));
    if (x == null || y == null) return "center";
    return `${toPercent(x)} ${toPercent(y)}`;
  } catch {
    return "center";
  }
}

/** A plain 0–1 decimal. Rejects blanks, signs, percents, and extra junk. */
const UNIT_INTERVAL = /^(?:0(?:\.\d+)?|1(?:\.0+)?|\.\d+)$/;

function parseUnitInterval(raw: string | null): number | null {
  if (raw == null) return null;
  const s = raw.trim();
  if (!UNIT_INTERVAL.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || n > 1) return null;
  return n;
}

function toPercent(unit: number): string {
  const pct = Math.round(unit * 10000) / 100;
  return `${pct}%`;
}
