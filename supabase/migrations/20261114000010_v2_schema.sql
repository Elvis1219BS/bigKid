-- v2 schema: offerings, addresses, quotes, rebuilt request_status. Test data is wiped.
-- Dropped here and recreated by the v2 RPC/search/jobs migrations: create_request, transition_request,
-- set_final_price, get_request_contact, search_providers, expire_pending_requests, cascade_provider_block
-- (+ trigger providers_block_cascade), provider_commissions. create_review, provider_reviews,
-- anonymize_user are kept but still reference 'aceptada'/provider_services in their bodies (runtime only).
delete from reviews;
delete from service_requests;
drop table provider_services cascade;

drop function create_request(uuid,int,int,text,text,timestamptz,text[]);
drop function transition_request(uuid,request_status,numeric);
drop function set_final_price(uuid,numeric);
drop function get_request_contact(uuid);
drop function search_providers(int,int);
drop function expire_pending_requests();
drop trigger providers_block_cascade on providers;
drop function cascade_provider_block();
drop view provider_commissions;

-- enum rebuild
alter table service_requests alter column status drop default;
alter type request_status rename to request_status_old;
create type request_status as enum ('pendiente','visita_propuesta','visita_agendada','visita_en_camino',
  'visita_realizada','cotizada','confirmada','en_camino','en_curso','completada','rechazada','cancelada','expirada');
alter table service_requests alter column status type request_status using 'pendiente'::request_status;
alter table service_requests alter column status set default 'pendiente';
drop type request_status_old;

create type quote_status as enum ('vigente','aceptada','rechazada','reemplazada','expirada');
create type request_outcome as enum ('trabajo','solo_visita');

-- providers
alter table providers
  add column whatsapp text check (whatsapp ~ '^\+519\d{8}$'),
  add column visit_fee numeric(10,2) check (visit_fee > 0 and visit_fee <= 1000);
-- whatsapp stays ungranted for select (revealed via get_request_contact); visit_fee is public.
grant select (visit_fee) on providers to authenticated;
grant update (whatsapp, visit_fee) on providers to authenticated;

-- offerings (no delete grant: deactivate only)
create table provider_offerings (
  id bigserial primary key,
  provider_id uuid not null references providers(profile_id),
  category_id int not null references categories(id),
  name text not null check (char_length(name) between 3 and 60),
  price numeric(10,2) not null check (price > 0 and price <= 100000),
  description text check (char_length(description) <= 300),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on provider_offerings (provider_id);
create index on provider_offerings (category_id) where active;
alter table provider_offerings enable row level security;
grant select on provider_offerings to authenticated;
grant insert (provider_id, category_id, name, price, description, active),
      update (category_id, name, price, description, active) on provider_offerings to authenticated;
grant usage on sequence provider_offerings_id_seq to authenticated;
create policy po_select on provider_offerings for select to authenticated
  using (provider_id = auth.uid() or exists (select 1 from providers p where p.profile_id = provider_id and p.status = 'aprobado'));
create policy po_insert on provider_offerings for insert to authenticated with check (provider_id = auth.uid());
create policy po_update on provider_offerings for update to authenticated
  using (provider_id = auth.uid()) with check (provider_id = auth.uid());

-- client addresses
create table client_addresses (
  id bigserial primary key,
  client_id uuid not null references profiles(id),
  label text not null check (char_length(label) between 1 and 30),
  address text not null check (btrim(address) <> ''),
  district_id int not null references districts(id),
  reference text,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index client_addresses_one_default on client_addresses (client_id) where is_default;
create index on client_addresses (client_id);
alter table client_addresses enable row level security;
grant select, delete on client_addresses to authenticated;
grant insert (client_id, label, address, district_id, reference),
      update (label, address, district_id, reference) on client_addresses to authenticated;
grant usage on sequence client_addresses_id_seq to authenticated;
create policy ca_select on client_addresses for select to authenticated using (client_id = auth.uid());
create policy ca_insert on client_addresses for insert to authenticated with check (client_id = auth.uid());
create policy ca_update on client_addresses for update to authenticated
  using (client_id = auth.uid()) with check (client_id = auth.uid());
create policy ca_delete on client_addresses for delete to authenticated using (client_id = auth.uid());

-- service_requests
alter table service_requests
  add column offering_id bigint references provider_offerings(id),
  add column offering_name text,
  add column offering_price numeric(10,2) check (offering_price > 0 and offering_price <= 100000),
  add column address_id bigint references client_addresses(id) on delete set null,
  add column visit_fee numeric(10,2) check (visit_fee > 0 and visit_fee <= 1000),
  add column quoted_price numeric(10,2) check (quoted_price > 0 and quoted_price <= 100000),
  add column outcome request_outcome,
  add column flagged boolean not null default false,
  add column status_changed_at timestamptz not null default now(),
  add column visit_scheduled_at timestamptz,
  add column visit_on_way_at timestamptz,
  add column visited_at timestamptz,
  add column confirmed_at timestamptz,
  add column on_way_at timestamptz,
  add column started_at timestamptz,
  add column completed_at timestamptz;
grant select (offering_id, offering_name, offering_price, address_id, visit_fee, quoted_price, outcome, flagged,
              status_changed_at, visit_scheduled_at, visit_on_way_at, visited_at, confirmed_at, on_way_at,
              started_at, completed_at)
  on service_requests to authenticated;

-- quotes (written only via RPC)
create table quotes (
  id bigserial primary key,
  request_id uuid not null references service_requests(id),
  price numeric(10,2) not null check (price > 0 and price <= 100000),
  note text check (char_length(note) <= 200),
  after_visit boolean not null default false,
  status quote_status not null default 'vigente',
  created_at timestamptz not null default now()
);
create index on quotes (request_id);
alter table quotes enable row level security;
grant select on quotes to authenticated;
create policy quotes_select on quotes for select to authenticated
  using (exists (select 1 from service_requests r where r.id = request_id and auth.uid() in (r.client_id, r.provider_id)));
