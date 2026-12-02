# POS Central Learning Hub

For GitHub to Vercel hosting, follow [VERCEL_SETUP.md](VERCEL_SETUP.md).

A database-backed validation of **Label & Mobile Printers**, with email/password accounts, Super Admin activation, learner notes, an eight-question quiz, module trainer review, final review, and a downloadable completion record. The other 50 activities remain previews in the 51-activity curriculum.

## Run on Windows

Requires Node.js 20.9 or newer. Use `npm.cmd` to avoid PowerShell execution-policy restrictions.

```powershell
npm.cmd install
npm.cmd run dev
```

Open http://localhost:3000. For the production build locally:

```powershell
npm.cmd run build
npm.cmd start
```

## Accounts and first Super Admin

The connected app uses `LMS_MODE=supabase` and the Supabase project `pos-central-lms-prototype` (`bzhsobxhpzmqxncnzuoe`). Configure the three Supabase values and `APP_URL` in `.env.local` using `.env.example`. Keep the server secret private. Microsoft sign-in and cloud invitations are disabled; no email service is required.

1. Employees select **Create account**, enter their name, email, department, and password. Email is the login ID; passwords require 12-128 characters and matching confirmation.
2. New accounts are inactive learners. They cannot access learning records until approved.
3. The Super Admin opens **Accounts & reviewers**, verifies the person's identity, and activates the appropriate account role.
4. Activated employees sign in with the same email and password. Their learning record is stored in Supabase and survives logout.
5. For module trainers, choose the matching ClickUp reviewer. For final reviewers, explicitly select the employees they can review. Learners cannot grant themselves roles.
6. Deactivating an account blocks access while retaining its progress and review history.

The first Super Admin is `operations@poscentral.com`. A localhost-only, single-use setup page lets the owner choose a password privately. To regenerate an expired setup link before an active Super Admin exists:

```powershell
node --env-file=.env.local scripts/prepare-admin.mjs operations@poscentral.com
```

The link expires after 24 hours. It is held only by the owner; do not commit or share it. Setup is disabled on public hosts and hosted platforms. Once completed, use normal email/password login. The application stores the Super Admin role as `admin` in the database. The account management screen cannot create additional Super Admins or change its own access.

**Identity check:** this no-email prototype does not verify mailbox ownership. Supabase marks the email confirmed to permit password login without sending mail; that flag is not evidence of mailbox ownership. The Super Admin must independently verify identity before activation. The **Forgot password?** form records a request in the Super Admin workspace. The admin verifies identity, sets a temporary password, and shares it privately. The employee must replace it before accessing learning. No recovery email is sent. Existing LMS sessions stop working after a reset. Super Admin recovery requires trusted local maintenance; employee recovery cannot reset the Super Admin. Supabase leaked-password protection is currently disabled; see [Supabase password security](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

## Database migrations

The connected project has all six migrations applied. Do not rerun them there. For a new project, apply the SQL files in order:

1. `001_validation.sql`
2. `002_invitations_and_module_reviewers.sql`
3. `20261201032429_password_accounts.sql`
4. `20261201032659_account_assignment_validation.sql`
5. `20261201034616_password_recovery.sql`
6. `20261202003707_quiz_notification_reads.sql`

New profiles default to inactive learners. Server-only account activation creates the learner record atomically. Role checks, signed password-session generations, and revision checks protect app operations. Direct authenticated access to account and learning tables is disabled; access goes through the server. The registration endpoint limits requests through a database counter. Registration limits and the retired invitation table intentionally have RLS with no client access policies. Microsoft credentials left in an existing local environment are unused by the current cloud login and invitation paths.

## Learning validation

1. An activated learner opens both SharePoint recordings and confirms viewing. This is self-reported completion; SharePoint permissions still apply.
2. Read the lesson, mark it read, and save notes.
3. Answer all eight questions. Six correct answers is exactly 75% and passes. Practice attempts remain unlimited for this prototype.
4. Request module review. The assigned reviewer for Label & Mobile Printers is Tripti Mandal.
5. The module trainer reviews evidence and comments, then approves or requests changes.
6. The assigned final reviewer checks the module review and records final approval or changes.
7. Export the Markdown completion record. This certifies the validation module only and is not automatically archived in ClickUp.

All four departments retain every curriculum activity; their priority order is a draft requiring approval. Source subsections remain Technology Stack, Business Overview, Your Role, Other; System Training, Process Training; Hardware, Software, Payments, Services, Industry. The adapted lesson and draft quiz still need trainer approval.

## Trainer quiz notifications

Each completed quiz attempt, including failures, appears in the assigned module trainer's **Quiz activity** panel. The saved attempt itself is the event, so notifications are never written separately from scores. The panel refreshes every 30 seconds and on window focus, with manual refresh available. Read status is saved per reviewer. Only the ClickUp-assigned module trainer can see or mark the event. Opening the learner refreshes their record. Notifications do not automatically submit a module for review or send email.

Trainer accounts use the email-to-reviewer mapping in the local-only `config/module-trainers.json` (excluded from Git; the deployed accounts and assignments are in Supabase). Provisioned trainer passwords are temporary and must be replaced at first login. Passwords are not saved in that file. Only Label & Mobile Printers is active; the other trainers receive activity when their assigned modules become available.

## Legacy local demonstration

`LMS_MODE=local` retains the older filesystem-backed demo, separate reviewer PINs, and invitation drafts for compatibility. It is restricted to localhost and is not the current connected account workflow. Old demo account stores were cleared on December 2, 2026, as requested; local records are not automatically migrated to cloud accounts. Never deploy local mode publicly. `MICROSOFT_EMAIL_SETUP.md` is a historical reference, not a current setup requirement.

## Validation commands

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run typecheck
node --env-file=.env.local tests/password-accounts.integration.mjs
```

The integration test starts a separate server on port 3001 and creates uniquely named synthetic Supabase accounts. It deletes those test accounts and their records after testing; it does not send email or set the owner's password. See `VALIDATION.md` for observed results and limitations.

No shared deployment has been performed. Set the correct HTTPS `APP_URL` and private environment variables when hosting; verify two-device access after deployment. The localhost bootstrap is not a hosted signup route.

## Source

Curriculum baseline: Yashraj's checklist, reviewed November 27, 2026. [ClickUp source lesson and recordings](https://app.clickup.com/6960262/v/dc/6md46-1042/6md46-23682). Recordings remain in SharePoint; embedding does not bypass resource permissions. Dates display in Asia/Kolkata; audit timestamps are UTC. POS Central branding uses Montserrat, #00A550, and #007A3D.
