# Current validation - December 2, 2026

- Production build, TypeScript checks, and all 18 unit tests passed.
- Live Supabase tests passed duplicate email rejection (including concurrent registrations), administrator password reset, mandatory temporary-password replacement, invalidation of older sessions, and preservation of learning records.
- Both failed and passed quizzes appeared once in the assigned trainer's activity panel. Unrelated trainers, learners, and final reviewers were denied access. Read status persisted and repeated marking was idempotent.
- Standard activation, isolation, 75% quiz pass, both reviews, and deactivation/reactivation tests passed. Synthetic cloud accounts and records were removed afterward.
- Cleared three old accounts and their two learning records, plus legacy local account stores, as requested. Curriculum and configuration were preserved.
- Prepared operations@poscentral.com as the replacement Super Admin, awaiting private password setup. Created all eight trainers from config/module-trainers.json with mandatory first-login password changes. Passwords are not stored in the repository.
- Browser visual QA remains unavailable because the computer-use native pipe could not connect. Shared hosting is not deployed.
- Supabase's existing leaked-password protection warning remains. Server-only notification receipts intentionally have no client RLS policies, like registration limits. Remediation references appear in the earlier report below.

Earlier entries below are historical and may describe superseded account behavior.

---

# Validation - December 1, 2026

- Production build passed, including TypeScript and route generation.
- All 18 unit tests passed.
- Live Supabase integration passed: private first-admin setup, invalid/used setup link rejection, registration as an inactive learner, rejection of client-supplied privileges, admin activation, incorrect-password rejection, logout and returning login, saved notes, learner isolation, ClickUp module reviewer mapping, explicit final-review assignments, exact 75% pass, module approval followed by final approval, deactivation, sign-out after deactivation, and reactivation preserving completion.
- Cloud invitation creation and acceptance are blocked. Old Microsoft auth routes redirect home without starting OAuth.
- Synthetic Auth accounts and their learning records were deleted after the test. No email was sent.
- The real first Super Admin remains pending private password setup. The user's password was not created or inspected by the agent.
- Browser preview access timed out; the new account screens have not received browser visual QA. Production compilation and HTTP/API behavior were verified.
- No shared hosting or two-device browser test has been performed. SharePoint viewing still requires source permissions.
- Mailbox ownership is not automatically verified. Super Admin identity verification is required before activation. No self-service password reset is implemented.
- Supabase advisor reports leaked-password protection disabled. See https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection. Server-only registration limits and the retired invitation table intentionally have RLS without client policies.

The entries below are historical. Their Microsoft and invitation setup requirements do not apply to the current password-account workflow.

---

# First validation — observed results

Reviewed 27 November 2026. This is a local validation, not a production release or a complete 51-activity LMS.

## Implemented and exercised

- Name and four-department entry in local mode; first-run Microsoft button explains required setup.
- All 51 activities mapped from Yashraj's current checklist, retaining stable IDs across draft department orderings. Only Label & Mobile Printers is an active learning module.
- Two real SharePoint recordings embedded using URLs from the SharePoint embed dialogs. In the existing Microsoft-signed-in Chrome session, the first played to 10 seconds of 27:08 and the second to 11 seconds of 56:00. Both were paused after checking. No sharing permissions were changed. Other browsers and tenant policies were not tested.
- Written lesson, learner reading confirmation, recording self-confirmations, and editable learner notes.
- Eight draft questions scored on the server. The browser UI recorded 5/8 (62.5%) as not passed and 6/8 (75%) as passed. Both attempts remained after reload.
- Trainer request for further work, learner note update, resubmission, module verification, and final reviewer approval.
- Export endpoint returned a completed Markdown record containing both reviews, both quiz attempts, and an explicit single-module scope statement. The button exposes that download; no ClickUp page was created.
- API rejected learner attempts to call module/final approval (403), an incomplete quiz with client-supplied pass fields (400), and a stale revision (409). Answer keys were absent from the browser bootstrap payload.
- Local progress survived reload and a switch from the development server to a restarted production server. The production API returned the approved record, both attempts, and both reviews. The local record is stored in `.local-data/validation.json` and is ignored by Git.
- Curriculum search returned the three printer activities for `printer`.
- Desktop, tablet, and phone screenshots were inspected. Horizontal document overflow was checked at 1440, 768, 390, and 320 pixel viewports; narrow-screen tab and header issues were corrected.

## Automated checks

- `npm.cmd test`: 16 tests passed, covering the learning workflow, source curriculum hierarchy and ownership, individual PIN access, invitations and expiry, and Microsoft mail adapter acceptance/rejection with mocked network responses.
- `node tests/application.integration.mjs`: passed against a production server with disposable data. Covered source-assigned reviewers, module isolation, both approvals, Admin PIN access, invitation creation, single-use acceptance including concurrent requests, revocation, expiry, independent lockout, and refusal to send unconfigured email. The harness removed its disposable data afterward. No real email was sent.
- `npm.cmd run build`: passed the production build and TypeScript compilation.
- `npm.cmd run typecheck`: passed.
- Fresh production page load: no browser console errors or warnings.
- `npm.cmd audit --omit=dev --audit-level=high`: reported 0 vulnerabilities for installed production dependencies at the time of the check.

## Prepared but not live-verified

- Microsoft Entra sign-in through Supabase, including PKCE callback handling and company-tenant checks.
- Application-to-Supabase persistence with the server secret, source-to-account reviewer mapping, final reviewer assignments, and simultaneous requests from separate devices. Database-level tests are recorded below.
- Real Microsoft 365 email authentication, scoped sender permissions, and inbox delivery. The sending adapter was tested with mocked responses only.
- Supabase is provisioned; an Entra application and server credentials remain pending. Microsoft-dependent paths require administrator configuration and live integration tests before operational use.

## Deliberately outside this first validation

- Remaining 50 learning modules and their assessments.
- Live ClickUp archive creation, reminders, and the full curriculum editor.
- Real employee certification using local demonstration identities.
- Enforced viewing-duration tracking or proof that a person read the material.

## Review decisions

- Approve or revise the visual design and first-module experience.
- Trainer to approve adapted lesson wording, questions, and retry policy. Unlimited practice retries are a validation behavior, not an approved live assessment rule.
- Approve department priorities before expanding the curriculum.
- Configure Microsoft Entra applications and the server credentials before shared authenticated testing.

## Live Supabase setup, 27 November 2026

- Connected project: `pos-central-lms-prototype`, reference `bzhsobxhpzmqxncnzuoe`, region `ap-northeast-1` (Tokyo), status `ACTIVE_HEALTHY`.
- Initially empty application schema. Applied migrations `20261127063718_lms_validation` and `20261127063728_lms_invitations_and_module_reviewers`.
- All four application tables have RLS enabled. Anonymous users have no table read grants; authenticated users cannot directly insert or update application records. The server role has explicit select/insert/update grants.
- Invitation RPC uses security invoker and is executable only by the server role and database owner. The private profile trigger creates learner profiles regardless of user-supplied role metadata.
- Executed `tests/supabase.integration.sql` against the live project: profile creation, server record writes, valid invitation acceptance, expired/revoked/reused/mismatched-email rejection, revision-conflict protection, and learner record isolation passed. The transaction rolled back all fixtures; afterward Auth users, profiles, enrollments, and invitations each contained zero rows.
- Security advisor returned one informational notice for the intentionally server-only invitation table having no client RLS policies: https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy . No warning/error-level findings. Performance advisor reported the learner-assignment index as unused on this new database: https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index . Retained it for the planned assignment queries.
- Project URL, publishable key, tenant ID, and privately entered server secret are configured. Verified server-key access to all four application tables. Supabase mode is enabled, the production build passed, and the local API returned HTTP 200 with `mode=supabase`, `microsoftConfigured=true`, and all 51 catalog entries.
- Microsoft Azure provider is enabled. OAuth redirects to the supplied company tenant and client ID, requests `openid email`, and uses the expected Supabase callback. Browser sign-in is blocked by `AADSTS90095` (administrator consent required). Successful login, signed-in application writes, and email delivery remain unverified. No credentials were printed in these checks.

## Review access update

- Retained Module trainer and Final reviewer as separate stages. Each of the eight module reviewers has individual access and source-assigned modules. Final reviewer and Admin each use a separate PIN in local mode, with no default values.
- PINs are protected with salted scrypt hashes; API snapshots expose setup status only. Access expires after 15 minutes and locks when switching to Learner or signing out. Five incorrect attempts lock only that individual account for five minutes.
- Existing records retain their original review attribution. No PIN was configured in the user's actual validation data during testing.
- Inspected the setup dialog on desktop and at 390 pixels wide. PIN inputs are masked; the dialog scrolls within the viewport. The actual setup and unlock endpoints were tested with disposable data, not the user's chosen PINs.
- Windows transient file-sharing errors during atomic local saves are retried before returning an error.

## Invitations and curriculum organization

- Re-read the live Yashraj checklist and extracted all subsection headings from its tables. All 51 activity IDs and trainer assignments are retained. Introductory activities remain before the first subsection, as in the source.
- Inspected the grouped Learning path on desktop and a 390-pixel phone viewport. The three sections contain 15, 10, and 26 activities. Topic filters, activity previews, search, and sidebar topic navigation use the shared hierarchy. Filtering to Systems & Processes / Process Training returned six activities.
- Browser-tested Admin setup and unlock with synthetic credentials in a separate local data directory. Created an invitation through the form, opened its welcome page, and started the invited learner's journey. The resulting record had the supplied name and Support department. Existing user data and PIN settings were not configured or overwritten.
- Admin and Learning path pages had no horizontal document overflow at 390 pixels; the invitation welcome page was visually inspected at that width. The final form and invited learner page produced no browser console warnings or errors.
- The app reports Draft and keeps sending disabled while Microsoft mailbox and shared hosting setup are pending. The prototype does not claim an email was sent. Setup instructions and mailbox-scoping references are in `MICROSOFT_EMAIL_SETUP.md`.
- Automatic approval review rejected cleanup of `.local-data/ui-validation-20261127b` with “blocked by policy.” This ignored folder contains synthetic browser-test data only and was left in place. The separate API integration test fixtures were cleaned by their test harness.
