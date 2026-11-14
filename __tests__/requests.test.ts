import { errorMessage, statusLabel } from '@/lib/requests';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

test('errorMessage', () => {
  expect(errorMessage({ message: 'x transicion_invalida y' })).toBe('Esta solicitud ya no está disponible');
  expect(errorMessage({ message: 'acceso_denegado' })).toBe('No tienes permiso para esta acción');
  expect(errorMessage({ message: 'duplicate key', code: '23505' })).toBe('Ya dejaste una reseña');
  expect(errorMessage({ message: 'zzz' })).toBe('Ocurrió un error, intenta de nuevo');
  expect(errorMessage({})).toBe('Ocurrió un error, intenta de nuevo');
});
test('statusLabel', () => {
  expect(statusLabel('pendiente')).toBe('Pendiente');
  expect(statusLabel('completada')).toBe('Completada');
});
