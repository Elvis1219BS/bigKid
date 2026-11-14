begin;
select plan(6);

select tests.create_user('cliente', '+51944444471') as c1 \gset
select tests.create_approved_provider(1, 1) as pa \gset
select tests.create_approved_provider(1, 1) as pb \gset

insert into service_requests(client_id, provider_id, category_id, district_id, description, address, scheduled_at, status, final_price, commission_rate, completed_by)
select :'c1', p, 1, 1, 'x', 'y', now() + interval '1 day', 'completada', 100, 0.10, 'proveedor'::user_role
from (values (:'pa'::uuid), (:'pb'::uuid)) v(p);
insert into reviews(request_id, rating, comment)
select id, 5, 'excelente' from service_requests where provider_id = :'pa';
insert into reviews(request_id, rating, comment)
select id, 3, 'regular' from service_requests where provider_id = :'pb';

select throws_ok(format($$select * from provider_reviews(%L)$$, :'pa'), 'acceso_denegado', 'anon denied (no auth.uid)');

select tests.authenticate_as(:'c1');
select is((select comment from provider_reviews(:'pa')), 'excelente', 'approved provider review returned');
select is((select count(*) from provider_reviews(:'pa')), 1::bigint, 'only that provider''s reviews');
select is(pg_get_function_result('provider_reviews(uuid)'::regprocedure), 'TABLE(rating integer, comment text, created_at timestamp with time zone)', 'no client columns');
reset role;

update providers set status = 'pendiente' where profile_id = :'pa';
update providers set status = 'bloqueado' where profile_id = :'pb';
select tests.authenticate_as(:'c1');
select is((select count(*) from provider_reviews(:'pa')), 0::bigint, 'pending provider: empty');
select is((select count(*) from provider_reviews(:'pb')), 0::bigint, 'bloqueado provider: empty');
reset role;

select * from finish();
rollback;
