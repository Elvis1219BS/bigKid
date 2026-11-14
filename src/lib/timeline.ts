import { isActive, type RequestStatus } from '@/lib/requests';

export type TimelineInput = {
  status: RequestStatus; visit_fee: number | null; visit_scheduled_at: string | null; visit_on_way_at: string | null;
  visited_at: string | null; confirmed_at: string | null; on_way_at: string | null; started_at: string | null;
  completed_at: string | null; outcome: string | null;
};
export type TimelineStep = { key: string; label: string; at: string | null; done: boolean; current: boolean };

export function timelineSteps(r: TimelineInput): TimelineStep[] {
  const work: [string, string, string | null][] = [
    ['confirmada', 'Cotización aceptada', r.confirmed_at],
    ['en_camino', 'En camino', r.on_way_at],
    ['en_curso', 'En curso', r.started_at],
    ['completada', 'Terminado', r.completed_at],
  ];
  const visit: [string, string, string | null][] = [
    ['visita_agendada', 'Visita aceptada', r.visit_scheduled_at],
    ['visita_en_camino', 'En camino a la visita', r.visit_on_way_at],
    ['visita_realizada', 'Visita realizada', r.visited_at],
  ];
  let steps = r.visit_fee !== null ? [...visit, ...work] : work;
  if (r.outcome === 'solo_visita') steps = [...visit, ['cerrado', 'Cerrado (solo visita)', r.completed_at]];
  const firstOpen = isActive(r.status) ? steps.findIndex(([, , at]) => !at) : -1;
  return steps.map(([key, label, at], i) => ({ key, label, at, done: !!at, current: i === firstOpen }));
}
