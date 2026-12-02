create or replace function public.activate_learning_account(p_admin_id uuid,p_user_id uuid,p_role text,p_reviewer_key text,p_learner_ids uuid[],p_record jsonb)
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
  if p_role='final_reviewer' and exists(select 1 from unnest(p_learner_ids) as selected(learner_id) where selected.learner_id=p_user_id or not exists(select 1 from public.profiles p where p.id=selected.learner_id and p.role='learner' and p.active)) then raise exception 'Invalid learner assignment'; end if;
  delete from public.reviewer_assignments where reviewer_id=p_user_id;
  if p_role='final_reviewer' then
    insert into public.reviewer_assignments(reviewer_id,learner_id,kind) select p_user_id,id,'final_reviewer' from (select distinct unnest(p_learner_ids) as id) selected;
  end if;
  update public.profiles set role=p_role,source_reviewer_id=case when p_role='module_trainer' then p_reviewer_key else null end,active=true,activated_at=now(),activated_by=p_admin_id where id=p_user_id;
end;
$$;
