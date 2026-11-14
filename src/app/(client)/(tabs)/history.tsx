import { RequestList } from '@/components/RequestList';

export default function History() {
  return <RequestList active={false} empty="Aún no tienes solicitudes anteriores" />;
}
