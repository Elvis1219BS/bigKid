begin;
select plan(14);

select tests.create_user('cliente', '+51944444451') as c1 \gset
select tests.create_approved_provider(1, 1) as pa \gset

insert into service_requests(client_id, provider_id, category_id, district_id, description, address, scheduled_at, status, final_price, commission_rate, completed_by)
select :'c1', :'pa', 1, 1, 'x', 'Av. Lima 123', now() + interval '1 day', s, p, case when p is not null then 0.10 end, case when p is not null then 'proveedor'::user_role end
from (values ('pendiente'::request_status, null::numeric), ('aceptada', null), ('completada', 100)) v(s, p);
select id as rc from service_requests where status = 'completada' \gset
select tests.authenticate_as(:'c1');
select create_review(:'rc', 5, 'excelente');
reset role;

-- Client with its own open request to another provider
select tests.create_approved_provider(1, 1) as pb \gset
insert into service_requests(client_id, provider_id, category_id, district_id, description, address, scheduled_at)
values (:'c1', :'pb', 1, 1, 'mine', 'Calle 5', now() + interval '1 day');
update service_requests set photo_urls = array[:'c1' || '/a.jpg'] where client_id = :'c1';

select is((select count(*) from search_providers(1,1) where provider_id = :'pa'), 1::bigint, 'provider searchable before');

select tests.authenticate_as(:'pa');
select throws_ok(format($$select anonymize_user(%L)$$, :'pa'), '42501', null, 'authenticated cannot anonymize');
reset role;

select lives_ok(format($$select anonymize_user(%L)$$, :'pa'), 'anonymize provider');
select lives_ok(format($$select anonymize_user(%L)$$, :'c1'), 'anonymize client');

select is((select count(*) from service_requests where provider_id = :'pa' and status in ('pendiente','aceptada')), 0::bigint, 'open requests cancelled');
select is((select count(*) from service_requests where provider_id = :'pa' and status = 'cancelada'), 2::bigint, 'two cancelada');
select is((select final_price from service_requests where id = :'rc'), 100.00, 'completada keeps price');
select is((select count(*) from reviews where request_id = :'rc'), 1::bigint, 'review kept');
select is((select count(*) from search_providers(1,1) where provider_id = :'pa'), 0::bigint, 'provider not searchable');
select is((select document_number from providers where profile_id = :'pa'), null, 'document_number null');
select is((select full_name from profiles where id = :'pa'), 'Usuario eliminado', 'profile anonymized');
select is((select count(*) from provider_services where provider_id = :'pa'), 0::bigint, 'services deleted');
select is((select count(*) from service_requests where client_id = :'c1' and (address is not null or status in ('pendiente','aceptada'))), 0::bigint, 'client side: addresses nulled, open cancelled');
select is((select count(*) from service_requests where client_id = :'c1' and cardinality(photo_urls) > 0), 0::bigint, 'client photo_urls purged');

select * from finish();
rollback;
