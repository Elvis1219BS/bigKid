import { ProviderList } from '@/components/ProviderList';
import type { RequestStatus } from '@/lib/requests';

const ACTIVE: RequestStatus[] = ['visita_agendada', 'visita_en_camino', 'visita_realizada', 'confirmada', 'en_camino', 'en_curso'];

export default function ProviderActive() {
  return <ProviderList statuses={ACTIVE} empty="No tienes trabajos en curso." />;
}
