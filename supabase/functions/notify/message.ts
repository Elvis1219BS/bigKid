export type Notification = { to: 'client' | 'provider'; title: string; body: string }

const ON_UPDATE: Record<string, Notification> = {
  aceptada: { to: 'client', title: 'Solicitud aceptada', body: 'El profesional aceptó tu solicitud.' },
  rechazada: { to: 'client', title: 'Solicitud rechazada', body: 'El profesional no pudo aceptar tu solicitud.' },
  expirada: { to: 'client', title: 'Solicitud expirada', body: 'Tu solicitud expiró sin respuesta.' },
  completada: { to: 'client', title: 'Trabajo completado', body: 'Cuéntanos cómo te fue: deja tu reseña.' },
}

const CANCELADA = { title: 'Solicitud cancelada', body: 'Una solicitud fue cancelada.' }

export function buildNotification(
  type: 'INSERT' | 'UPDATE',
  record: { status: string; client_id: string; provider_id: string; completed_by?: string | null },
  old: { status: string } | null,
): Notification[] {
  if (type === 'INSERT') {
    return [{ to: 'provider', title: 'Nueva solicitud', body: 'Tienes una nueva solicitud de servicio.' }]
  }
  if (old?.status === record.status) return []
  if (record.status === 'cancelada') return [{ to: 'client', ...CANCELADA }, { to: 'provider', ...CANCELADA }]
  if (record.status === 'completada' && record.completed_by === 'cliente') {
    return [{ to: 'provider', title: 'Trabajo marcado como completado', body: 'Registra el monto cobrado en la app.' }]
  }
  const n = ON_UPDATE[record.status]
  return n ? [n] : []
}
