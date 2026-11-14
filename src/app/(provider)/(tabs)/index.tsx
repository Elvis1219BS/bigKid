import { ProviderList } from '@/components/ProviderList';
import type { RequestStatus } from '@/lib/requests';

const NEW: RequestStatus[] = ['pendiente', 'visita_propuesta', 'cotizada'];

export default function ProviderInbox() {
  return <ProviderList statuses={NEW} banner empty="Aún no tienes solicitudes nuevas." />;
}
