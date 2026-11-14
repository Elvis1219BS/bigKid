-- Non-blocked providers must have a valid document (plain CHECK lets NULL through).
alter table providers drop constraint providers_check;
alter table providers add constraint providers_document_check check (
  (status = 'bloqueado' and document_number is null)
  or coalesce((type = 'independiente' and document_number ~ '^\d{8}$')
           or (type = 'empresa' and document_number ~ '^(10|20)\d{9}$'), false)
);

alter table profiles enable row level security;
alter table providers enable row level security;
alter table categories enable row level security;
alter table districts enable row level security;
alter table provider_services enable row level security;
alter table provider_districts enable row level security;
alter table service_requests enable row level security;
alter table settings enable row level security;

revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

grant select on categories, districts to authenticated;
grant select, insert (id, role, full_name, phone, consent_version, expo_push_token), update (full_name, phone, expo_push_token) on profiles to authenticated;
grant select (profile_id, type, display_name, bio, photo_url, status, created_at) on providers to authenticated;
grant insert (profile_id, type, display_name, document_number, bio, photo_url),
      update (type, display_name, document_number, bio, photo_url) on providers to authenticated;
grant select, insert, update, delete on provider_services, provider_districts to authenticated;

create policy cat_select on categories for select to authenticated using (true);
create policy dist_select on districts for select to authenticated using (true);

create policy profiles_select on profiles for select to authenticated using (id = auth.uid());
create policy profiles_insert on profiles for insert to authenticated with check (id = auth.uid());
create policy profiles_update on profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy providers_select on providers for select to authenticated
  using (status = 'aprobado' or profile_id = auth.uid());
create policy providers_insert on providers for insert to authenticated
  with check (profile_id = auth.uid() and exists (select 1 from profiles where id = auth.uid() and role = 'proveedor'));
create policy providers_update on providers for update to authenticated
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());

create policy ps_select on provider_services for select to authenticated
  using (provider_id = auth.uid() or exists (select 1 from providers p where p.profile_id = provider_id and p.status = 'aprobado'));
create policy ps_insert on provider_services for insert to authenticated with check (provider_id = auth.uid());
create policy ps_update on provider_services for update to authenticated
  using (provider_id = auth.uid()) with check (provider_id = auth.uid());
create policy ps_delete on provider_services for delete to authenticated using (provider_id = auth.uid());

create policy pd_select on provider_districts for select to authenticated
  using (provider_id = auth.uid() or exists (select 1 from providers p where p.profile_id = provider_id and p.status = 'aprobado'));
create policy pd_insert on provider_districts for insert to authenticated with check (provider_id = auth.uid());
create policy pd_update on provider_districts for update to authenticated
  using (provider_id = auth.uid()) with check (provider_id = auth.uid());
create policy pd_delete on provider_districts for delete to authenticated using (provider_id = auth.uid());

-- Task 4 replaces this via create or replace to add real ratings.
create function search_providers(p_category_id int, p_district_id int)
returns table(provider_id uuid, display_name text, photo_url text, price_from numeric, avg_rating numeric, review_count bigint)
language sql stable security definer set search_path = public as $$
  select p.profile_id, p.display_name, p.photo_url, ps.price_from, null::numeric, 0::bigint
  from providers p
  join provider_services ps on ps.provider_id = p.profile_id and ps.category_id = p_category_id
  join provider_districts pd on pd.provider_id = p.profile_id and pd.district_id = p_district_id
  where p.status = 'aprobado'
  order by 5 desc nulls last, 6 desc
$$;
revoke execute on function search_providers(int, int) from public, anon;
grant execute on function search_providers(int, int) to authenticated;

-- Changing identity data invalidates approval until re-reviewed.
create function providers_reset_status() returns trigger language plpgsql as $$
begin
  if new.status = 'aprobado' and (new.type is distinct from old.type or new.document_number is distinct from old.document_number) then
    new.status := 'pendiente';
  end if;
  return new;
end $$;
create trigger providers_reset_status before update on providers
  for each row execute function providers_reset_status();
