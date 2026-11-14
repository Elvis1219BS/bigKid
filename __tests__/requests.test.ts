import { ACTIVE_STATUSES, clientActions, errorMessage, isActive, providerNext, statusLabel } from '@/lib/requests';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

test('errorMessage', () => {
  expect(errorMessage({ message: 'x transicion_invalida y' })).toBe('Esta solicitud ya no está disponible');
  expect(errorMessage({ message: 'acceso_denegado' })).toBe('No tienes permiso para esta acción');
  expect(errorMessage({ message: 'duplicate key', code: '23505' })).toBe('Ya dejaste una reseña');
  expect(errorMessage({ message: 'zzz' })).toBe('Ocurrió un error, intenta de nuevo');
  expect(errorMessage({})).toBe('Ocurrió un error, intenta de nuevo');
  expect(errorMessage({ message: 'limite_cotizaciones' })).toBe('Ya enviaste el máximo de 2 cotizaciones');
  expect(errorMessage({ message: 'costo_visita_requerido' })).toBe('Configura el costo de la visita');
  expect(errorMessage({ message: 'servicio_no_disponible' })).toBe('Este servicio ya no está disponible');
  expect(errorMessage({ message: 'direccion_invalida' })).toBe('Elige una dirección válida');
  for (const m of ['monto_invalido', 'fecha_invalida', 'datos_incompletos', 'proveedor_no_disponible'])
    expect(errorMessage({ message: m })).not.toBe('Ocurrió un error, intenta de nuevo');
});

test('statusLabel', () => {
  const exp: Record<string, string> = {
    pendiente: 'Pendiente', visita_propuesta: 'Visita propuesta', visita_agendada: 'Visita agendada',
    visita_en_camino: 'En camino a la visita', visita_realizada: 'Visita realizada', cotizada: 'Cotización enviada',
    confirmada: 'Confirmada', en_camino: 'En camino', en_curso: 'En curso', completada: 'Completada',
    rechazada: 'Rechazada', cancelada: 'Cancelada', expirada: 'Expirada',
  };
  for (const [k, v] of Object.entries(exp)) expect(statusLabel(k as never)).toBe(v);
});

test('active statuses', () => {
  expect(ACTIVE_STATUSES).toHaveLength(9);
  expect(isActive('en_curso')).toBe(true);
  expect(isActive('completada')).toBe(false);
});

test('clientActions', () => {
  const now = new Date('2026-11-14T12:00:00Z');
  const ago = (h: number) => new Date(now.getTime() - h * 3600e3).toISOString();
  expect(clientActions('cotizada', false, null, now)).toEqual(['aceptar_cotizacion', 'rechazar_cotizacion', 'cancelar']);
  expect(clientActions('cotizada', true, null, now)).toEqual(['aceptar_cotizacion', 'rechazar_cotizacion', 'cancelar_paga_visita']);
  expect(clientActions('visita_propuesta', false, null, now)).toEqual(['aceptar_visita', 'rechazar_visita', 'cancelar']);
  expect(clientActions('visita_realizada', true, null, now)).toEqual(['cancelar_paga_visita']);
  expect(clientActions('en_camino', false, null, now)).toEqual(['cancelar']);
  expect(clientActions('en_camino', true, null, now)).toEqual(['cancelar_paga_visita']);
  expect(clientActions('confirmada', false, null, now)).toEqual(['cancelar']);
  expect(clientActions('confirmada', true, null, now)).toEqual(['cancelar_paga_visita']);
  expect(clientActions('en_curso', false, ago(47), now)).toEqual([]);
  expect(clientActions('en_curso', false, ago(49), now)).toEqual(['reportar']);
  expect(clientActions('completada', false, null, now)).toEqual([]);
});

test('providerNext', () => {
  expect(providerNext('visita_agendada')).toEqual({ label: 'Voy en camino a la visita', to: 'visita_en_camino', action: 'advance' });
  expect(providerNext('visita_en_camino')).toEqual({ label: 'Visita realizada', to: 'visita_realizada', action: 'advance' });
  expect(providerNext('visita_realizada')).toEqual({ label: 'Enviar cotización', action: 'quote' });
  expect(providerNext('confirmada')).toEqual({ label: 'Voy en camino', to: 'en_camino', action: 'advance' });
  expect(providerNext('en_camino')).toEqual({ label: 'Empecé el trabajo', to: 'en_curso', action: 'advance' });
  expect(providerNext('en_curso')).toEqual({ label: 'Terminé', action: 'complete' });
  expect(providerNext('pendiente')).toBeNull();
});
