/**
 * How approved events are ordered on the public calendar.
 *
 * Timely listings (Start Date is today or later) come first, soonest Start
 * Date, then soonest clock time. Featured and Score only break ties, so a
 * featured game in January does not jump ahead of an unfeatured show tomorrow.
 *
 * Already-running listings (Start Date is before today, and the event has
 * not ended) sit below those, so a weekly market that began in October does
 * not lead ahead of this week's shows:
 *   featured ongoing first, then other ongoing, soonest End Date first.
 */

export function eventEndDate(ev: {
  startDate: string;
  endDate: string;
}): string {
  return ev.endDate && ev.endDate >= ev.startDate ? ev.endDate : ev.startDate;
}

/** Started before today and still running. The start date on the card would be stale. */
export function isOngoing(
  ev: { startDate: string; endDate: string },
  today: string,
): boolean {
  return ev.startDate < today && eventEndDate(ev) >= today;
}

export type RankableEvent = {
  name: string;
  startDate: string;
  endDate: string;
  time: string;
  featured: boolean;
  score?: number;
};

/** Minutes from midnight for the first clock time in a Time cell, or null. */
export function startMinutes(time: string): number | null {
  const match = time.match(/(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)/i);
  if (!match) return null;
  let hours = Number(match[1]) % 12;
  if (match[3].toLowerCase().startsWith("p")) hours += 12;
  const minutes = Number(match[2] ?? 0);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function compareClock(a: string, b: string): number {
  const ma = startMinutes(a);
  const mb = startMinutes(b);
  if (ma !== null && mb !== null && ma !== mb) return ma - mb;
  if (ma !== null && mb === null) return -1;
  if (ma === null && mb !== null) return 1;
  return a.localeCompare(b);
}

/** 0 timely, 1 featured ongoing, 2 other ongoing. */
export function listingTier(ev: RankableEvent, today: string): number {
  if (!isOngoing(ev, today)) return 0;
  return ev.featured ? 1 : 2;
}

export function compareEvents(
  a: RankableEvent,
  b: RankableEvent,
  today: string,
): number {
  const tier = listingTier(a, today) - listingTier(b, today);
  if (tier !== 0) return tier;
  const byFeatured = Number(b.featured) - Number(a.featured);
  const byScore = (b.score ?? 0) - (a.score ?? 0);
  if (listingTier(a, today) >= 1) {
    const byEnd = eventEndDate(a).localeCompare(eventEndDate(b));
    if (byEnd !== 0) return byEnd;
    if (byFeatured !== 0) return byFeatured;
    if (byScore !== 0) return byScore;
    return a.name.localeCompare(b.name);
  }
  const byStart = a.startDate.localeCompare(b.startDate);
  if (byStart !== 0) return byStart;
  const byTime = compareClock(a.time, b.time);
  if (byTime !== 0) return byTime;
  if (byFeatured !== 0) return byFeatured;
  if (byScore !== 0) return byScore;
  return a.name.localeCompare(b.name);
}
