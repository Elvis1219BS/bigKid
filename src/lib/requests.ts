import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/db';

export type RequestStatus = Database['public']['Enums']['request_status'];

const LABELS: Record<RequestStatus, string> = {
  pendiente: 'Pendiente',
  aceptada: 'Aceptada',
  rechazada: 'Rechazada',
  cancelada: 'Cancelada',
  expirada: 'Expirada',
  completada: 'Completada',
};
export const statusLabel = (s: RequestStatus) => LABELS[s];

const ERRORS: [string, string][] = [
  ['transicion_invalida', 'Esta solicitud ya no está disponible'],
  ['proveedor_no_disponible', 'Este proveedor ya no está disponible'],
  ['monto_requerido', 'Ingresa el monto cobrado'],
  ['resena_no_permitida', 'No puedes reseñar esta solicitud'],
  ['acceso_denegado', 'No tienes permiso para esta acción'],
  ['fecha_invalida', 'Elige una fecha futura'],
  ['datos_incompletos', 'Completa los datos requeridos'],
  ['monto_invalido', 'Ingresa un monto válido'],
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
  providerId: string;
  categoryId: number;
  districtId: number;
  description: string;
  address: string;
  scheduledAt: string;
  photoUrls: string[];
};

export const createRequest = async (i: CreateRequestInput) =>
  check(await supabase.rpc('create_request', {
    p_provider_id: i.providerId,
    p_category_id: i.categoryId,
    p_district_id: i.districtId,
    p_description: i.description,
    p_address: i.address,
    p_scheduled_at: i.scheduledAt,
    p_photo_urls: i.photoUrls,
  }));

export const transitionRequest = async (id: string, to: RequestStatus, finalPrice?: number) =>
  check(await supabase.rpc('transition_request', { p_request_id: id, p_to: to, p_final_price: finalPrice }));

export const setFinalPrice = async (id: string, price: number) =>
  check(await supabase.rpc('set_final_price', { p_request_id: id, p_price: price }));

export const getRequestContact = async (id: string) =>
  check(await supabase.rpc('get_request_contact', { p_request_id: id }));

export const createReview = async (id: string, rating: number, comment: string) =>
  check(await supabase.rpc('create_review', { p_request_id: id, p_rating: rating, p_comment: comment }));

export const searchProviders = async (categoryId: number, districtId: number) =>
  check(await supabase.rpc('search_providers', { p_category_id: categoryId, p_district_id: districtId }));

export const providerReviews = async (providerId: string) =>
  check(await supabase.rpc('provider_reviews', { p_provider_id: providerId }));
