begin;
select plan(11);

select tests.create_user('proveedor', '+51911111111') as p1 \gset
select tests.create_user('proveedor', '+51911111112') as p2 \gset
select tests.create_user('proveedor', '+51911111113') as p3 \gset
select tests.create_user('proveedor', '+51911111114') as p4 \gset
select tests.create_user('proveedor', '+51911111115') as p5 \gset
select tests.create_user('cliente', '+51922222222') as c1 \gset

select throws_ok(format($$insert into providers(profile_id,type,display_name,document_number) values (%L,'independiente','x','1234567')$$, :'p1'), '23514', null, 'dni 7 digits rejected');
select throws_ok(format($$insert into providers(profile_id,type,display_name,document_number) values (%L,'independiente','x','123456789')$$, :'p1'), '23514', null, 'dni 9 digits rejected');
select lives_ok(format($$insert into providers(profile_id,type,display_name,document_number) values (%L,'independiente','x','12345678')$$, :'p1'), 'dni 8 digits ok');
select lives_ok(format($$insert into providers(profile_id,type,display_name,document_number) values (%L,'empresa','x','20123456789')$$, :'p2'), 'ruc 20 ok');
select throws_ok(format($$insert into providers(profile_id,type,display_name,document_number) values (%L,'empresa','x','30123456789')$$, :'p3'), '23514', null, 'ruc 30 rejected');

select throws_ok($$insert into profiles(id,role,full_name,phone,consent_version) values (gen_random_uuid(),'cliente','x','987654321','v1')$$, '23514', null, 'phone without +51 rejected');
select lives_ok($$insert into profiles(id,role,full_name,phone,consent_version) values (gen_random_uuid(),'cliente','x','+51987654321','v1')$$, 'valid phone ok');

select throws_ok(format($$insert into service_requests(client_id,provider_id,category_id,district_id,description,scheduled_at,photo_urls) values (%L,%L,1,1,'d',now(),array['a','b','c','d'])$$, :'c1', :'p1'), '23514', null, '4 photos rejected');
select throws_ok(format($$insert into service_requests(client_id,provider_id,category_id,district_id,description,scheduled_at,final_price) values (%L,%L,1,1,'d',now(),0)$$, :'c1', :'p1'), '23514', null, 'final_price 0 rejected');

select is((select count(*) from districts), 43::bigint, '43 districts');
select ok((select count(*) from categories) >= 5, 'categories seeded');

select * from finish();
rollback;
