import { createClient } from 'npm:@supabase/supabase-js@2'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ error: 'unauthorized' }, 401)

  const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data, error: authError } = await userClient.auth.getUser()
  if (authError || !data.user) return json({ error: 'unauthorized' }, 401)
  const uid = data.user.id

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { error: rpcError } = await admin.rpc('anonymize_user', { p_uid: uid })
  if (rpcError) return json({ error: rpcError.message }, 500)
  const { error: delError } = await admin.auth.admin.deleteUser(uid)
  if (delError) return json({ error: delError.message }, 500)

  return json({ ok: true })
})
