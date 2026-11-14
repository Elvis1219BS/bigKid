import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/db';

export type RequestStatus = Database['public']['Enums']['request_status'];

const LABELS: Record<RequestStatus, string> = {
  pendiente: 'Pendiente',
  visita_propuesta: 'Visita propuesta',
  visita_agendada: 'Visita agendada',
  visita_en_camino: 'En camino a la visita',
  visita_realizada: 'Visita realizada',
  cotizada: 'Cotización enviada',
  confirmada: 'Confirmada',
  en_camino: 'En camino',
  en_curso: 'En curso',
  completada: 'Completada',
  rechazada: 'Rechazada',
  cancelada: 'Cancelada',
  expirada: 'Expirada',
};
export const statusLabel = (s: RequestStatus) => LABELS[s];

export const ACTIVE_STATUSES: RequestStatus[] = [
  'pendiente', 'visita_propuesta', 'visita_agendada', 'visita_en_camino', 'visita_realizada',
  'cotizada', 'confirmada', 'en_camino', 'en_curso',
];
export const isActive = (s: RequestStatus) => ACTIVE_STATUSES.includes(s);

export type ClientAction =
  | 'aceptar_cotizacion' | 'rechazar_cotizacion' | 'aceptar_visita' | 'rechazar_visita'
  | 'cancelar' | 'cancelar_paga_visita' | 'reportar';

export function clientActions(status: RequestStatus, visited: boolean, startedAt: string | null, now = new Date()): ClientAction[] {
  switch (status) {
    case 'pendiente': case 'visita_agendada': case 'visita_en_camino':
      return ['cancelar'];
    case 'confirmada': case 'en_camino':
      return [visited ? 'cancelar_paga_visita' : 'cancelar'];
    case 'visita_propuesta': return ['aceptar_visita', 'rechazar_visita', 'cancelar'];
    case 'visita_realizada': return ['cancelar_paga_visita'];
    case 'cotizada':
      return ['aceptar_cotizacion', 'rechazar_cotizacion', visited ? 'cancelar_paga_visita' : 'cancelar'];
    case 'en_curso':
      return startedAt && now.getTime() - new Date(startedAt).getTime() > 48 * 3600e3 ? ['reportar'] : [];
    default: return [];
  }
}

export type ProviderNext = { label: string; to?: RequestStatus; action: 'advance' | 'complete' | 'quote' };
const NEXT: Partial<Record<RequestStatus, ProviderNext>> = {
  visita_agendada: { label: 'Voy en camino a la visita', to: 'visita_en_camino', action: 'advance' },
  visita_en_camino: { label: 'Visita realizada', to: 'visita_realizada', action: 'advance' },
  visita_realizada: { label: 'Enviar cotización', action: 'quote' },
  confirmada: { label: 'Voy en camino', to: 'en_camino', action: 'advance' },
  en_camino: { label: 'Empecé el trabajo', to: 'en_curso', action: 'advance' },
  en_curso: { label: 'Terminé', action: 'complete' },
};
export const providerNext = (s: RequestStatus): ProviderNext | null => NEXT[s] ?? null;

const ERRORS: [string, string][] = [
  ['transicion_invalida', 'Esta solicitud ya no está disponible'],
  ['proveedor_no_disponible', 'Este proveedor ya no está disponible'],
  ['monto_requerido', 'Ingresa el monto cobrado'],
  ['resena_no_permitida', 'No puedes reseñar esta solicitud'],
  ['acceso_denegado', 'No tienes permiso para esta acción'],
  ['fecha_invalida', 'Elige una fecha futura'],
  ['datos_incompletos', 'Completa los datos requeridos'],
  ['monto_invalido', 'Ingresa un monto válido'],
  ['limite_cotizaciones', 'Ya enviaste el máximo de 2 cotizaciones'],
  ['costo_visita_requerido', 'Configura el costo de la visita'],
  ['servicio_no_disponible', 'Este servicio ya no está disponible'],
  ['direccion_invalida', 'Elige una dirección válida'],
  ['calificacion_invalida', 'Elige de 1 a 5 estrellas'],
];

export function errorMessage(e: { message?: string; code?: string }): string {
  if (e.code === '23505') return 'Ya dejaste una reseña';
  return ERRORS.find(([k]) => e.message?.includes(k))?.[1] ?? 'Ocurrió un error, intenta de nuevo';
}

function check<T>({ data, error }: { data: T; error: { message?: string; code?: string } | null }): T {
  if (error) throw error;
  return data;
}

export type CreateRequestInput = {
  offeringId: number;
  description: string;
  addressId: number;
  scheduledAt: string;
  photoUrls: string[];
};

export const createRequest = async (i: CreateRequestInput) =>
  check(await supabase.rpc('create_request', {
    p_offering_id: i.offeringId,
    p_description: i.description,
    p_address_id: i.addressId,
    p_scheduled_at: i.scheduledAt,
    p_photo_urls: i.photoUrls,
  }));

export const sendQuote = async (id: string, price: number, note = '') =>
  check(await supabase.rpc('send_quote', { p_request_id: id, p_price: price, p_note: note }));

export const proposeVisit = async (id: string, fee?: number) =>
  check(await supabase.rpc('propose_visit', { p_request_id: id, p_fee: fee }));

export const respondQuote = async (id: string, accept: boolean) =>
  check(await supabase.rpc('respond_quote', { p_request_id: id, p_accept: accept }));

export const respondVisit = async (id: string, accept: boolean) =>
  check(await supabase.rpc('respond_visit', { p_request_id: id, p_accept: accept }));

export const advanceRequest = async (id: string, to: RequestStatus) =>
  check(await supabase.rpc('advance_request', { p_request_id: id, p_to: to }));

export const completeRequest = async (id: string) =>
  check(await supabase.rpc('complete_request', { p_request_id: id }));

export const cancelRequest = async (id: string) =>
  check(await supabase.rpc('cancel_request', { p_request_id: id }));

export const reportProblem = async (id: string) =>
  check(await supabase.rpc('report_problem', { p_request_id: id }));

export const rejectRequest = async (id: string) =>
  check(await supabase.rpc('reject_request', { p_request_id: id }));

export const getMyProviderContact = async () =>
  check(await supabase.rpc('get_my_provider_contact'));

export const setDefaultAddress = async (addressId: number) =>
  check(await supabase.rpc('set_default_address', { p_address_id: addressId }));

export const getRequestContact = async (id: string) =>
  check(await supabase.rpc('get_request_contact', { p_request_id: id }));

export const createReview = async (id: string, rating: number, comment: string) =>
  check(await supabase.rpc('create_review', { p_request_id: id, p_rating: rating, p_comment: comment }));

export const searchProviders = async (categoryId: number, districtId: number) =>
  check(await supabase.rpc('search_providers', { p_category_id: categoryId, p_district_id: districtId }));

export const providerReviews = async (providerId: string) =>
  check(await supabase.rpc('provider_reviews', { p_provider_id: providerId }));
