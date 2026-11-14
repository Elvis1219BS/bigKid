import { whatsappUrl } from '@/lib/whatsapp';

test('whatsappUrl', () => {
  expect(whatsappUrl('+51987654321', 'Hola')).toBe('https://wa.me/51987654321?text=Hola');
  expect(whatsappUrl('+51987654321')).toBe('https://wa.me/51987654321');
  expect(whatsappUrl('+51987654321', 'a b')).toContain('text=a%20b');
});
