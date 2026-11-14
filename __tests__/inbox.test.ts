import { groupRequests, parseAmount } from '@/lib/inbox';

test('parseAmount', () => {
  expect(parseAmount('150')).toBe(150);
  expect(parseAmount('150,50')).toBe(150.5);
  expect(parseAmount(' 150.5 ')).toBe(150.5);
  for (const bad of ['', 'abc', '0', '-5', '1,2,3', '12.345', '1e3']) expect(parseAmount(bad)).toBeNull();
});

test('groupRequests', () => {
  const g = groupRequests([{ status: 'completada' }, { status: 'pendiente' }, { status: 'expirada' }] as const as any);
  expect(g.map((x) => [x.title, x.data.length])).toEqual([['Pendientes', 1], ['Historial', 2]]);
});
