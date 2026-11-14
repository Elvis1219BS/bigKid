begin;
select plan(63);

select tests.create_user('cliente', '+51933333331') as c1 \gset
select tests.create_user('cliente', '+51933333332') as c2 \gset
select tests.create_approved_provider(1, 1) as pa \gset
select tests.create_approved_provider(1, 1) as pb \gset
update providers set whatsapp = '+51988888888', visit_fee = 30 where profile_id = :'pa';
update providers set visit_fee = null where profile_id = :'pb';
select tests.create_offering(:'pa', 1, 80) as o1 \gset
select tests.create_offering(:'pb', 1, 80) as ob \gset
select tests.create_address(:'c1', 1) as a1 \gset
select tests.create_address(:'c2', 1) as a2 \gset
select tests.create_user('cliente', '+51933333333') as c3 \gset



-- create_request validations
reset role;
select tests.authenticate_as(:'c1');
select throws_ok(format($$select create_request(%s,'x',%s,now()+interval '1 day','{}')$$, :o1, :a2), 'direccion_invalida', 'foreign address');
select throws_ok(format($$select create_request(%s,'x',%s,now()-interval '1 day','{}')$$, :o1, :a1), 'fecha_invalida', 'past date');
select throws_ok(format($$select create_request(%s,' ',%s,now()+interval '1 day','{}')$$, :o1, :a1), 'datos_incompletos', 'empty description');
select throws_ok(format($$select create_request(%s,'x',%s,now()+interval '1 day',array['a/1','a/2','a/3','a/4'])$$, :o1, :a1), 'datos_incompletos', '>3 photos');
select throws_ok(format($$select create_request(%s,'x',%s,now()+interval '1 day',array['other/1.jpg'])$$, :o1, :a1), 'datos_incompletos', 'foreign photo');
reset role;
reset role;
select tests.authenticate_as(null);
select throws_ok(format($$select create_request(%s,'x',%s,now()+interval '1 day','{}')$$, :o1, :a1), 'acceso_denegado', 'anon denied');

-- direct happy path
reset role;
update client_addresses set reference = 'Piso 2' where id = :a1;
select tests.authenticate_as(:'c1');
select create_request(:o1, 'Arreglar fuga', :a1, now() + interval '1 day', '{}') as r1 \gset
select is((select status::text || offering_price::text from service_requests where id = :'r1'), 'pendiente80.00', 'created with snapshots');
reset role;
select is((select address from service_requests where id = :'r1'), 'Av. Test 123 (Ref: Piso 2)', 'address copied with reference');
select tests.authenticate_as(:'c1');
select is((select client_name from get_request_contact(:'r1')), null, 'pendiente: contact hidden (client)');
reset role;
reset role;
select tests.authenticate_as(:'pa');
select is((select client_phone from get_request_contact(:'r1')), null, 'pendiente: contact hidden (provider)');
select is((select address from get_request_contact(:'r1')), null, 'pendiente: address hidden from provider');
select throws_ok(format($$select send_quote(%L, 0, null)$$, :'r1'), 'monto_invalido', 'price 0');
select throws_ok(format($$select send_quote(%L, 100001, null)$$, :'r1'), 'monto_invalido', 'price too high');
select lives_ok(format($$select send_quote(%L, 90, 'ok')$$, :'r1'), 'send_quote 90');
select is((select client_phone from get_request_contact(:'r1')), null, 'cotizada direct: contact hidden');
reset role;
reset role;
select tests.authenticate_as(:'c1');
select lives_ok(format($$select respond_quote(%L, true)$$, :'r1'), 'accept');
select throws_ok(format($$select respond_quote(%L, true)$$, :'r1'), 'transicion_invalida', 'second respond_quote');
select is((select provider_phone from get_request_contact(:'r1')), '+51988888888', 'confirmada: provider whatsapp revealed');
reset role;
reset role;
select tests.authenticate_as(:'pa');
select throws_ok(format($$select advance_request(%L,'en_curso')$$, :'r1'), 'transicion_invalida', 'cannot skip en_camino');
select lives_ok(format($$select advance_request(%L,'en_camino')$$, :'r1'), 'en_camino');
select lives_ok(format($$select advance_request(%L,'en_curso')$$, :'r1'), 'en_curso');
select lives_ok(format($$select complete_request(%L)$$, :'r1'), 'complete');
select is((select final_price::text || outcome::text || commission_rate::text || (completed_at is not null)::text from service_requests where id = :'r1'),
  '90.00trabajo0.1000true', 'final price, outcome, commission stamped');
reset role;

-- visit path
reset role;
select tests.authenticate_as(:'c1');
select create_request(:o1, 'Revisar', :a1, now() + interval '1 day', '{}') as r2 \gset
reset role;
reset role;
select tests.authenticate_as(:'pa');
select lives_ok(format($$select propose_visit(%L)$$, :'r2'), 'propose_visit default fee');
select is((select visit_fee from service_requests where id = :'r2'), 30.00, 'fee from provider');
select is((select client_phone from get_request_contact(:'r2')), null, 'visita_propuesta: hidden');
reset role;
reset role;
select tests.authenticate_as(:'c1');
select lives_ok(format($$select respond_visit(%L, true)$$, :'r2'), 'accept visit');
select is((select client_phone from get_request_contact(:'r2')), '+51933333331', 'visita_agendada: revealed');
reset role;
select ok((select visit_scheduled_at > now() - interval '1 minute' and visit_scheduled_at <= now() from service_requests where id = :'r2'), 'visit_scheduled_at = acceptance time');
select tests.authenticate_as(:'c1');
reset role;
reset role;
select tests.authenticate_as(:'pa');
select lives_ok(format($$select advance_request(%L,'visita_en_camino')$$, :'r2'), 'visita_en_camino');
select lives_ok(format($$select advance_request(%L,'visita_realizada')$$, :'r2'), 'visita_realizada');
select lives_ok(format($$select send_quote(%L, 250, null)$$, :'r2'), 'post-visit quote');
select is((select client_phone from get_request_contact(:'r2')), '+51933333331', 'cotizada after visit: revealed');
reset role;
reset role;
select tests.authenticate_as(:'c1');
select lives_ok(format($$select respond_quote(%L, true)$$, :'r2'), 'accept 250');
reset role;
reset role;
select tests.authenticate_as(:'pa');
select advance_request(:'r2', 'en_camino');
select advance_request(:'r2', 'en_curso');
select complete_request(:'r2');
select is((select final_price from service_requests where id = :'r2'), 250.00, 'visit path final 250');
reset role;

-- direct reject twice
reset role;
select tests.authenticate_as(:'c1');
select create_request(:o1, 'Otro', :a1, now() + interval '1 day', '{}') as r3 \gset
reset role;
reset role;
select tests.authenticate_as(:'pa');
select send_quote(:'r3', 100, null);
reset role;
reset role;
select tests.authenticate_as(:'c1');
select respond_quote(:'r3', false);
select is((select status::text from service_requests where id = :'r3'), 'pendiente', 'first reject back to pendiente');
reset role;
reset role;
select tests.authenticate_as(:'pa');
select send_quote(:'r3', 110, null);
select throws_ok(format($$select send_quote(%L, 120, null)$$, :'r3'), 'transicion_invalida', 'quote while cotizada');
reset role;
reset role;
select tests.authenticate_as(:'c1');
select respond_quote(:'r3', false);
select is((select status::text from service_requests where id = :'r3'), 'rechazada', 'second reject rechazada');
reset role;
reset role;
select tests.authenticate_as(:'pa');
select is((select count(*) from quotes where request_id = :'r3'), 2::bigint, 'two quotes stored');
reset role;

-- limite_cotizaciones: direct rejected + visit + reject, third quote refused (set status back via visit path)
reset role;
select tests.authenticate_as(:'c1');
select create_request(:o1, 'Limite', :a1, now() + interval '1 day', '{}') as r4 \gset
reset role;
reset role;
select tests.authenticate_as(:'pa');
select send_quote(:'r4', 100, null);
reset role;
reset role;
select tests.authenticate_as(:'c1');
select respond_quote(:'r4', false);
reset role;
reset role;
select tests.authenticate_as(:'pa');
select send_quote(:'r4', 100, null);
reset role;
reset role;
update service_requests set status = 'pendiente' where id = :'r4';
reset role;
select tests.authenticate_as(:'pa');
select throws_ok(format($$select send_quote(%L, 100, null)$$, :'r4'), 'limite_cotizaciones', '3rd quote refused');
reset role;

-- post-visit reject twice -> solo_visita
reset role;
select tests.authenticate_as(:'c1');
select create_request(:o1, 'Visita', :a1, now() + interval '1 day', '{}') as r5 \gset
reset role;
reset role;
select tests.authenticate_as(:'pa');
select propose_visit(:'r5', 30);
reset role;
reset role;
select tests.authenticate_as(:'c1');
select respond_visit(:'r5', true);
reset role;
reset role;
select tests.authenticate_as(:'pa');
select advance_request(:'r5', 'visita_en_camino');
select advance_request(:'r5', 'visita_realizada');
select send_quote(:'r5', 200, null);
reset role;
reset role;
select tests.authenticate_as(:'c1');
select respond_quote(:'r5', false);
select is((select status::text from service_requests where id = :'r5'), 'visita_realizada', 'post-visit reject 1 back to visita_realizada');
reset role;
reset role;
select tests.authenticate_as(:'pa');
select send_quote(:'r5', 180, null);
reset role;
reset role;
select tests.authenticate_as(:'c1');
select respond_quote(:'r5', false);
select is((select status::text || outcome::text || final_price::text from service_requests where id = :'r5'), 'completadasolo_visita30.00', 'post-visit reject 2 closes solo_visita');
reset role;

-- cancel in visita_realizada -> solo_visita with commission
reset role;
select tests.authenticate_as(:'c1');
select create_request(:o1, 'Cancel', :a1, now() + interval '1 day', '{}') as r6 \gset
reset role;
reset role;
select tests.authenticate_as(:'pa');
select propose_visit(:'r6', 30);
reset role;
reset role;
select tests.authenticate_as(:'c1');
select respond_visit(:'r6', true);
reset role;
reset role;
select tests.authenticate_as(:'pa');
select advance_request(:'r6', 'visita_en_camino');
select advance_request(:'r6', 'visita_realizada');
reset role;
reset role;
select tests.authenticate_as(:'c1');
select lives_ok(format($$select cancel_request(%L)$$, :'r6'), 'cancel after visit');
select is((select status::text || outcome::text || final_price::text || commission_rate::text from service_requests where id = :'r6'), 'completadasolo_visita30.000.1000', 'visit-only close stamped');
select throws_ok(format($$select cancel_request(%L)$$, :'r6'), 'transicion_invalida', 'cannot cancel completed');
reset role;

-- costo_visita_requerido
reset role;
select tests.authenticate_as(:'c1');
select create_request(:ob, 'Sin fee', :a1, now() + interval '1 day', '{}') as r7 \gset
reset role;
reset role;
select tests.authenticate_as(:'pb');
select throws_ok(format($$select propose_visit(%L)$$, :'r7'), 'costo_visita_requerido', 'no fee');
select throws_ok(format($$select propose_visit(%L, 1001)$$, :'r7'), 'monto_invalido', 'fee too high');
reset role;

-- offering deactivated after create
reset role;
select tests.authenticate_as(:'c1');
select create_request(:o1, 'Desactivar', :a1, now() + interval '1 day', '{}') as r8 \gset
reset role;
reset role;
update provider_offerings set active = false where id = :o1;
reset role;
select tests.authenticate_as(:'pa');
select lives_ok(format($$select send_quote(%L, 70, null)$$, :'r8'), 'send_quote still works');
reset role;
reset role;
select tests.authenticate_as(:'c1');
select throws_ok(format($$select create_request(%s,'x',%s,now()+interval '1 day','{}')$$, :o1, :a1), 'servicio_no_disponible', 'inactive offering');

-- role checks
select throws_ok(format($$select send_quote(%L, 70, null)$$, :'r4'), 'transicion_invalida', 'client cannot send_quote');
reset role;
reset role;
select tests.authenticate_as(:'pa');
select throws_ok(format($$select respond_quote(%L, true)$$, :'r8'), 'transicion_invalida', 'provider cannot respond_quote');
reset role;
reset role;
select tests.authenticate_as(:'c3');
select throws_ok(format($$select get_request_contact(%L)$$, :'r8'), 'acceso_denegado', 'third party contact');
select throws_ok(format($$select cancel_request(%L)$$, :'r8'), 'transicion_invalida', 'third party cancel');
reset role;

-- report_problem
reset role;
select tests.authenticate_as(:'c1');
select create_request(:ob, 'Problema', :a1, now() + interval '1 day', '{}') as r9 \gset
reset role;
reset role;
update service_requests set status = 'en_curso', started_at = now() where id = :'r9';
reset role;
select tests.authenticate_as(:'c1');
select throws_ok(format($$select report_problem(%L)$$, :'r9'), 'transicion_invalida', 'before 48h');
reset role;
reset role;
update service_requests set started_at = now() - interval '49 hours' where id = :'r9';
reset role;
select tests.authenticate_as(:'c1');
select lives_ok(format($$select report_problem(%L)$$, :'r9'), 'after 48h');
select is((select status::text || flagged::text from service_requests where id = :'r9'), 'canceladatrue', 'cancelled and flagged');
reset role;

-- reject_request
reset role;
select tests.authenticate_as(:'c1');
select create_request(:ob, 'Rechazar', :a1, now() + interval '1 day', '{}') as r10 \gset
reset role;
reset role;
select tests.authenticate_as(:'pb');
select lives_ok(format($$select reject_request(%L)$$, :'r10'), 'reject');
select throws_ok(format($$select reject_request(%L)$$, :'r10'), 'transicion_invalida', 'reject twice');
reset role;


reset role;
update provider_offerings set active = true where id = :o1;
select tests.authenticate_as(:'c1');
select create_request(:o1, 'V11', :a1, now() + interval '1 day', '{}') as r11 \gset
reset role;
select tests.authenticate_as(:'pa');
select propose_visit(:'r11', 30);
reset role;
select tests.authenticate_as(:'c1');
select respond_visit(:'r11', true);
reset role;
select tests.authenticate_as(:'pa');
select advance_request(:'r11', 'visita_en_camino');
select advance_request(:'r11', 'visita_realizada');
select send_quote(:'r11', 250, null);
reset role;
select tests.authenticate_as(:'c1');
select respond_quote(:'r11', true);
select cancel_request(:'r11');
select is((select status::text || outcome::text || final_price::text from service_requests where id = :'r11'), 'completadasolo_visita30.00', 'post-visit cancel from confirmada closes solo_visita');

reset role;
select tests.authenticate_as(:'c1');
select create_request(:o1, 'V12', :a1, now() + interval '1 day', '{}') as r12 \gset
reset role;
select tests.authenticate_as(:'pa');
select propose_visit(:'r12', 30);
reset role;
select tests.authenticate_as(:'c1');
select respond_visit(:'r12', true);
reset role;
select tests.authenticate_as(:'pa');
select advance_request(:'r12', 'visita_en_camino');
select advance_request(:'r12', 'visita_realizada');
select send_quote(:'r12', 250, null);
reset role;
select tests.authenticate_as(:'c1');
select respond_quote(:'r12', true);
reset role;
select tests.authenticate_as(:'pa');
select advance_request(:'r12', 'en_camino');
reset role;
select tests.authenticate_as(:'c1');
select cancel_request(:'r12');
select is((select status::text || outcome::text || final_price::text from service_requests where id = :'r12'), 'completadasolo_visita30.00', 'post-visit cancel from en_camino closes solo_visita');

reset role;
select tests.authenticate_as(:'c1');
select create_request(:o1, 'D13', :a1, now() + interval '1 day', '{}') as r13 \gset
reset role;
select tests.authenticate_as(:'pa');
select send_quote(:'r13', 90, null);
reset role;
select tests.authenticate_as(:'c1');
select respond_quote(:'r13', true);
select cancel_request(:'r13');
select is((select status::text from service_requests where id = :'r13'), 'cancelada', 'direct-flow confirmada cancel stays free');
select throws_ok(format($$select create_request(%s,'x',%s,now()+interval '1 day',array[null,'a/1'])$$, :o1, :a1), 'datos_incompletos', 'NULL photo element rejected');
reset role;
select ok(not has_function_privilege('authenticated','close_visit_only(uuid)','execute') and not has_function_privilege('authenticated','lock_request(uuid,text)','execute') and not has_function_privilege('anon','send_quote(uuid,numeric,text)','execute'), 'helpers and anon not granted');
select * from finish();
rollback;
