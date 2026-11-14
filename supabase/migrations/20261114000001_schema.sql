create extension if not exists pg_cron;

create type user_role as enum ('cliente','proveedor');
create type provider_type as enum ('independiente','empresa');
create type provider_status as enum ('pendiente','aprobado','bloqueado');
create type request_status as enum ('pendiente','aceptada','rechazada','cancelada','expirada','completada');

-- No FK to auth.users: profile survives auth deletion (anonymized later).
create table profiles (
  id uuid primary key,
  role user_role not null,
  full_name text not null,
  phone text not null check (phone ~ '^\+519\d{8}$'),
  consent_version text not null,
  consent_at timestamptz not null default now(),
  expo_push_token text,
  created_at timestamptz not null default now()
);

create table providers (
  profile_id uuid primary key references profiles(id),
  type provider_type not null,
  display_name text not null,
  document_number text,
  bio text,
  photo_url text,
  status provider_status not null default 'pendiente',
  created_at timestamptz not null default now(),
  check (
    (document_number is null and status = 'bloqueado')
    or (type = 'independiente' and document_number ~ '^\d{8}$')
    or (type = 'empresa' and document_number ~ '^(10|20)\d{9}$')
  )
);

create table categories (id serial primary key, name text unique not null, icon text);
create table districts (id serial primary key, name text unique not null);

create table provider_services (
  provider_id uuid references providers(profile_id),
  category_id int references categories(id),
  price_from numeric(10,2) not null check (price_from > 0),
  description text,
  primary key (provider_id, category_id)
);

create table provider_districts (
  provider_id uuid references providers(profile_id),
  district_id int references districts(id),
  primary key (provider_id, district_id)
);

create table service_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references profiles(id),
  provider_id uuid not null references providers(profile_id),
  category_id int not null references categories(id),
  district_id int not null references districts(id),
  description text not null,
  address text,
  scheduled_at timestamptz not null,
  status request_status not null default 'pendiente',
  photo_urls text[] not null default '{}' check (cardinality(photo_urls) <= 3),
  final_price numeric(10,2) check (final_price > 0 and final_price <= 100000),
  commission_rate numeric(5,4),
  completed_by user_role,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table settings (
  id boolean primary key default true check (id),
  commission_rate numeric(5,4) not null default 0.10,
  privacy_policy_version text not null default 'v1'
);
insert into settings default values;

-- Storage
insert into storage.buckets (id, name, public) values
  ('avatars', 'avatars', true),
  ('request-photos', 'request-photos', false)
on conflict (id) do nothing;

create policy "request-photos insert own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'request-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "request-photos read parties" on storage.objects for select to authenticated
  using (bucket_id = 'request-photos' and exists (
    select 1 from public.service_requests r
    where name = any (r.photo_urls) and auth.uid() in (r.client_id, r.provider_id)));
