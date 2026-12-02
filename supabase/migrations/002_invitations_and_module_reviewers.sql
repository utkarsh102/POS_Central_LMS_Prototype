-- Apply after 001_validation.sql.
alter table public.profiles add column source_reviewer_id text;
alter table public.profiles add constraint valid_source_reviewer check(source_reviewer_id is null or source_reviewer_id in ('akash-khare','anupam-karaiya','tripti-mandal','ankit-arora','aditya-singh','kamlesh-kumar','mohit-kumar-sharma','michael'));
create unique index active_source_reviewer on public.profiles(source_reviewer_id) where active and role='module_trainer';
-- Administrators map each Microsoft reviewer profile to its ClickUp trainer ID.
-- Module ownership comes from the source curriculum, not an employee's name input.

create table public.learning_invitations (
  id uuid primary key,
  token_hash text not null unique,
  email text not null,
  record jsonb not null,
  revision integer not null default 0 check(revision>=0),
  created_at timestamptz not null default now()
);
alter table public.learning_invitations enable row level security;
revoke all on public.learning_invitations from anon,authenticated;
revoke all on public.learning_invitations from service_role;
grant select,insert,update on public.learning_invitations to service_role;
-- Admin route handlers use the server-only service key after verifying Admin role.

create function public.accept_learning_invitation(p_token_hash text,p_user_id uuid,p_email text,p_record jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare invitation public.learning_invitations; enrollment_id uuid; accepted_time text;
begin
  select * into invitation from public.learning_invitations where token_hash=p_token_hash for update;
  if not found or invitation.email is distinct from lower(p_email)
    or invitation.record->>'acceptedAt' is not null
    or invitation.record->>'revokedAt' is not null
    or invitation.record->>'expiresAt' is null
    or (invitation.record->>'expiresAt')::timestamptz<=now() then
    raise exception 'Invitation is not available';
  end if;
  if p_record->>'userId' is distinct from p_user_id::text or p_user_id is null then raise exception 'Learner identity mismatch'; end if;
  enrollment_id:=(p_record->>'id')::uuid;
  insert into public.validation_enrollments(id,learner_id,record,revision)
    values(enrollment_id,p_user_id,p_record,0);
  accepted_time:=to_char(now() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  update public.learning_invitations
    set record=record||jsonb_build_object('acceptedAt',accepted_time,'enrollmentId',enrollment_id,'revision',revision+1),revision=revision+1
    where id=invitation.id;
  return enrollment_id;
end;
$$;
revoke all on function public.accept_learning_invitation(text,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.accept_learning_invitation(text,uuid,text,jsonb) to service_role;
