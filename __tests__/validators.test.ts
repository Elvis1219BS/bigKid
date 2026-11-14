import { isValidDni, isValidRuc, normalizePeruPhone } from '@/lib/validators';

test.each(['987 654 321', '987-654-321', '51987654321', '+51 987654321'])('phone ok %s', (s) =>
  expect(normalizePeruPhone(s)).toBe('+51987654321'));
test.each(['014567890', '98765432', '887654321', ''])('phone bad %s', (s) =>
  expect(normalizePeruPhone(s)).toBeNull());
test('dni', () => {
  expect(isValidDni('12345678')).toBe(true);
  expect(isValidDni('1234567')).toBe(false);
  expect(isValidDni('1234567a')).toBe(false);
});
test('ruc', () => {
  expect(isValidRuc('20123456789')).toBe(true);
  expect(isValidRuc('10123456789')).toBe(true);
  expect(isValidRuc('30123456789')).toBe(false);
  expect(isValidRuc('2012345678')).toBe(false);
});
