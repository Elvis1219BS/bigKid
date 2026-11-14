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
  ['completada', 'client', 'Trabajo completado'],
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
