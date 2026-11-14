import { homeTarget } from '@/lib/home';

test('homeTarget', () => {
  expect(homeTarget(0)).toBe('add_address');
  expect(homeTarget(2)).toBe('search');
});
