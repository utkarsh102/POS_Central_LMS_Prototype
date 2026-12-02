-- Run against the prototype with a database administrator connection.
-- Synthetic users and records exist only inside this rolled-back transaction.
begin;
select set_config('lms.test_user',gen_random_uuid()::text,true);
select set_config('lms.test_other',gen_random_uuid()::text,true);
select set_config('lms.test_enrollment',gen_random_uuid()::text,true);
select set_config('lms.test_token',gen_random_uuid()::text,true);
insert into auth.users(id,email,raw_user_meta_data)
values
  (current_setting('lms.test_user')::uuid,current_setting('lms.test_user')||'@example.invalid','{"full_name":"LMS database test","role":"admin"}'),
  (current_setting('lms.test_other')::uuid,current_setting('lms.test_other')||'@example.invalid','{"full_name":"Other test learner"}');

do $$ begin
  if (select role from public.profiles where id=current_setting('lms.test_user')::uuid)<>'learner' then
    raise exception 'Profile trigger accepted a user-supplied role';
  end if;
  if has_function_privilege('anon','public.accept_learning_invitation(text,uuid,text,jsonb)','EXECUTE')
    or has_function_privilege('authenticated','public.accept_learning_invitation(text,uuid,text,jsonb)','EXECUTE') then
    raise exception 'Invitation RPC is exposed to a client role';
  end if;
end $$;

set local role service_role;
insert into public.learning_invitations(id,token_hash,email,record)
values(gen_random_uuid(),current_setting('lms.test_token'),current_setting('lms.test_user')||'@example.invalid',
  jsonb_build_object('expiresAt',now()+interval '1 hour','revision',0));
do $$
declare test_record jsonb; rejected boolean; affected integer;
begin
  test_record:=jsonb_build_object('id',current_setting('lms.test_enrollment'),'userId',current_setting('lms.test_user'),'name','LMS database test','department','Support','revision',0);
  rejected:=false;
  begin
    perform public.accept_learning_invitation(current_setting('lms.test_token'),current_setting('lms.test_user')::uuid,'wrong@example.invalid',test_record);
  exception when raise_exception then rejected:=true;
  end;
  if not rejected then raise exception 'Mismatched email was accepted'; end if;
  update public.learning_invitations set record=record||jsonb_build_object('expiresAt',now()-interval '1 minute') where token_hash=current_setting('lms.test_token');
  rejected:=false;
  begin
    perform public.accept_learning_invitation(current_setting('lms.test_token'),current_setting('lms.test_user')::uuid,current_setting('lms.test_user')||'@example.invalid',test_record);
  exception when raise_exception then rejected:=true;
  end;
  if not rejected then raise exception 'Expired invitation was accepted'; end if;
  update public.learning_invitations set record=record||jsonb_build_object('expiresAt',now()+interval '1 hour','revokedAt',now()) where token_hash=current_setting('lms.test_token');
  rejected:=false;
  begin
    perform public.accept_learning_invitation(current_setting('lms.test_token'),current_setting('lms.test_user')::uuid,current_setting('lms.test_user')||'@example.invalid',test_record);
  exception when raise_exception then rejected:=true;
  end;
  if not rejected then raise exception 'Revoked invitation was accepted'; end if;
  update public.learning_invitations set record=record-'revokedAt' where token_hash=current_setting('lms.test_token');
  perform public.accept_learning_invitation(current_setting('lms.test_token'),current_setting('lms.test_user')::uuid,current_setting('lms.test_user')||'@example.invalid',test_record);
  if not exists(select 1 from public.validation_enrollments where id=current_setting('lms.test_enrollment')::uuid and record->>'department'='Support') then
    raise exception 'Accepted learning record was not saved';
  end if;
  if not exists(select 1 from public.learning_invitations where token_hash=current_setting('lms.test_token') and revision=1 and record->>'acceptedAt' is not null) then
    raise exception 'Invitation acceptance was not recorded';
  end if;
  rejected:=false;
  begin
    perform public.accept_learning_invitation(current_setting('lms.test_token'),current_setting('lms.test_user')::uuid,current_setting('lms.test_user')||'@example.invalid',test_record);
  exception when raise_exception then rejected:=true;
  end;
  if not rejected then raise exception 'Invitation was reused'; end if;
  update public.validation_enrollments set revision=1,record=record||'{"notes":"Saved database test","revision":1}'::jsonb where id=current_setting('lms.test_enrollment')::uuid and revision=0;
  get diagnostics affected=row_count;
  if affected<>1 then raise exception 'Progress write failed'; end if;
  update public.validation_enrollments set revision=2 where id=current_setting('lms.test_enrollment')::uuid and revision=0;
  get diagnostics affected=row_count;
  if affected<>0 then raise exception 'Stale update was accepted'; end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub',current_setting('lms.test_user'),true);
set local role authenticated;
do $$ begin
  if (select count(*) from public.profiles)<>1 then raise exception 'Profile isolation failed'; end if;
  if (select count(*) from public.validation_enrollments)<>1 then raise exception 'Learner cannot read own record'; end if;
  if has_table_privilege(current_user,'public.validation_enrollments','UPDATE') then raise exception 'Learner can directly change scores'; end if;
  if has_table_privilege(current_user,'public.learning_invitations','SELECT') then raise exception 'Learner can read invitation tokens'; end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub',current_setting('lms.test_other'),true);
set local role authenticated;
do $$ begin
  if (select count(*) from public.validation_enrollments)<>0 then raise exception 'Another learner can read the record'; end if;
end $$;
reset role;
rollback;
select 'PASS: profile trigger, server writes, invitation acceptance/reuse/expiry/revocation/email, revision conflict, learner isolation; all fixtures rolled back' as result;
