create table reviews (
  request_id uuid primary key references service_requests(id),
  rating int not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);
alter table reviews enable row level security;
grant select on reviews to authenticated;
create policy reviews_select on reviews for select to authenticated using (true);

create function create_review(p_request_id uuid, p_rating int, p_comment text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'acceso_denegado'; end if;
  if not exists (select 1 from service_requests where id = p_request_id and client_id = auth.uid() and status = 'completada') then
    raise exception 'resena_no_permitida';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'calificacion_invalida'; end if;
  insert into reviews (request_id, rating, comment) values (p_request_id, p_rating, p_comment);
end $$;
revoke execute on function create_review(uuid, int, text) from public, anon;
grant execute on function create_review(uuid, int, text) to authenticated;

create view provider_ratings as
  select r.provider_id, round(avg(rv.rating), 2)::numeric(3,2) as avg_rating, count(*) as review_count
  from reviews rv join service_requests r on r.id = rv.request_id
  group by r.provider_id;
grant select on provider_ratings to authenticated;

create view provider_commissions as
  select p.profile_id as provider_id, p.display_name, date_trunc('month', r.updated_at)::date as month,
         count(*) as jobs,
         sum(r.final_price) as total_final_price,
         sum(r.final_price * r.commission_rate) as total_commission,
         count(*) filter (where r.final_price is null) as jobs_missing_price
  from service_requests r join providers p on p.profile_id = r.provider_id
  where r.status = 'completada'
  group by p.profile_id, p.display_name, date_trunc('month', r.updated_at);
revoke all on provider_commissions from anon, authenticated;

create or replace function search_providers(p_category_id int, p_district_id int)
returns table(provider_id uuid, display_name text, photo_url text, price_from numeric, avg_rating numeric, review_count bigint)
language sql stable security definer set search_path = public as $$
  select p.profile_id, p.display_name, p.photo_url, ps.price_from, pr.avg_rating, coalesce(pr.review_count, 0)
  from providers p
  join provider_services ps on ps.provider_id = p.profile_id and ps.category_id = p_category_id
  join provider_districts pd on pd.provider_id = p.profile_id and pd.district_id = p_district_id
  left join provider_ratings pr on pr.provider_id = p.profile_id
  where p.status = 'aprobado'
  order by 5 desc nulls last, 6 desc
$$;
revoke execute on function search_providers(int, int) from public, anon;
grant execute on function search_providers(int, int) to authenticated;

create function expire_pending_requests() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update service_requests set status = 'expirada', updated_at = now()
  where status = 'pendiente' and created_at + interval '48 hours' < now();
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function expire_pending_requests() from public, anon, authenticated;

create function cascade_provider_block() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update service_requests set status = 'cancelada', updated_at = now()
  where provider_id = new.profile_id and status in ('pendiente', 'aceptada');
  return null;
end $$;
create trigger providers_block_cascade after update of status on providers
  for each row when (new.status = 'bloqueado' and old.status <> 'bloqueado')
  execute function cascade_provider_block();

select cron.schedule('expire-requests', '0 * * * *', 'select expire_pending_requests()');
