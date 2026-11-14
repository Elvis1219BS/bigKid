import { assertEquals, assertStringIncludes } from 'jsr:@std/assert@1'
import { buildNotification } from './message.ts'

const rec = (status: string) => ({ status, client_id: 'c', provider_id: 'p' })

Deno.test('INSERT notifies provider', () => {
  const [n] = buildNotification('INSERT', rec('pendiente'), null)
  assertEquals([n?.to, n?.title], ['provider', 'Nueva solicitud'])
})

for (const [status, to, title] of [
  ['aceptada', 'client', 'Solicitud aceptada'],
  ['rechazada', 'client', 'Solicitud rechazada'],
  ['expirada', 'client', 'Solicitud expirada'],
  ['completada', 'client', 'Servicio terminado: deja tu reseña'],
] as const) {
  Deno.test(`UPDATE -> ${status}`, () => {
    const [n] = buildNotification('UPDATE', rec(status), { status: 'pendiente' })
    assertEquals([n?.to, n?.title], [to, title])
  })
}

Deno.test('completada body invites review', () => {
  const [n] = buildNotification('UPDATE', { ...rec('completada'), completed_by: 'proveedor' }, { status: 'aceptada' })
  assertStringIncludes(n!.body, 'reseña')
})

Deno.test('same status -> null', () => {
  assertEquals(buildNotification('UPDATE', rec('aceptada'), { status: 'aceptada' }), [])
})

Deno.test('cancelada notifies both parties', () => {
  const ns = buildNotification('UPDATE', rec('cancelada'), { status: 'pendiente' })
  assertEquals(ns.map((n) => n.to).sort(), ['client', 'provider'])
})

Deno.test('completada by client notifies provider to register amount', () => {
  const ns = buildNotification('UPDATE', { ...rec('completada'), completed_by: 'cliente' }, { status: 'aceptada' })
  assertEquals(ns.length, 1)
  assertEquals([ns[0].to, ns[0].title], ['provider', 'Trabajo marcado como completado'])
  assertStringIncludes(ns[0].body, 'monto')
})

const T = (status: string, from: string, extra = {}) =>
  buildNotification('UPDATE', { ...rec(status), ...extra }, { status: from }).map((n) => [n.to, n.title])

for (const [status, from, to, title] of [
  ['cotizada', 'pendiente', 'client', 'Tienes una cotización'],
  ['cotizada', 'visita_realizada', 'client', 'Tienes una cotización'],
  ['visita_propuesta', 'pendiente', 'client', 'Te proponen una visita técnica'],
  ['visita_agendada', 'visita_propuesta', 'provider', 'Visita aceptada'],
  ['visita_en_camino', 'visita_agendada', 'client', 'Tu proveedor va en camino'],
  ['en_camino', 'confirmada', 'client', 'Tu proveedor va en camino'],
  ['visita_realizada', 'visita_en_camino', 'client', 'Visita realizada: pronto recibirás la cotización'],
  ['pendiente', 'cotizada', 'provider', 'Cotización rechazada'],
  ['visita_realizada', 'cotizada', 'provider', 'Cotización rechazada'],
  ['confirmada', 'cotizada', 'provider', 'Cotización aceptada'],
  ['en_curso', 'en_camino', 'client', 'Trabajo iniciado'],
  ['completada', 'en_curso', 'client', 'Servicio terminado: deja tu reseña'],
] as const) {
  Deno.test(`v2 ${from} -> ${status}`, () => {
    assertEquals(T(status, from, { completed_by: 'proveedor' }), [[to, title]])
  })
}

Deno.test('v2 completada solo_visita -> Visita cerrada', () => {
  assertEquals(T('completada', 'visita_realizada', { outcome: 'solo_visita' }), [['client', 'Visita cerrada']])
})

Deno.test('v2 rechazada/expirada notify client and provider', () => {
  for (const s of ['rechazada', 'expirada']) {
    assertEquals(T(s, 'pendiente').map((x) => x[0]).sort(), ['client', 'provider'])
  }
})
