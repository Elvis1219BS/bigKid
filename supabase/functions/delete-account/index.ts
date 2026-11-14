import { createClient } from 'npm:@supabase/supabase-js@2'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  try {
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
  if (rpcError) throw rpcError
  // shortcut: first 1000 objects per bucket, enough for the MVP (max 3 photos per request).
  for (const bucket of ['avatars', 'request-photos']) {
    const { data: files, error: listError } = await admin.storage.from(bucket).list(uid, { limit: 1000 })
    if (listError) throw listError
    if (files?.length) {
      const { error: rmError } = await admin.storage.from(bucket).remove(files.map((f) => `${uid}/${f.name}`))
      if (rmError) throw rmError
    }
  }
  const { error: delError } = await admin.auth.admin.deleteUser(uid)
  if (delError) throw delError

  return json({ ok: true })
  } catch (e) {
    console.error('delete-account failed', e)
    return json({ error: 'internal_error' }, 500)
  }
})
