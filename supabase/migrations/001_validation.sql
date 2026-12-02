-- Run once in the company-owned Supabase SQL editor before enabling cloud mode.
-- Supabase Auth's Azure provider must be restricted to your Microsoft tenant.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  role text not null default 'learner' check (role in ('learner','module_trainer','final_reviewer','admin')),
  active boolean not null default true
);
create table public.reviewer_assignments (
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  learner_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('module_trainer','final_reviewer')),
  primary key(reviewer_id,learner_id,kind),
  check(reviewer_id <> learner_id)
);
create table public.validation_enrollments (
  id uuid primary key,
  learner_id uuid not null unique references public.profiles(id) on delete cascade,
  record jsonb not null,
  revision integer not null default 0 check(revision >= 0),
  created_at timestamptz not null default now()
);
create index assignments_learner on public.reviewer_assignments(learner_id);
alter table public.profiles enable row level security;
alter table public.reviewer_assignments enable row level security;
alter table public.validation_enrollments enable row level security;
revoke all on public.profiles,public.reviewer_assignments,public.validation_enrollments from anon,authenticated;
grant select on public.profiles,public.reviewer_assignments,public.validation_enrollments to authenticated;
revoke all on public.profiles,public.reviewer_assignments,public.validation_enrollments from service_role;
grant select,insert,update on public.profiles,public.reviewer_assignments,public.validation_enrollments to service_role;
create policy own_profile on public.profiles for select to authenticated using(id=(select auth.uid()));
create policy own_assignments on public.reviewer_assignments for select to authenticated using(reviewer_id=(select auth.uid()));
create policy own_enrollment on public.validation_enrollments for select to authenticated using(learner_id=(select auth.uid()));
-- All application writes go through checked Next.js route handlers, using the
-- server-only secret key. Learners cannot directly edit scores or review fields.
create schema if not exists private;
create function private.create_learning_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.profiles(id,display_name,role) values(new.id,coalesce(nullif(new.raw_user_meta_data->>'full_name',''),new.email,'Learner'),'learner');
  return new;
end;
$$;
revoke all on function private.create_learning_profile() from public,anon,authenticated;
create trigger learning_profile_after_signup after insert on auth.users for each row execute function private.create_learning_profile();
-- Set trainer roles and assignments from the SQL editor as an administrator.
-- Never derive roles from editable user_metadata or employee-selected departments.
