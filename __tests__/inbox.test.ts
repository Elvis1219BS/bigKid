import { amountError, groupRequests, parseAmount } from '@/lib/inbox';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

test('parseAmount', () => {
  expect(parseAmount('150')).toBe(150);
  expect(parseAmount('150,50')).toBe(150.5);
  expect(parseAmount(' 150.5 ')).toBe(150.5);
  for (const bad of ['', 'abc', '0', '-5', '1,2,3', '12.345', '1e3']) expect(parseAmount(bad)).toBeNull();
});

test('parseAmount upper bound', () => {
  expect(parseAmount('100000')).toBe(100000);
  expect(parseAmount('100000.01')).toBeNull();
  expect(parseAmount('200000')).toBeNull();
  expect(amountError('200000')).toBe('El monto máximo es S/ 100000');
  expect(amountError('abc')).toBe('Ingresa un monto válido mayor a 0');
  expect(amountError('150')).toBeNull();
});

test('groupRequests', () => {
  const g = groupRequests([{ status: 'completada' }, { status: 'pendiente' }, { status: 'expirada' }] as const as any);
  expect(g.map((x) => [x.title, x.data.length])).toEqual([['Pendientes', 1], ['Historial', 2]]);
});
