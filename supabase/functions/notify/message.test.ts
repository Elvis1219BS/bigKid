import { assertEquals, assertStringIncludes } from 'jsr:@std/assert@1'
import { buildNotification } from './message.ts'

const rec = (status: string) => ({ status, client_id: 'c', provider_id: 'p' })

Deno.test('INSERT notifies provider', () => {
  const n = buildNotification('INSERT', rec('pendiente'), null)
  assertEquals([n?.to, n?.title], ['provider', 'Nueva solicitud'])
})

for (const [status, to, title] of [
  ['aceptada', 'client', 'Solicitud aceptada'],
  ['rechazada', 'client', 'Solicitud rechazada'],
  ['expirada', 'client', 'Solicitud expirada'],
  ['cancelada', 'provider', 'Solicitud cancelada'],
  ['completada', 'client', 'Trabajo completado'],
] as const) {
  Deno.test(`UPDATE -> ${status}`, () => {
    const n = buildNotification('UPDATE', rec(status), { status: 'pendiente' })
    assertEquals([n?.to, n?.title], [to, title])
  })
}

Deno.test('completada body invites review', () => {
  const n = buildNotification('UPDATE', rec('completada'), { status: 'aceptada' })
  assertStringIncludes(n!.body, 'reseña')
})

Deno.test('same status -> null', () => {
  assertEquals(buildNotification('UPDATE', rec('aceptada'), { status: 'aceptada' }), null)
})
