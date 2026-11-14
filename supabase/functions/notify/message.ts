export type Notification = { to: 'client' | 'provider'; title: string; body: string }

const c = (title: string, body: string): Notification => ({ to: 'client', title, body })
const p = (title: string, body: string): Notification => ({ to: 'provider', title, body })

const ON_UPDATE: Record<string, Notification[]> = {
  cotizada: [c('Tienes una cotización', 'Revisa el precio y acepta o rechaza.')],
  visita_propuesta: [c('Te proponen una visita técnica', 'Revisa el costo y acepta la visita.')],
  visita_agendada: [p('Visita aceptada', 'El cliente aceptó la visita técnica.')],
  visita_en_camino: [c('Tu proveedor va en camino', 'Tu proveedor va a la visita técnica.')],
  en_camino: [c('Tu proveedor va en camino', 'Tu proveedor va hacia tu dirección.')],
  confirmada: [p('Cotización aceptada', 'El cliente aceptó tu cotización.')],
  en_curso: [c('Trabajo iniciado', 'Tu proveedor empezó el trabajo.')],
  rechazada: [
    c('Solicitud rechazada', 'El profesional no pudo aceptar tu solicitud.'),
    p('Solicitud rechazada', 'Una solicitud fue rechazada.'),
  ],
  expirada: [
    c('Solicitud expirada', 'Tu solicitud expiró sin respuesta.'),
    p('Solicitud expirada', 'Una solicitud expiró sin respuesta.'),
  ],
  completada: [c('Servicio terminado: deja tu reseña', 'Cuéntanos cómo te fue: deja tu reseña.')],
}

const CANCELADA = { title: 'Solicitud cancelada', body: 'Una solicitud fue cancelada.' }

export function buildNotification(
  type: 'INSERT' | 'UPDATE',
  record: { status: string; client_id: string; provider_id: string; outcome?: string | null },
  old: { status: string } | null,
): Notification[] {
  if (type === 'INSERT') {
    return [{ to: 'provider', title: 'Nueva solicitud', body: 'Tienes una nueva solicitud de servicio.' }]
  }
  if (old?.status === record.status) return []
  if (record.status === 'cancelada') return [{ to: 'client', ...CANCELADA }, { to: 'provider', ...CANCELADA }]
  if (record.status === 'completada' && record.outcome === 'solo_visita') {
    return [c('Visita cerrada', 'La visita técnica quedó cerrada.'), p('Visita cerrada', 'Cobra solo la visita técnica.')]
  }
  // Client declined a quote / visit proposal: the client needs no "provider couldn't accept" message.
  if (record.status === 'rechazada' && (old?.status === 'cotizada' || old?.status === 'visita_propuesta')) {
    return [old.status === 'cotizada' ? p('Cotización rechazada', 'El cliente rechazó tu cotización.') : p('Visita rechazada', 'El cliente rechazó la visita técnica.')]
  }
  // A quote rejection goes back to pendiente / visita_realizada.
  if (old?.status === 'cotizada' && (record.status === 'pendiente' || record.status === 'visita_realizada')) {
    return [p('Cotización rechazada', 'El cliente rechazó tu cotización.')]
  }
  if (record.status === 'visita_realizada') {
    return [c('Visita realizada: pronto recibirás la cotización', 'Tu proveedor te enviará la cotización.')]
  }
  return ON_UPDATE[record.status] ?? []
}
