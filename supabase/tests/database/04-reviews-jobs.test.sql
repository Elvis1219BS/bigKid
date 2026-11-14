begin;
select plan(37);

select tests.create_user('cliente', '+51944444441') as c1 \gset
select tests.create_user('cliente', '+51944444442') as c2 \gset
select tests.create_approved_provider(1, 1) as pa \gset
select tests.create_approved_provider(1, 1) as pb \gset
select tests.create_approved_provider(1, 1) as pc \gset
update providers set visit_fee = 30, whatsapp = '+51977777777' where profile_id = :'pa';
update provider_offerings set price = 120 where provider_id = :'pa';
select tests.create_offering(:'pa', 1, 80) \gset
update provider_offerings set active = false where provider_id = :'pb';

-- search_providers
select tests.authenticate_as(:'c1');
select is((select min_price from search_providers(1,1) where provider_id = :'pa'), 80.00, 'min_price is lowest active offering');
select is((select visit_fee from search_providers(1,1) where provider_id = :'pa'), 30.00, 'visit_fee included');
select is((select count(*) from search_providers(1,1) where provider_id = :'pb'), 0::bigint, 'inactive-only provider excluded');
reset role;

-- get_my_provider_contact
select tests.authenticate_as(:'pa');
select is((select whatsapp from get_my_provider_contact()), '+51977777777', 'provider reads own whatsapp');
select is((select visit_fee from get_my_provider_contact()), 30.00, 'provider reads own visit_fee');
reset role;
select tests.authenticate_as(:'c1');
select is((select count(*) from get_my_provider_contact()), 0::bigint, 'client gets empty contact');
reset role;

-- addresses: first becomes default, set_default_address, delete promotes
select tests.authenticate_as(:'c1');
insert into client_addresses(client_id, label, address, district_id) values (:'c1', 'Casa', 'Av 1', 1);
insert into client_addresses(client_id, label, address, district_id) values (:'c1', 'Oficina', 'Av 2', 1);
insert into client_addresses(client_id, label, address, district_id) values (:'c1', 'Otra', 'Av 3', 1);
select is((select label from client_addresses where is_default), 'Casa', 'first address is default');
select is((select count(*) from client_addresses where is_default), 1::bigint, 'only one default');
select id as ao from client_addresses where label = 'Oficina' \gset
select id as ac from client_addresses where label = 'Casa' \gset
select lives_ok(format('select set_default_address(%s)', :ao), 'set_default_address');
select is((select label from client_addresses where is_default), 'Oficina', 'default switched');
reset role;
select id as ax from client_addresses where client_id = :'c1' and label = 'Otra' \gset
select tests.authenticate_as(:'c2');
select throws_ok(format('select set_default_address(%s)', :ao), 'direccion_invalida', 'foreign address rejected');
reset role;
select tests.authenticate_as(null);
select throws_ok(format('select set_default_address(%s)', :ao), 'acceso_denegado', 'anon denied');
reset role;
select tests.authenticate_as(:'c1');
delete from client_addresses where id = :ao;
select is((select label from client_addresses where is_default), 'Otra', 'delete default promotes newest remaining');
reset role;

-- reviews on trabajo and solo_visita completions
insert into service_requests(client_id, provider_id, category_id, district_id, description, address, scheduled_at,
  status, outcome, final_price, commission_rate, completed_by, completed_at)
values (:'c1', :'pa', 1, 1, 'job', 'y', now() + interval '1 day', 'completada', 'trabajo', 100, 0.10, 'proveedor', '2026-11-01 03:00+00'),
       (:'c1', :'pa', 1, 1, 'visit', 'y', now() + interval '1 day', 'completada', 'solo_visita', 30, 0.10, 'proveedor', '2026-10-10 12:00+00'),
       (:'c1', :'pa', 1, 1, 'open', 'y', now() + interval '1 day', 'confirmada', null, null, null, null, null);
select id as r1 from service_requests where description = 'job' \gset
select id as r2 from service_requests where description = 'visit' \gset
select id as r3 from service_requests where description = 'open' \gset
select tests.authenticate_as(:'c1');
select throws_ok(format($$select create_review(%L,5,'ok')$$, :'r3'), 'resena_no_permitida', 'review on non-completada rejected');
select throws_ok(format($$select create_review(%L,6,'ok')$$, :'r1'), 'calificacion_invalida', 'rating 6 rejected');
select lives_ok(format($$select create_review(%L,4,'bien')$$, :'r1'), 'review on trabajo');
select throws_ok(format($$select create_review(%L,5,'again')$$, :'r1'), '23505', null, 'duplicate review rejected');
select lives_ok(format($$select create_review(%L,5,null)$$, :'r2'), 'review on solo_visita');
select throws_ok(format($$insert into reviews(request_id, rating) values (%L, 5)$$, :'r3'), '42501', null, 'no direct insert');
select is((select avg_rating from provider_ratings where provider_id = :'pa'), 4.50, 'avg 4.50');
select is((select avg_rating from search_providers(1,1) where provider_id = :'pa'), 4.50, 'search uses ratings');
select throws_ok('select * from provider_commissions', '42501', null, 'commissions denied to authenticated');
select throws_ok('select expire_pending_requests()', '42501', null, 'expire not callable by authenticated');
reset role;

-- commissions: both in October Lima (first completed 22:00 Oct 31 Lima)
select is((select (month::text || jobs || visit_only_jobs || total_final_price || total_commission) from provider_commissions where provider_id = :'pa'),
  '2026-10-0121130.0013.000000', 'commissions: Lima month, trabajo + solo_visita');

-- Expiry
insert into service_requests(client_id, provider_id, category_id, district_id, description, address, scheduled_at,
  status, visit_fee, visited_at, status_changed_at)
values (:'c1', :'pb', 1, 1, 'e1', 'y', now() + interval '1 day', 'pendiente', null, null, now() - interval '49 hours'),
       (:'c1', :'pb', 1, 1, 'e2', 'y', now() + interval '1 day', 'pendiente', null, null, now() - interval '47 hours'),
       (:'c1', :'pb', 1, 1, 'e3', 'y', now() + interval '1 day', 'visita_propuesta', 30, null, now() - interval '49 hours'),
       (:'c1', :'pb', 1, 1, 'e4', 'y', now() + interval '1 day', 'cotizada', 30, now() - interval '3 days', now() - interval '49 hours'),
       (:'c1', :'pb', 1, 1, 'e5', 'y', now() + interval '1 day', 'cotizada', null, null, now() - interval '49 hours'),
       (:'c1', :'pb', 1, 1, 'e6', 'y', now() + interval '1 day', 'confirmada', null, null, now() - interval '49 hours');
insert into quotes(request_id, price) select id, 90 from service_requests where description in ('e4','e5');
select is(expire_pending_requests(), 4, 'expires four');
select is((select status::text from service_requests where description = 'e1'), 'expirada', 'pendiente 49h expired');
select is((select status::text from service_requests where description = 'e2'), 'pendiente', 'pendiente 47h untouched');
select is((select status::text from service_requests where description = 'e3'), 'expirada', 'visita_propuesta 49h expired');
select is((select status::text || outcome::text from service_requests where description = 'e4'), 'completadasolo_visita', 'post-visit cotizada closes visit-only');
select is((select q.status::text from quotes q join service_requests r on r.id = q.request_id where r.description = 'e4'), 'expirada', 'post-visit quote ends expirada');
select is((select (final_price = visit_fee and commission_rate is not null) from service_requests where description = 'e4'), true, 'visit-only price and commission stamped');
select is((select status::text from service_requests where description = 'e5'), 'expirada', 'cotizada 49h expired');
select is((select q.status::text from quotes q join service_requests r on r.id = q.request_id where r.description = 'e5'), 'expirada', 'vigente quote expired');
select is((select status::text from service_requests where description = 'e6'), 'confirmada', 'confirmada untouched');

-- Block cascade
insert into service_requests(client_id, provider_id, category_id, district_id, description, address, scheduled_at, status)
select :'c1', :'pc', 1, 1, s::text, 'y', now() + interval '1 day', s
from unnest(array['pendiente','en_curso','cotizada','completada']::request_status[]) s;
update providers set status = 'bloqueado' where profile_id = :'pc';
select is((select count(*) from service_requests where provider_id = :'pc' and status = 'cancelada'), 3::bigint, 'block cancels non-terminal incl. en_curso');
select is((select count(*) from service_requests where provider_id = :'pc' and status = 'completada'), 1::bigint, 'completada untouched');
select is((select count(*) from cron.job where jobname = 'expire-requests'), 1::bigint, 'cron scheduled');

select * from finish();
rollback;
