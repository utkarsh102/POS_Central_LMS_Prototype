create table public.quiz_notification_reads (
 reviewer_id uuid not null references public.profiles(id) on delete cascade,
 enrollment_id uuid not null references public.validation_enrollments(id) on delete cascade,
 attempt_id uuid not null,
 read_at timestamptz not null default now(),
 primary key(reviewer_id,attempt_id)
);
create index quiz_notification_reads_enrollment on public.quiz_notification_reads(enrollment_id);
alter table public.quiz_notification_reads enable row level security;
revoke all on public.quiz_notification_reads from public,anon,authenticated;
grant select,insert,update on public.quiz_notification_reads to service_role;
