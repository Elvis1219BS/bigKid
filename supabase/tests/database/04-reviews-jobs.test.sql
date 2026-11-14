begin;
select plan(19);

select tests.create_user('cliente', '+51944444441') as c1 \gset
select tests.create_approved_provider(1, 1) as pa \gset
select tests.create_approved_provider(1, 1) as pb \gset

-- Requests: one aceptada, two completada (100, 200)
insert into service_requests(client_id, provider_id, category_id, district_id, description, address, scheduled_at, status, final_price, commission_rate, completed_by)
select :'c1', :'pa', 1, 1, 'x', 'y', now() + interval '1 day', s, p, case when p is not null then 0.10 end, case when p is not null then 'proveedor'::user_role end
from (values ('aceptada'::request_status, null::numeric), ('completada', 100), ('completada', 200)) v(s, p);
select id as r1 from service_requests where status = 'aceptada' and provider_id = :'pa' \gset
select id as r2 from service_requests where final_price = 100 and provider_id = :'pa' \gset
select id as r3 from service_requests where final_price = 200 and provider_id = :'pa' \gset

select tests.authenticate_as(:'c1');
select throws_ok(format($$select create_review(%L,5,'ok')$$, :'r1'), 'resena_no_permitida', 'review on aceptada rejected');
select throws_ok(format($$select create_review(%L,6,'ok')$$, :'r2'), 'calificacion_invalida', 'rating 6 rejected');
select lives_ok(format($$select create_review(%L,4,'bien')$$, :'r2'), 'review on completada');
select throws_ok(format($$select create_review(%L,5,'again')$$, :'r2'), '23505', null, 'duplicate review rejected');
select lives_ok(format($$select create_review(%L,5,null)$$, :'r3'), 'second review');
select throws_ok(format($$insert into reviews(request_id, rating) values (%L, 5)$$, :'r1'), '42501', null, 'no direct insert');
select is((select count(*) from reviews), 2::bigint, 'authenticated can read reviews');
select is((select avg_rating from provider_ratings where provider_id = :'pa'), 4.50, 'avg 4.50');
select is((select avg_rating from search_providers(1,1) where provider_id = :'pa'), 4.50, 'search uses ratings');
select throws_ok('select * from provider_commissions', '42501', null, 'commissions denied to authenticated');
select throws_ok('select expire_pending_requests()', '42501', null, 'expire not callable by authenticated');
reset role;

select tests.authenticate_as(:'pa');
select throws_ok(format($$select transition_request(%L,'completada',150)$$, :'r2'), 'transicion_invalida', 'cannot complete twice');
reset role;

select is((select total_commission from provider_commissions where provider_id = :'pa'), 30.00, 'commission total 30.00');

-- Expiry
insert into service_requests(client_id, provider_id, category_id, district_id, description, address, scheduled_at, created_at)
values (:'c1', :'pb', 1, 1, 'old', 'y', now() + interval '1 day', now() - interval '49 hours'),
       (:'c1', :'pb', 1, 1, 'new', 'y', now() + interval '1 day', now() - interval '47 hours');
select is(expire_pending_requests(), 1, 'expires one');
select is((select count(*) from service_requests where description = 'old' and status = 'expirada'), 1::bigint, '49h expired');
select is((select count(*) from service_requests where description = 'new' and status = 'pendiente'), 1::bigint, '47h untouched');

-- Block cascade: pb has the 47h pendiente; add an aceptada
insert into service_requests(client_id, provider_id, category_id, district_id, description, address, scheduled_at, status)
values (:'c1', :'pb', 1, 1, 'acc', 'y', now() + interval '1 day', 'aceptada');
update providers set status = 'bloqueado' where profile_id = :'pb';
select is((select count(*) from service_requests where provider_id = :'pb' and status = 'cancelada'), 2::bigint, 'pendiente and aceptada cancelled');
update providers set status = 'bloqueado' where profile_id = :'pa';
select is((select count(*) from service_requests where provider_id = :'pa' and status = 'completada'), 2::bigint, 'completada untouched');
select is((select count(*) from cron.job where jobname = 'expire-requests'), 1::bigint, 'cron scheduled');

select * from finish();
rollback;
