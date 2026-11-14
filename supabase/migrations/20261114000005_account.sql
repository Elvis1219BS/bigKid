-- Account deletion (Ley 29733 / Google Play): anonymize PII, keep reviews and money fields.
create function anonymize_user(p_uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update service_requests set status = 'cancelada', updated_at = now()
  where (client_id = p_uid or provider_id = p_uid) and status in ('pendiente', 'aceptada');
  update service_requests set address = null where client_id = p_uid;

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
