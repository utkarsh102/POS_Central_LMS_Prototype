-- Existing users and learning records are retained. New users require approval.
alter table public.profiles alter column active set default false;
alter table public.profiles add column email_login text;
alter table public.profiles add column department text check(department is null or department in ('Sales','Operations','Finance','Support'));
alter table public.profiles add column registered_at timestamptz not null default now();
alter table public.profiles add column activated_at timestamptz;
alter table public.profiles add column activated_by uuid references public.profiles(id);
update public.profiles p set email_login=lower(u.email),activated_at=case when p.active then now() else null end from auth.users u where u.id=p.id;
create unique index profile_login_email on public.profiles(email_login);
create index profiles_activated_by on public.profiles(activated_by);
create or replace function private.create_learning_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.profiles(id,display_name,role,active,email_login,department)
  values(new.id,coalesce(nullif(new.raw_user_meta_data->>'full_name',''),new.email,'Learner'),'learner',false,lower(new.email),
    case when new.raw_user_meta_data->>'department' in ('Sales','Operations','Finance','Support') then new.raw_user_meta_data->>'department' else null end);
  return new;
end;
$$;
revoke all on function private.create_learning_profile() from public,anon,authenticated;

create function public.activate_learning_account(p_admin_id uuid,p_user_id uuid,p_role text,p_reviewer_key text,p_learner_ids uuid[],p_record jsonb)
returns void language plpgsql security invoker set search_path='' as $$
declare target public.profiles;
begin
  perform 1 from public.profiles where id=p_admin_id and role='admin' and active for share;
  if not found then raise exception 'Super Admin access required'; end if;
  select * into target from public.profiles where id=p_user_id for update;
  if not found or target.role='admin' or p_user_id=p_admin_id then raise exception 'Account cannot be changed'; end if;
  if p_role is null or p_role not in ('learner','module_trainer','final_reviewer') then raise exception 'Invalid role'; end if;
  if p_role='module_trainer' and (p_reviewer_key is null or p_reviewer_key not in ('akash-khare','anupam-karaiya','tripti-mandal','ankit-arora','aditya-singh','kamlesh-kumar','mohit-kumar-sharma','michael')) then raise exception 'Reviewer mapping required'; end if;
  if p_role='learner' then
    if target.department is null or p_record->>'userId' is distinct from p_user_id::text or p_record->>'department' is distinct from target.department then raise exception 'Learning record mismatch'; end if;
    insert into public.validation_enrollments(id,learner_id,record,revision) values((p_record->>'id')::uuid,p_user_id,p_record,0) on conflict(learner_id) do nothing;
  end if;
  if p_role='final_reviewer' and exists(select 1 from unnest(p_learner_ids) id where id=p_user_id or not exists(select 1 from public.profiles where profiles.id=id and role='learner' and active)) then raise exception 'Invalid learner assignment'; end if;
  delete from public.reviewer_assignments where reviewer_id=p_user_id;
  if p_role='final_reviewer' then
    insert into public.reviewer_assignments(reviewer_id,learner_id,kind) select p_user_id,id,'final_reviewer' from (select distinct unnest(p_learner_ids) as id) selected;
  end if;
  update public.profiles set role=p_role,source_reviewer_id=case when p_role='module_trainer' then p_reviewer_key else null end,active=true,activated_at=now(),activated_by=p_admin_id where id=p_user_id;
end;
$$;
grant delete on public.reviewer_assignments to service_role;
revoke all on function public.activate_learning_account(uuid,uuid,text,text,uuid[],jsonb) from public,anon,authenticated;
grant execute on function public.activate_learning_account(uuid,uuid,text,text,uuid[],jsonb) to service_role;
-- The earlier invitation path is retired for password registration.
revoke execute on function public.accept_learning_invitation(text,uuid,text,jsonb) from service_role;

create table public.registration_limits(bucket text primary key,started_at timestamptz not null,attempts integer not null);
alter table public.registration_limits enable row level security;
revoke all on public.registration_limits from public,anon,authenticated,service_role;
grant select,insert,update on public.registration_limits to service_role;
create function public.allow_learning_registration(p_bucket text) returns boolean language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
  insert into public.registration_limits(bucket,started_at,attempts) values(p_bucket,now(),1)
  on conflict(bucket) do update set attempts=case when registration_limits.started_at<now()-interval '15 minutes' then 1 else registration_limits.attempts+1 end,
    started_at=case when registration_limits.started_at<now()-interval '15 minutes' then now() else registration_limits.started_at end
  returning attempts into n;
  return n<=case when p_bucket='global' then 100 else 5 end;
end;
$$;
revoke all on function public.allow_learning_registration(text) from public,anon,authenticated;
grant execute on function public.allow_learning_registration(text) to service_role;
