begin;
select plan(17);

select tests.create_user('cliente', '+51944444451') as c1 \gset
select tests.create_approved_provider(1, 1) as pa \gset
select tests.create_approved_provider(1, 1) as pb \gset
update providers set whatsapp = '+51966666666' where profile_id = :'pa';
select tests.create_address(:'c1', 1) as a1 \gset

insert into service_requests(client_id, provider_id, category_id, district_id, description, address, scheduled_at, status, final_price, commission_rate, completed_by)
select :'c1', :'pa', 1, 1, s::text, 'Av. Lima 123', now() + interval '1 day', s, p, case when p is not null then 0.10 end, case when p is not null then 'proveedor'::user_role end
from (values ('pendiente'::request_status, null::numeric), ('en_curso', null), ('cotizada', null), ('completada', 100)) v(s, p);
select id as rc from service_requests where status = 'completada' \gset
select tests.authenticate_as(:'c1');
select create_review(:'rc', 5, 'excelente');
reset role;

insert into service_requests(client_id, provider_id, category_id, district_id, description, address, scheduled_at, address_id)
values (:'c1', :'pb', 1, 1, 'mine', 'Calle 5', now() + interval '1 day', :a1);
update service_requests set photo_urls = array[:'c1' || '/a.jpg'] where client_id = :'c1';

select is((select count(*) from search_providers(1,1) where provider_id = :'pa'), 1::bigint, 'provider searchable before');

select tests.authenticate_as(:'pa');
select throws_ok(format($$select anonymize_user(%L)$$, :'pa'), '42501', null, 'authenticated cannot anonymize');
reset role;

select lives_ok(format($$select anonymize_user(%L)$$, :'pa'), 'anonymize provider');
select lives_ok(format($$select anonymize_user(%L)$$, :'c1'), 'anonymize client');

select is((select count(*) from service_requests where provider_id = :'pa' and status not in ('cancelada','completada')), 0::bigint, 'non-terminal cancelled');
select is((select count(*) from service_requests where provider_id = :'pa' and status = 'cancelada'), 3::bigint, 'three cancelada');
select is((select final_price from service_requests where id = :'rc'), 100.00, 'completada keeps price');
select is((select count(*) from reviews where request_id = :'rc'), 1::bigint, 'review kept');
select is((select count(*) from search_providers(1,1) where provider_id = :'pa'), 0::bigint, 'provider not searchable');
select is((select document_number from providers where profile_id = :'pa'), null, 'document_number null');
select is((select whatsapp from providers where profile_id = :'pa'), null, 'whatsapp null');
select is((select full_name from profiles where id = :'pa'), 'Usuario eliminado', 'profile anonymized');
select is((select count(*) from provider_offerings where provider_id = :'pa' and active), 0::bigint, 'offerings deactivated');
select is((select count(*) from provider_districts where provider_id = :'pa'), 0::bigint, 'districts deleted');
select is((select count(*) from client_addresses where client_id = :'c1'), 0::bigint, 'client addresses deleted');
select is((select count(*) from service_requests where client_id = :'c1' and (address is not null or status = 'pendiente')), 0::bigint, 'client side: address nulled, open cancelled');
select is((select count(*) from service_requests where client_id = :'c1' and cardinality(photo_urls) > 0), 0::bigint, 'client photo_urls purged');

select * from finish();
rollback;
