alter table public.profiles
  add column password_version uuid not null default gen_random_uuid(),
  add column password_change_required boolean not null default false,
  add column password_change_busy boolean not null default false,
  add column password_reset_requested_at timestamptz;
-- Login IDs are unique even when whitespace or capitalization differs.
create unique index profiles_normalized_email_unique on public.profiles(lower(btrim(email_login)));
-- All data access is mediated by server-side activation and password-session checks.
revoke select on public.profiles,public.reviewer_assignments,public.validation_enrollments from authenticated;
