begin;
select plan(4);

select tests.create_user('cliente', '+51944444461') as c1 \gset
select tests.authenticate_as(:'c1');

select is((select privacy_policy_version from settings), 'v1', 'authenticated reads privacy_policy_version');
select throws_ok($$select commission_rate from settings$$, '42501', null, 'cannot read commission_rate');
select lives_ok(format($$insert into storage.objects(bucket_id, name, owner) values ('avatars', %L, %L)$$, :'c1' || '/a.jpg', :'c1'), 'avatar insert own folder');
select throws_ok($$insert into storage.objects(bucket_id, name) values ('avatars', 'other/a.jpg')$$, '42501', null, 'avatar insert other folder rejected');

reset role;
select * from finish();
rollback;
