begin;
select plan(15);

select tests.create_user('cliente', '+51922222221') as c1 \gset
select tests.create_user('cliente', '+51922222222') as c2 \gset
select tests.create_approved_provider(1, 1) as pa \gset
select tests.create_user('proveedor', '+51911111121') as pp \gset
select tests.create_user('proveedor', '+51911111122') as pn \gset
select tests.create_user('proveedor', '+51911111123') as pc \gset
insert into providers(profile_id,type,display_name,document_number,status) values
  (:'pp','independiente','Pend','11111111','pendiente'),
  (:'pn','independiente','NoDist','22222222','aprobado'),
  (:'pc','independiente','OtherCat','33333333','aprobado');
insert into provider_services values (:'pp',1,10),(:'pn',1,10),(:'pc',2,10);
insert into provider_districts values (:'pp',1),(:'pc',1);

select throws_ok(format($$insert into providers(profile_id,type,display_name,document_number,status) values (%L,'independiente','x',null,'pendiente')$$, :'c1'), '23514', null, 'pendiente with null document rejected');

select tests.authenticate_as(:'c1');
select throws_ok(format($$insert into providers(profile_id,type,display_name,document_number) values (%L,'independiente','x','44444444')$$, :'c1'), '42501', null, 'cliente cannot create provider row');
select is((select count(*) from providers where profile_id = :'pp'), 0::bigint, 'pending provider hidden');
select is((select count(*) from providers where profile_id = :'pa'), 1::bigint, 'approved provider visible');
select throws_ok('select document_number from providers', '42501', null, 'document_number not readable');
select is_empty(format($$select 1 from profiles where id = %L$$, :'c2'), 'other profile hidden');
select results_eq(format($$select provider_id from search_providers(1,1) where provider_id in (%L,%L,%L,%L)$$, :'pa',:'pp',:'pn',:'pc'),
  format($$values (%L::uuid)$$, :'pa'), 'search returns only matching approved provider');
select is((select count(*) from search_providers(1,1)), 1::bigint, 'search excludes no-district, no-category, pending');

reset role;
select tests.authenticate_as(:'pa');
select throws_ok($$update providers set status='bloqueado'$$, '42501', null, 'provider cannot change status');
select lives_ok($$update providers set bio='hola'$$, 'provider can update bio');
select is((select status from providers where profile_id = :'pa'), 'aprobado'::provider_status, 'bio update keeps aprobado');
select lives_ok($$update providers set document_number='87654321'$$, 'provider can change document');
select is((select status from providers where profile_id = :'pa'), 'pendiente'::provider_status, 'document change resets to pendiente');
select throws_ok($$truncate settings$$, '42501', null, 'authenticated cannot truncate');

reset role;
set local role anon;
select throws_ok('select * from categories', '42501', null, 'anon denied');

select * from finish();
rollback;
