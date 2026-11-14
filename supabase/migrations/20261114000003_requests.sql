-- Writes to service_requests go only through the RPCs below.
grant select (id, client_id, provider_id, category_id, district_id, description, scheduled_at, status,
              photo_urls, final_price, commission_rate, completed_by, created_at, updated_at)
  on service_requests to authenticated;

create policy sr_select on service_requests for select to authenticated
  using (client_id = auth.uid() or provider_id = auth.uid());

create function create_request(p_provider_id uuid, p_category_id int, p_district_id int, p_description text,
  p_address text, p_scheduled_at timestamptz, p_photo_urls text[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'acceso_denegado'; end if;
  if not exists (select 1 from profiles where id = auth.uid() and role = 'cliente') then
    raise exception 'acceso_denegado';
  end if;
  if not exists (select 1 from providers p join provider_services s on s.provider_id = p.profile_id
                 join provider_districts d on d.provider_id = p.profile_id and d.district_id = p_district_id
                 where p.profile_id = p_provider_id and p.status = 'aprobado' and s.category_id = p_category_id) then
    raise exception 'proveedor_no_disponible';
  end if;
  if p_scheduled_at is null or p_scheduled_at <= now() then raise exception 'fecha_invalida'; end if;
  if coalesce(btrim(p_description), '') = '' or coalesce(btrim(p_address), '') = '' then
    raise exception 'datos_incompletos';
  end if;
  -- Photos must live in the caller's own storage folder (storage read policy trusts photo_urls).
  if cardinality(coalesce(p_photo_urls, '{}')) > 3
     or exists (select 1 from unnest(coalesce(p_photo_urls, '{}')) u where split_part(u, '/', 1) <> auth.uid()::text) then
    raise exception 'datos_incompletos';
  end if;
  insert into service_requests (client_id, provider_id, category_id, district_id, description, address, scheduled_at, photo_urls)
  values (auth.uid(), p_provider_id, p_category_id, p_district_id, p_description, p_address, p_scheduled_at, coalesce(p_photo_urls, '{}'))
  returning id into v_id;
  return v_id;
end $$;

create function transition_request(p_request_id uuid, p_to request_status, p_final_price numeric default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  r service_requests;
  v_role user_role;
begin
  if auth.uid() is null then raise exception 'acceso_denegado'; end if;
  select * into r from service_requests where id = p_request_id for update;
  if not found or auth.uid() not in (r.client_id, r.provider_id) then raise exception 'transicion_invalida'; end if;
  v_role := case when auth.uid() = r.provider_id then 'proveedor' else 'cliente' end;

  if not ((v_role = 'proveedor' and (r.status, p_to) in (('pendiente','aceptada'), ('pendiente','rechazada'), ('aceptada','completada')))
       or (v_role = 'cliente' and (r.status, p_to) in (('pendiente','cancelada'), ('aceptada','cancelada'), ('aceptada','completada')))) then
    raise exception 'transicion_invalida';
  end if;
  if p_to = 'completada' and v_role = 'proveedor' and p_final_price is null then raise exception 'monto_requerido'; end if;
  if p_final_price is not null and (p_final_price <= 0 or p_final_price > 100000) then raise exception 'monto_invalido'; end if;

  update service_requests set
    status = p_to,
    final_price = case when p_to = 'completada' and v_role = 'proveedor' then p_final_price else final_price end,
    commission_rate = case when p_to = 'completada' then (select commission_rate from settings) else commission_rate end,
    completed_by = case when p_to = 'completada' then v_role else completed_by end,
    updated_at = now()
  where id = p_request_id;
end $$;

-- Deliberately leaves updated_at alone: commission month groups by completion time.
create function set_final_price(p_request_id uuid, p_price numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'acceso_denegado'; end if;
  if p_price is null or p_price <= 0 or p_price > 100000 then raise exception 'monto_invalido'; end if;
  update service_requests set final_price = p_price
  where id = p_request_id and provider_id = auth.uid() and status = 'completada' and final_price is null;
  if not found then raise exception 'transicion_invalida'; end if;
end $$;

create function get_request_contact(p_request_id uuid)
returns table(client_name text, client_phone text, provider_phone text, address text)
language plpgsql security definer set search_path = public as $$
declare r service_requests; v_open boolean;
begin
  if auth.uid() is null then raise exception 'acceso_denegado'; end if;
  select * into r from service_requests where id = p_request_id;
  if not found or auth.uid() not in (r.client_id, r.provider_id) then raise exception 'acceso_denegado'; end if;
  v_open := r.status in ('aceptada','completada');
  return query select
    case when v_open then (select full_name from profiles where id = r.client_id) end,
    case when v_open then (select phone from profiles where id = r.client_id) end,
    case when v_open then (select phone from profiles where id = r.provider_id) end,
    case when auth.uid() = r.client_id or v_open then r.address end;
end $$;

revoke execute on function create_request(uuid,int,int,text,text,timestamptz,text[]) from public, anon;
revoke execute on function transition_request(uuid,request_status,numeric) from public, anon;
revoke execute on function set_final_price(uuid,numeric) from public, anon;
revoke execute on function get_request_contact(uuid) from public, anon;
grant execute on function create_request(uuid,int,int,text,text,timestamptz,text[]) to authenticated;
grant execute on function transition_request(uuid,request_status,numeric) to authenticated;
grant execute on function set_final_price(uuid,numeric) to authenticated;
grant execute on function get_request_contact(uuid) to authenticated;
