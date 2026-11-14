-- Final review fixes: photo purge on deletion, storage limits, Lima-time commission month.
create or replace function anonymize_user(p_uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update service_requests set status = 'cancelada', updated_at = now()
  where (client_id = p_uid or provider_id = p_uid) and status in ('pendiente', 'aceptada');
  update service_requests set address = null, photo_urls = '{}' where client_id = p_uid;

  update profiles set full_name = 'Usuario eliminado', phone = '+51900000000', expo_push_token = null
  where id = p_uid;

  if exists (select 1 from providers where profile_id = p_uid) then
    update providers set status = 'bloqueado', document_number = null, bio = null, photo_url = null,
      display_name = 'Usuario eliminado'
    where profile_id = p_uid;
    delete from provider_services where provider_id = p_uid;
    delete from provider_districts where provider_id = p_uid;
  end if;
end $$;
revoke execute on function anonymize_user(uuid) from public, anon, authenticated;
grant execute on function anonymize_user(uuid) to service_role;

update storage.buckets
set file_size_limit = 5242880, allowed_mime_types = '{image/jpeg,image/png,image/webp}'
where id in ('avatars', 'request-photos');

drop view provider_commissions;
create view provider_commissions as
  select p.profile_id as provider_id, p.display_name,
         date_trunc('month', r.updated_at at time zone 'America/Lima')::date as month,
         count(*) as jobs,
         sum(r.final_price) as total_final_price,
         sum(r.final_price * r.commission_rate) as total_commission,
         count(*) filter (where r.final_price is null) as jobs_missing_price
  from service_requests r join providers p on p.profile_id = r.provider_id
  where r.status = 'completada'
  group by p.profile_id, p.display_name, date_trunc('month', r.updated_at at time zone 'America/Lima');
revoke all on provider_commissions from anon, authenticated;
