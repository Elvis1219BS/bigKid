export type Notification = { to: 'client' | 'provider'; title: string; body: string }

const ON_UPDATE: Record<string, Notification> = {
  aceptada: { to: 'client', title: 'Solicitud aceptada', body: 'El profesional aceptó tu solicitud.' },
  rechazada: { to: 'client', title: 'Solicitud rechazada', body: 'El profesional no pudo aceptar tu solicitud.' },
  expirada: { to: 'client', title: 'Solicitud expirada', body: 'Tu solicitud expiró sin respuesta.' },
  cancelada: { to: 'provider', title: 'Solicitud cancelada', body: 'Una solicitud fue cancelada.' },
  completada: { to: 'client', title: 'Trabajo completado', body: 'Cuéntanos cómo te fue: deja tu reseña.' },
}

export function buildNotification(
  type: 'INSERT' | 'UPDATE',
  record: { status: string; client_id: string; provider_id: string },
  old: { status: string } | null,
): Notification | null {
  if (type === 'INSERT') {
    return { to: 'provider', title: 'Nueva solicitud', body: 'Tienes una nueva solicitud de servicio.' }
  }
  if (old?.status === record.status) return null
  return ON_UPDATE[record.status] ?? null
}
