-- v2: catalog search, addresses, expiry job, block cascade, anonymization, commissions.

create function search_providers(p_category_id int, p_district_id int)
returns table(provider_id uuid, display_name text, photo_url text, min_price numeric, visit_fee numeric,
              avg_rating numeric, review_count bigint)
language sql stable security definer set search_path = public as $$
  select p.profile_id, p.display_name, p.photo_url,
         (select min(o.price) from provider_offerings o
           where o.provider_id = p.profile_id and o.category_id = p_category_id and o.active),
         p.visit_fee, pr.avg_rating, coalesce(pr.review_count, 0)
  from providers p
  join provider_districts pd on pd.provider_id = p.profile_id and pd.district_id = p_district_id
  left join provider_ratings pr on pr.provider_id = p.profile_id
  where p.status = 'aprobado'
    and exists (select 1 from provider_offerings o
                where o.provider_id = p.profile_id and o.category_id = p_category_id and o.active)
  order by 6 desc nulls last, 7 desc, 1
$$;

-- The caller's own contact data (whatsapp is not column-selectable to avoid pre-acceptance leaks).
create function get_my_provider_contact() returns table(whatsapp text, visit_fee numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'acceso_denegado'; end if;
  return query select p.whatsapp, p.visit_fee from providers p where p.profile_id = auth.uid();
end $$;

create function set_default_address(p_address_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'acceso_denegado'; end if;
  perform 1 from client_addresses where id = p_address_id and client_id = auth.uid();
  if not found then raise exception 'direccion_invalida'; end if;
  update client_addresses set is_default = false where client_id = auth.uid() and is_default;
  update client_addresses set is_default = true where id = p_address_id;
end $$;

-- is_default is not insertable by clients: the first address becomes the default.
create function address_default_on_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from client_addresses where client_id = new.client_id and is_default) then
    new.is_default := true;
  end if;
  return new;
end $$;
create trigger client_addresses_default_ins before insert on client_addresses
  for each row execute function address_default_on_insert();

create function address_promote_on_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.is_default then
    update client_addresses set is_default = true
    where id = (select id from client_addresses where client_id = old.client_id order by created_at desc, id desc limit 1);
  end if;
  return null;
end $$;
create trigger client_addresses_default_del after delete on client_addresses
  for each row execute function address_promote_on_delete();

create function expire_pending_requests() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; r record; c int;
begin
  -- Rows are locked (status rechecked after lock wait) so a concurrent respond_quote can't be overridden.
  for r in select id, visited_at from service_requests
           where status = 'cotizada' and status_changed_at + interval '48 hours' < now() for update loop
    update quotes set status = 'expirada' where request_id = r.id and status = 'vigente';
    if r.visited_at is not null then
      perform close_visit_only(r.id);  -- post-visit: visit fee only
    else
      update service_requests set status = 'expirada', status_changed_at = now(), updated_at = now() where id = r.id;
    end if;
    n := n + 1;
  end loop;
  update service_requests set status = 'expirada', status_changed_at = now(), updated_at = now()
  where status in ('pendiente','visita_propuesta') and status_changed_at + interval '48 hours' < now();
  get diagnostics c = row_count;
  return n + c;
end $$;

create function cascade_provider_block() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update quotes set status = 'rechazada' where status = 'vigente'
    and request_id in (select id from service_requests where provider_id = new.profile_id);
  update service_requests set status = 'cancelada', status_changed_at = now(), updated_at = now()
  where provider_id = new.profile_id and status in ('pendiente','visita_propuesta','visita_agendada',
    'visita_en_camino','visita_realizada','cotizada','confirmada','en_camino','en_curso');
  return null;
end $$;
create trigger providers_block_cascade after update of status on providers
  for each row when (new.status = 'bloqueado' and old.status <> 'bloqueado')
  execute function cascade_provider_block();

create or replace function anonymize_user(p_uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update quotes set status = 'rechazada' where status = 'vigente'
    and request_id in (select id from service_requests where client_id = p_uid or provider_id = p_uid);
  update service_requests set status = 'cancelada', status_changed_at = now(), updated_at = now()
  where (client_id = p_uid or provider_id = p_uid) and status in ('pendiente','visita_propuesta','visita_agendada',
    'visita_en_camino','visita_realizada','cotizada','confirmada','en_camino','en_curso');
  update service_requests set address = null, photo_urls = '{}' where client_id = p_uid;
  delete from client_addresses where client_id = p_uid;

  update profiles set full_name = 'Usuario eliminado', phone = '+51900000000', expo_push_token = null
  where id = p_uid;

  if exists (select 1 from providers where profile_id = p_uid) then
    update providers set status = 'bloqueado', document_number = null, bio = null, photo_url = null,
      whatsapp = null, display_name = 'Usuario eliminado'
    where profile_id = p_uid;
    update provider_offerings set active = false where provider_id = p_uid;
    delete from provider_districts where provider_id = p_uid;
  end if;
end $$;

create view provider_commissions as
  select p.profile_id as provider_id, p.display_name,
         date_trunc('month', r.completed_at at time zone 'America/Lima')::date as month,
         count(*) as jobs,
         sum(r.final_price) as total_final_price,
         sum(r.final_price * r.commission_rate) as total_commission,
         count(*) filter (where r.final_price is null) as jobs_missing_price,
         count(*) filter (where r.outcome = 'solo_visita') as visit_only_jobs
  from service_requests r join providers p on p.profile_id = r.provider_id
  where r.status = 'completada'
  group by p.profile_id, p.display_name, date_trunc('month', r.completed_at at time zone 'America/Lima');
revoke all on provider_commissions from anon, authenticated;

do $$
declare f text;
begin
  foreach f in array array['search_providers(int,int)','get_my_provider_contact()','set_default_address(bigint)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  revoke execute on function expire_pending_requests(), cascade_provider_block(),
    address_default_on_insert(), address_promote_on_delete() from public, anon, authenticated;
end $$;

select cron.schedule('expire-requests', '0 * * * *', 'select expire_pending_requests()');
