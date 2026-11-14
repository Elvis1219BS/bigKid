-- v2 request state machine. All writes to service_requests/quotes go through these RPCs.

-- Internal: lock a request and require the caller to be its client ('c') or provider ('p'). No grants.
create function lock_request(p_id uuid, p_as text) returns service_requests
language plpgsql security definer set search_path = public as $$
declare r service_requests;
begin
  select * into r from service_requests where id = p_id for update;
  if not found or auth.uid() is distinct from (case p_as when 'c' then r.client_id else r.provider_id end) then
    raise exception 'transicion_invalida';
  end if;
  return r;
end $$;

-- Internal: finish a visit without work. No grants.
create function close_visit_only(p_request_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update quotes set status = 'rechazada' where request_id = p_request_id and status = 'vigente';
  update service_requests set status = 'completada', outcome = 'solo_visita', final_price = visit_fee,
    commission_rate = (select commission_rate from settings), completed_at = now(),
    status_changed_at = now(), updated_at = now()
  where id = p_request_id;
end $$;

create function create_request(p_offering_id bigint, p_description text, p_address_id bigint,
  p_scheduled_at timestamptz, p_photo_urls text[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare a client_addresses; o provider_offerings; v_id uuid;
begin
  if auth.uid() is null then raise exception 'acceso_denegado'; end if;
  if not exists (select 1 from profiles where id = auth.uid() and role = 'cliente') then
    raise exception 'acceso_denegado';
  end if;
  select * into a from client_addresses where id = p_address_id and client_id = auth.uid();
  if not found then raise exception 'direccion_invalida'; end if;
  select * into o from provider_offerings where id = p_offering_id and active;
  if not found
     or not exists (select 1 from providers where profile_id = o.provider_id and status = 'aprobado')
     or not exists (select 1 from provider_districts where provider_id = o.provider_id and district_id = a.district_id) then
    raise exception 'servicio_no_disponible';
  end if;
  if p_scheduled_at is null or p_scheduled_at <= now() then raise exception 'fecha_invalida'; end if;
  if coalesce(btrim(p_description), '') = '' then raise exception 'datos_incompletos'; end if;
  -- Photos must live in the caller's own storage folder (storage read policy trusts photo_urls).
  if cardinality(coalesce(p_photo_urls, '{}')) > 3
     or exists (select 1 from unnest(coalesce(p_photo_urls, '{}')) u where u is null or split_part(u, '/', 1) <> auth.uid()::text) then
    raise exception 'datos_incompletos';
  end if;
  insert into service_requests (client_id, provider_id, category_id, district_id, description, address, scheduled_at,
    photo_urls, offering_id, offering_name, offering_price, address_id)
  values (auth.uid(), o.provider_id, o.category_id, a.district_id, p_description, a.address || coalesce(' (Ref: ' || a.reference || ')', ''), p_scheduled_at,
    coalesce(p_photo_urls, '{}'), o.id, o.name, o.price, a.id)
  returning id into v_id;
  return v_id;
end $$;

create function send_quote(p_request_id uuid, p_price numeric, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare r service_requests;
begin
  if auth.uid() is null then raise exception 'acceso_denegado'; end if;
  r := lock_request(p_request_id, 'p');
  if r.status not in ('pendiente','visita_realizada') then raise exception 'transicion_invalida'; end if;
  if p_price is null or p_price <= 0 or p_price > 100000 then raise exception 'monto_invalido'; end if;
  if (select count(*) from quotes where request_id = r.id) >= 2 then raise exception 'limite_cotizaciones'; end if;
  update quotes set status = 'reemplazada' where request_id = r.id and status = 'vigente';
  insert into quotes (request_id, price, note, after_visit) values (r.id, p_price, p_note, r.status = 'visita_realizada');
  update service_requests set status = 'cotizada', status_changed_at = now(), updated_at = now() where id = r.id;
end $$;

create function propose_visit(p_request_id uuid, p_fee numeric default null) returns void
language plpgsql security definer set search_path = public as $$
declare r service_requests; v_fee numeric;
begin
  if auth.uid() is null then raise exception 'acceso_denegado'; end if;
  r := lock_request(p_request_id, 'p');
  if r.status <> 'pendiente' then raise exception 'transicion_invalida'; end if;
  v_fee := coalesce(p_fee, (select visit_fee from providers where profile_id = r.provider_id));
  if v_fee is null then raise exception 'costo_visita_requerido'; end if;
  if v_fee <= 0 or v_fee > 1000 then raise exception 'monto_invalido'; end if;
  update service_requests set status = 'visita_propuesta', visit_fee = v_fee, status_changed_at = now(), updated_at = now()
  where id = r.id;
end $$;

create function respond_quote(p_request_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r service_requests; q quotes; v_to request_status;
begin
  if auth.uid() is null then raise exception 'acceso_denegado'; end if;
  r := lock_request(p_request_id, 'c');
  if r.status <> 'cotizada' then raise exception 'transicion_invalida'; end if;
  select * into q from quotes where request_id = r.id and status = 'vigente' for update;
  if not found then raise exception 'transicion_invalida'; end if;
  if p_accept then
    update quotes set status = 'aceptada' where id = q.id;
    update service_requests set status = 'confirmada', quoted_price = q.price, confirmed_at = now(),
      status_changed_at = now(), updated_at = now() where id = r.id;
    return;
  end if;
  update quotes set status = 'rechazada' where id = q.id;
  if (select count(*) from quotes where request_id = r.id) < 2 then
    v_to := case when q.after_visit then 'visita_realizada' else 'pendiente' end;
  elsif q.after_visit then
    perform close_visit_only(r.id);
    return;
  else
    v_to := 'rechazada';
  end if;
  update service_requests set status = v_to, status_changed_at = now(), updated_at = now() where id = r.id;
end $$;

create function respond_visit(p_request_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r service_requests;
begin
  if auth.uid() is null then raise exception 'acceso_denegado'; end if;
  r := lock_request(p_request_id, 'c');
  if r.status <> 'visita_propuesta' then raise exception 'transicion_invalida'; end if;
  update service_requests set status = case when p_accept then 'visita_agendada' else 'rechazada' end::request_status,
    visit_scheduled_at = case when p_accept then now() end,
    status_changed_at = now(), updated_at = now() where id = r.id;
end $$;

create function advance_request(p_request_id uuid, p_to request_status) returns void
language plpgsql security definer set search_path = public as $$
declare r service_requests;
begin
  if auth.uid() is null then raise exception 'acceso_denegado'; end if;
  r := lock_request(p_request_id, 'p');
  if (r.status, p_to) not in (('visita_agendada','visita_en_camino'), ('visita_en_camino','visita_realizada'),
                              ('confirmada','en_camino'), ('en_camino','en_curso')) then
    raise exception 'transicion_invalida';
  end if;
  update service_requests set status = p_to,
    visit_on_way_at = case when p_to = 'visita_en_camino' then now() else visit_on_way_at end,
    visited_at = case when p_to = 'visita_realizada' then now() else visited_at end,
    on_way_at = case when p_to = 'en_camino' then now() else on_way_at end,
    started_at = case when p_to = 'en_curso' then now() else started_at end,
    status_changed_at = now(), updated_at = now()
  where id = r.id;
end $$;

create function complete_request(p_request_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r service_requests;
begin
  if auth.uid() is null then raise exception 'acceso_denegado'; end if;
  r := lock_request(p_request_id, 'p');
  if r.status <> 'en_curso' then raise exception 'transicion_invalida'; end if;
  update service_requests set status = 'completada', outcome = 'trabajo', final_price = quoted_price,
    commission_rate = (select commission_rate from settings), completed_by = 'proveedor', completed_at = now(),
    status_changed_at = now(), updated_at = now()
  where id = r.id;
end $$;

create function cancel_request(p_request_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r service_requests;
begin
  if auth.uid() is null then raise exception 'acceso_denegado'; end if;
  r := lock_request(p_request_id, 'c');
  -- After a visit, cancelling (any stage) equals closing with visit fee only (spec 5.1).
  if r.status = 'visita_realizada' or (r.visited_at is not null and r.status in ('cotizada','confirmada','en_camino')) then
    perform close_visit_only(r.id);
  elsif r.status in ('pendiente','cotizada','visita_propuesta','visita_agendada','visita_en_camino','confirmada','en_camino') then
    update quotes set status = 'rechazada' where request_id = r.id and status = 'vigente';
    update service_requests set status = 'cancelada', status_changed_at = now(), updated_at = now() where id = r.id;
  else
    raise exception 'transicion_invalida';
  end if;
end $$;

create function report_problem(p_request_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r service_requests;
begin
  if auth.uid() is null then raise exception 'acceso_denegado'; end if;
  r := lock_request(p_request_id, 'c');
  if r.status <> 'en_curso' or r.started_at >= now() - interval '48 hours' then raise exception 'transicion_invalida'; end if;
  update service_requests set status = 'cancelada', flagged = true, status_changed_at = now(), updated_at = now() where id = r.id;
end $$;

create function reject_request(p_request_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r service_requests;
begin
  if auth.uid() is null then raise exception 'acceso_denegado'; end if;
  r := lock_request(p_request_id, 'p');
  if r.status <> 'pendiente' then raise exception 'transicion_invalida'; end if;
  update service_requests set status = 'rechazada', status_changed_at = now(), updated_at = now() where id = r.id;
end $$;

create function get_request_contact(p_request_id uuid)
returns table(client_name text, client_phone text, provider_phone text, address text)
language plpgsql security definer set search_path = public as $$
declare r service_requests; v_open boolean;
begin
  if auth.uid() is null then raise exception 'acceso_denegado'; end if;
  select * into r from service_requests where id = p_request_id;
  if not found or auth.uid() not in (r.client_id, r.provider_id) then raise exception 'acceso_denegado'; end if;
  v_open := r.status in ('visita_agendada','visita_en_camino','visita_realizada','confirmada','en_camino','en_curso','completada')
            or (r.status = 'cotizada' and r.visited_at is not null);
  return query select
    case when v_open then (select full_name from profiles where id = r.client_id) end,
    case when v_open then (select phone from profiles where id = r.client_id) end,
    case when v_open then (select coalesce(pr.whatsapp, p.phone) from profiles p
                           left join providers pr on pr.profile_id = p.id where p.id = r.provider_id) end,
    case when auth.uid() = r.client_id or v_open then r.address end;
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'create_request(bigint,text,bigint,timestamptz,text[])', 'send_quote(uuid,numeric,text)',
    'propose_visit(uuid,numeric)', 'respond_quote(uuid,boolean)', 'respond_visit(uuid,boolean)',
    'advance_request(uuid,request_status)', 'complete_request(uuid)', 'cancel_request(uuid)',
    'report_problem(uuid)', 'reject_request(uuid)', 'get_request_contact(uuid)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  revoke execute on function lock_request(uuid,text), close_visit_only(uuid) from public, anon, authenticated;
end $$;
