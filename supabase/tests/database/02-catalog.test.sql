begin;
select plan(32);

select tests.create_user('cliente', '+51922222221') as c1 \gset
select tests.create_user('cliente', '+51922222222') as c2 \gset
select tests.create_approved_provider(1, 1) as pa \gset
select tests.create_user('proveedor', '+51911111121') as pp \gset
select tests.create_user('proveedor', '+51911111122') as pb \gset
insert into providers(profile_id,type,display_name,document_number,status) values
  (:'pp','independiente','Pend','11111111','pendiente'),
  (:'pb','independiente','Otro','22222222','aprobado');
select tests.create_offering(:'pp', 1) as o_pend \gset
select tests.create_offering(:'pb', 1) as o_b \gset
insert into provider_offerings(provider_id, category_id, name, price, active) values (:'pa', 1, 'Inactivo', 60, false);
select tests.create_address(:'c2', 1) as a2 \gset

select throws_ok(format($$insert into providers(profile_id,type,display_name,document_number,status) values (%L,'independiente','x',null,'pendiente')$$, :'c1'), '23514', null, 'pendiente with null document rejected');
select throws_ok(format($$update providers set whatsapp='987654321' where profile_id=%L$$, :'pa'), '23514', null, 'whatsapp without +51 rejected');
select throws_ok(format($$update providers set visit_fee=1001 where profile_id=%L$$, :'pa'), '23514', null, 'visit_fee 1001 rejected');

select tests.authenticate_as(:'c1');
select throws_ok(format($$insert into providers(profile_id,type,display_name,document_number) values (%L,'independiente','x','44444444')$$, :'c1'), '42501', null, 'cliente cannot create provider row');
select is((select count(*) from providers where profile_id = :'pp'), 0::bigint, 'pending provider hidden');
select is((select count(*) from providers where profile_id = :'pa'), 1::bigint, 'approved provider visible');
select throws_ok('select document_number from providers', '42501', null, 'document_number not readable');
select throws_ok('select whatsapp from providers', '42501', null, 'whatsapp not readable');
select is_empty(format($$select 1 from profiles where id = %L$$, :'c2'), 'other profile hidden');
select is((select count(*) from provider_offerings where provider_id = :'pa'), 2::bigint, 'client sees active+inactive offerings of approved provider');
select is((select count(*) from provider_offerings where provider_id = :'pp'), 0::bigint, 'client does not see pending provider offerings');
select is_empty(format($$select 1 from client_addresses where client_id = %L$$, :'c2'), 'other client address hidden');
select is_empty(format($$update client_addresses set label='x' where id=%L returning 1$$, :'a2'), 'cannot update other client address');
select is_empty(format($$delete from client_addresses where id=%L returning 1$$, :'a2'), 'cannot delete other client address');
select lives_ok(format($$insert into client_addresses(client_id,label,address,district_id) values (%L,'Casa','Av 1',1)$$, :'c1'), 'client inserts own address');
select lives_ok($$update client_addresses set label='Oficina'$$, 'client updates own address');
select throws_ok($$update client_addresses set is_default=true$$, '42501', null, 'client cannot set is_default directly');
select lives_ok($$delete from client_addresses$$, 'client deletes own address');
select is((select count(*) from client_addresses), 0::bigint, 'own address gone');

reset role;
select tests.authenticate_as(:'pa');
select throws_ok($$delete from provider_offerings$$, '42501', null, 'provider cannot delete offerings');
select throws_ok(format($$insert into provider_offerings(provider_id,category_id,name,price) values (%L,1,'Robo',50)$$, :'pb'), '42501', null, 'provider cannot insert offering for another provider');
select throws_ok(format($$insert into provider_offerings(provider_id,category_id,name,price) values (%L,1,'Cero',0)$$, :'pa'), '23514', null, 'price 0 rejected');
select throws_ok(format($$insert into provider_offerings(provider_id,category_id,name,price) values (%L,1,'Caro',100001)$$, :'pa'), '23514', null, 'price 100001 rejected');
select lives_ok(format($$update providers set whatsapp='+51987654321', visit_fee=40 where profile_id=%L$$, :'pa'), 'provider edits whatsapp and visit_fee');
select throws_ok($$truncate settings$$, '42501', null, 'authenticated cannot truncate');
select throws_ok($$update providers set status='bloqueado'$$, '42501', null, 'provider cannot change status');
select lives_ok($$update providers set bio='hola'$$, 'provider can update bio');
select is((select status from providers where profile_id = :'pa'), 'aprobado'::provider_status, 'bio update keeps aprobado');
select lives_ok($$update providers set document_number='87654321'$$, 'provider can change document');
select is((select status from providers where profile_id = :'pa'), 'pendiente'::provider_status, 'document change resets to pendiente');

reset role;
select throws_ok(format($$insert into client_addresses(client_id,label,address,district_id,is_default) values (%L,'Otra','Av 2',1,true)$$, :'c2'), '23505', null, 'second default address rejected');

reset role;
set local role anon;
select throws_ok('select * from categories', '42501', null, 'anon denied');

select * from finish();
rollback;
