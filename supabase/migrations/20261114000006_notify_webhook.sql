-- Calls the `notify` Edge Function on service_requests INSERT/UPDATE via pg_net.
-- Config (no secrets in repo); if unset the trigger is a no-op:
--   alter database postgres set app.notify_url = 'http://host.docker.internal:54321/functions/v1/notify';
--   alter database postgres set app.service_role_key = '<service role key>';
create extension if not exists pg_net with schema extensions;

create or replace function public.notify_request_change() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_url text := current_setting('app.notify_url', true);
  v_key text := current_setting('app.service_role_key', true);
begin
  if coalesce(v_url, '') = '' or coalesce(v_key, '') = '' then return null; end if;
  perform net.http_post(
    url := v_url,
    body := jsonb_build_object(
      'type', TG_OP, 'table', TG_TABLE_NAME, 'schema', TG_TABLE_SCHEMA,
      'record', to_jsonb(new),
      'old_record', case when TG_OP = 'UPDATE' then to_jsonb(old) end),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key));
  return null;
exception when others then
  return null; -- never fail the request transaction
end $$;
revoke all on function public.notify_request_change() from public, anon, authenticated;

create trigger service_requests_notify
  after insert or update on public.service_requests
  for each row execute function public.notify_request_change();
