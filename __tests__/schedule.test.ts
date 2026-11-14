import { buildScheduledAt, nextDays, validRating } from '@/lib/schedule';

const now = new Date(2026, 10, 14, 10, 30);
test('buildScheduledAt', () => {
  const [today, tomorrow] = nextDays(now);
  expect(buildScheduledAt(today, 9, now)).toBeNull();
  expect(buildScheduledAt(today, 10, now)).toBeNull();
  expect(buildScheduledAt(today, 11, now)?.getHours()).toBe(11);
  expect(buildScheduledAt(tomorrow, 8, now)?.getDate()).toBe(15);
  expect(buildScheduledAt(null, 8, now)).toBeNull();
  expect(buildScheduledAt(today, null, now)).toBeNull();
  expect(nextDays(now)).toHaveLength(7);
});
test('validRating', () => {
  for (const ok of [1, 3, 5]) expect(validRating(ok)).toBe(true);
  for (const bad of [0, 6, 2.5, NaN]) expect(validRating(bad)).toBe(false);
});
