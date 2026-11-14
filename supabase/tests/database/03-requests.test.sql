begin;
select plan(41);

select tests.create_user('cliente', '+51933333331') as c1 \gset
select tests.create_user('cliente', '+51933333332') as c3 \gset
select tests.create_approved_provider(1, 1) as pb \gset
select tests.create_approved_provider(1, 1) as pa \gset
select tests.create_user('proveedor', '+51911111131') as pp \gset
insert into providers(profile_id,type,display_name,document_number,status) values (:'pp','independiente','Pend','11111131','pendiente');
insert into provider_services values (:'pp',1,10);

select tests.authenticate_as(:'c1');
select create_request(:'pa',1,1,'Fuga','Av. Lima 123', now() + interval '1 day', null) as r1 \gset
select is((select status from service_requests where id = :'r1'), 'pendiente'::request_status, 'request created pendiente');
select is((select count(*) from service_requests), 1::bigint, 'party can see its row');
select throws_ok(format($$select create_request(%L,1,1,'x','y', now() + interval '1 day', '{}')$$, :'pp'), 'proveedor_no_disponible', 'pending provider rejected');
select throws_ok(format($$select create_request(%L,2,1,'x','y', now() + interval '1 day', '{}')$$, :'pa'), 'proveedor_no_disponible', 'category not offered rejected');
select throws_ok(format($$select create_request(%L,1,1,'x','y', now() - interval '1 day', '{}')$$, :'pa'), 'fecha_invalida', 'past date rejected');
select throws_ok(format($$select create_request(%L,1,1,' ','y', now() + interval '1 day', '{}')$$, :'pa'), 'datos_incompletos', 'empty description rejected');
select throws_ok(format($$select create_request(%L,1,1,'x','y', now() + interval '1 day', '{}')$$, :'c3'), 'proveedor_no_disponible', 'client as provider rejected');
select throws_ok($$insert into service_requests(client_id,provider_id,category_id,district_id,description,scheduled_at) select client_id,provider_id,1,1,'x',now() from service_requests$$, '42501', null, 'no direct insert');
select throws_ok(format($$update service_requests set status='completada' where id=%L$$, :'r1'), '42501', null, 'no direct update');

reset role;
select tests.authenticate_as(:'pa');
select throws_ok('select address from service_requests', '42501', null, 'provider cannot read address column');
select is((select client_phone || coalesce(address,'-') || coalesce(provider_phone,'-') from get_request_contact(:'r1')), null, 'pendiente: provider sees no contact');
select throws_ok(format($$select create_request(%L,1,1,'x','y', now() + interval '1 day', '{}')$$, :'pa'), 'acceso_denegado', 'provider cannot create request');

reset role;
select tests.authenticate_as(:'c1');
select throws_ok(format($$select transition_request(%L,'aceptada')$$, :'r1'), 'transicion_invalida', 'client cannot accept');
select is((select address from get_request_contact(:'r1')), 'Av. Lima 123', 'client gets address while pendiente');
select is((select provider_phone from get_request_contact(:'r1')), null, 'client no provider phone while pendiente');

reset role;
select tests.authenticate_as(:'pa');
select throws_ok(format($$select transition_request(%L,'cancelada')$$, :'r1'), 'transicion_invalida', 'provider cannot cancel');
select lives_ok(format($$select transition_request(%L,'aceptada')$$, :'r1'), 'provider accepts');
select is((select client_phone || address from get_request_contact(:'r1')), '+51933333331Av. Lima 123', 'provider sees client phone and address');

reset role;
select tests.authenticate_as(:'c1');
select is((select provider_phone from get_request_contact(:'r1')), '+51987654321', 'client sees provider phone');

reset role;
select tests.authenticate_as(:'c3');
select throws_ok(format($$select * from get_request_contact(%L)$$, :'r1'), 'acceso_denegado', 'third user denied contact');
select is((select count(*) from service_requests), 0::bigint, 'third user sees no rows');

reset role;
select tests.authenticate_as(:'pa');
select throws_ok(format($$select transition_request(%L,'completada')$$, :'r1'), 'monto_requerido', 'price required');
select lives_ok(format($$select transition_request(%L,'completada',150)$$, :'r1'), 'provider completes with price');
select is((select commission_rate || completed_by::text || status::text from service_requests where id = :'r1'), '0.1000proveedorcompletada', 'completion fields set');

reset role;
select tests.authenticate_as(:'c1');
select create_request(:'pa',1,1,'Otro','Calle 2', now() + interval '1 day', '{}') as r2 \gset
reset role;
update service_requests set status = 'expirada' where id = :'r2';
select tests.authenticate_as(:'pa');
select throws_ok(format($$select transition_request(%L,'aceptada')$$, :'r2'), 'transicion_invalida', 'expirada cannot be accepted');

reset role;
select tests.authenticate_as(:'c1');
select create_request(:'pa',1,1,'Tercero','Calle 3', now() + interval '1 day', '{}') as r3 \gset
reset role;
select tests.authenticate_as(:'pa');
select transition_request(:'r3','aceptada');
reset role;
select tests.authenticate_as(:'c1');
select transition_request(:'r3','completada');
select is((select final_price from service_requests where id = :'r3'), null, 'client completion leaves price null');

reset role;
select tests.authenticate_as(:'pa');
select lives_ok(format($$select set_final_price(%L, 80)$$, :'r3'), 'set_final_price works once');
select throws_ok(format($$select set_final_price(%L, 90)$$, :'r3'), 'transicion_invalida', 'second set_final_price throws');

reset role;
select tests.authenticate_as(:'c1');
select throws_ok(format($$select create_request(%L,1,1,'x','y', now() + interval '1 day', array[%L])$$, :'pa', :'c3' || '/v.jpg'), 'datos_incompletos', 'foreign photo path rejected');
select throws_ok(format($$select create_request(%L,1,1,'x','y', now() + interval '1 day', array[%L,%L,%L,%L])$$, :'pa', :'c1'||'/1', :'c1'||'/2', :'c1'||'/3', :'c1'||'/4'), 'datos_incompletos', 'more than 3 photos rejected');
select throws_ok(format($$select create_request(%L,1,2,'x','y', now() + interval '1 day', '{}')$$, :'pa'), 'proveedor_no_disponible', 'district not covered rejected');
select create_request(:'pa',1,1,'R4','Calle 4', now() + interval '1 day', '{}') as r4 \gset
select create_request(:'pa',1,1,'R5','Calle 5', now() + interval '1 day', '{}') as r5 \gset
select create_request(:'pa',1,1,'R6','Calle 6', now() + interval '1 day', '{}') as r6 \gset

reset role;
select tests.authenticate_as(:'pa');
select transition_request(:'r4','aceptada');
select transition_request(:'r5','aceptada');
select lives_ok(format($$select transition_request(%L,'rechazada')$$, :'r6'), 'provider rejects pendiente');
select is((select status from service_requests where id = :'r6'), 'rechazada'::request_status, 'status rechazada');
select throws_ok(format($$select transition_request(%L,'completada',100001)$$, :'r5'), 'monto_invalido', 'price over limit rejected');

reset role;
select tests.authenticate_as(:'pb');
select throws_ok(format($$select transition_request(%L,'aceptada')$$, :'r6'), 'transicion_invalida', 'uninvolved provider cannot transition');
select throws_ok(format($$select set_final_price(%L, 50)$$, :'r4'), 'transicion_invalida', 'other provider cannot set price');

reset role;
select tests.authenticate_as(:'c1');
select transition_request(:'r4','completada');
select lives_ok(format($$select transition_request(%L,'cancelada')$$, :'r5'), 'client cancels accepted');
select is((select status from service_requests where id = :'r5'), 'cancelada'::request_status, 'status cancelada');
select throws_ok(format($$select set_final_price(%L, 50)$$, :'r4'), 'transicion_invalida', 'client cannot set price');

reset role;
select tests.authenticate_as(:'pa');
select throws_ok(format($$select set_final_price(%L, 0)$$, :'r4'), 'monto_invalido', 'price zero rejected');

reset role;
select set_config('role','authenticated',true), set_config('request.jwt.claims',null,true);
select throws_ok(format($$select create_request(%L,1,1,'x','y', now() + interval '1 day', '{}')$$, :'pa'), 'acceso_denegado', 'null uid rejected');

select * from finish();
rollback;
