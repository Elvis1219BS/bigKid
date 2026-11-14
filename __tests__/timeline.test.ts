import { timelineSteps } from '@/lib/timeline';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const base = {
  status: 'pendiente' as const, visit_fee: null, visit_scheduled_at: null, visit_on_way_at: null, visited_at: null,
  confirmed_at: null, on_way_at: null, started_at: null, completed_at: null, outcome: null,
};
const T = '2026-11-14T10:00:00Z';

test('direct en_camino', () => {
  const s = timelineSteps({ ...base, status: 'en_camino', confirmed_at: T, on_way_at: T });
  expect(s.map((x) => x.label)).toEqual(['Cotización aceptada', 'En camino', 'En curso', 'Terminado']);
  expect(s.map((x) => x.done)).toEqual([true, true, false, false]);
  expect(s.find((x) => x.current)?.label).toBe('En curso');
});

test('visit realizada', () => {
  const s = timelineSteps({ ...base, status: 'visita_realizada', visit_fee: 50, visit_scheduled_at: T, visit_on_way_at: T, visited_at: T });
  expect(s).toHaveLength(7);
  expect(s.filter((x) => x.done)).toHaveLength(3);
  expect(s.find((x) => x.current)?.label).toBe('Cotización aceptada');
});

test('solo_visita', () => {
  const s = timelineSteps({ ...base, status: 'completada', visit_fee: 50, visit_scheduled_at: T, visit_on_way_at: T, visited_at: T, completed_at: T, outcome: 'solo_visita' });
  expect(s.map((x) => x.label)).toEqual(['Visita aceptada', 'En camino a la visita', 'Visita realizada', 'Cerrado (solo visita)']);
  expect(s.every((x) => x.done)).toBe(true);
  expect(s.some((x) => x.current)).toBe(false);
});
