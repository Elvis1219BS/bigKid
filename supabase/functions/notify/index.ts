import { createClient } from 'npm:@supabase/supabase-js@2'
import { buildNotification } from './message.ts'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  // Only the DB webhook (service role) may call this.
  if (req.headers.get('Authorization') !== `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`) {
    return json({ error: 'unauthorized' }, 401)
  }

  const { type, record, old_record } = await req.json()
  if (type !== 'INSERT' && type !== 'UPDATE') return json({ ok: true })
  const n = buildNotification(type, record, old_record ?? null)
  if (!n) return json({ ok: true })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data } = await admin
    .from('profiles')
    .select('expo_push_token')
    .eq('id', n.to === 'client' ? record.client_id : record.provider_id)
    .maybeSingle()
  const token = data?.expo_push_token
  if (!token) return json({ ok: true })

  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to: token, title: n.title, body: n.body, data: { request_id: record.id } }),
  })
  return json({ ok: res.ok }, res.ok ? 200 : 502)
})
