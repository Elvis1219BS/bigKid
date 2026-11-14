export const HOURS = Array.from({ length: 13 }, (_, i) => i + 8); // 8:00–20:00

// Next `n` days starting today (local midnight).
export const nextDays = (now: Date, n = 7): Date[] =>
  Array.from({ length: n }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i));

// Day + hour -> Date; null if missing or not strictly in the future.
export function buildScheduledAt(day: Date | null, hour: number | null, now: Date = new Date()): Date | null {
  if (!day || hour === null) return null;
  const d = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour);
  return d.getTime() > now.getTime() ? d : null;
}

export const validRating = (n: number) => Number.isInteger(n) && n >= 1 && n <= 5;
