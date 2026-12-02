/**
 * Eventbrite cover URLs are signed, so the card uses each imageUrl unchanged.
 * The focal point is the fp-x / fp-y query pair (0 to 1). object-position
 * takes those values as percentages. Anything missing or unparseable centers.
 */
export function objectPositionFromImageUrl(url: string): string {
  try {
    const params = new URL(url).searchParams;
    const x = parseFocal(params.get("fp-x"));
    const y = parseFocal(params.get("fp-y"));
    if (x === null || y === null) return "center";
    return `${formatPercent(x)} ${formatPercent(y)}`;
  } catch {
    return "center";
  }
}

/** 0, 1, or a decimal in that range. Rejects anything else. */
const FOCAL = /^(?:0|1|0?\.\d+|1\.0*)$/;

function parseFocal(raw: string | null): number | null {
  if (raw === null) return null;
  const text = raw.trim();
  if (!FOCAL.test(text)) return null;
  const value = Number(text);
  if (!Number.isFinite(value) || value < 0 || value > 1) return null;
  return value;
}

/** Two-decimal percentages without float noise like 23.799999999999997%. */
function formatPercent(value: number): string {
  const rounded = Math.round(value * 10000) / 100;
  return `${rounded}%`;
}
