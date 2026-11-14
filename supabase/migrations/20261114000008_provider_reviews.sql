-- Review texts for an approved provider's public profile; no client identifiers exposed.
create function provider_reviews(p_provider_id uuid)
returns table(rating int, comment text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'acceso_denegado'; end if;
  return query
    select rv.rating, rv.comment, rv.created_at
    from reviews rv
    join service_requests r on r.id = rv.request_id
    join providers p on p.profile_id = r.provider_id
    where r.provider_id = p_provider_id and p.status = 'aprobado'
    order by rv.created_at desc
    limit 50;
end $$;
revoke execute on function provider_reviews(uuid) from public, anon;
grant execute on function provider_reviews(uuid) to authenticated;
