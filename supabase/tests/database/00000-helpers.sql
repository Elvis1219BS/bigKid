-- Not wrapped in a transaction: helpers persist for later test files.
create extension if not exists pgtap with schema extensions;
create schema if not exists tests;

create or replace function tests.create_user(p_role user_role, p_phone text default '+51987654321')
returns uuid language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
  values (v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
          v_id || '@test.local', now(), now());
  insert into public.profiles (id, role, full_name, phone, consent_version)
  values (v_id, p_role, 'Test ' || p_role, p_phone, 'v1');
  return v_id;
end $$;

create or replace function tests.authenticate_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

create or replace function tests.clear_authentication() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', null, true);
end $$;

create or replace function tests.create_approved_provider(p_category int, p_district int)
returns uuid language plpgsql as $$
declare v_id uuid := tests.create_user('proveedor');
begin
  insert into public.providers (profile_id, type, display_name, document_number, status)
  values (v_id, 'independiente', 'Proveedor Test', '12345678', 'aprobado');
  insert into public.provider_services (provider_id, category_id, price_from) values (v_id, p_category, 50);
  insert into public.provider_districts (provider_id, district_id) values (v_id, p_district);
  return v_id;
end $$;

select plan(1);
select pass('helpers loaded');
select * from finish();
