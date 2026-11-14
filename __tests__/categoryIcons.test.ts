import { categoryIcon } from '@/lib/categoryIcons';

test('categoryIcon', () => {
  expect(categoryIcon('Gasfitería')).toBe('water-outline');
  expect(categoryIcon('GASFITERIA')).toBe('water-outline');
  expect(categoryIcon('Carpintería')).toBe('hammer-screwdriver');
  expect(categoryIcon('Otro')).toBe('tools');
});
