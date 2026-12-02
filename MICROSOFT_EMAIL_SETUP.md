> Historical setup reference: superseded December 1, 2026. Microsoft sign-in and cloud invitations are disabled. Use email/password registration and Super Admin activation; see README.md. No email delivery is configured or required.

# Microsoft 365 invitation email setup

The application supports company mailbox invitations through Microsoft Graph. The Supabase project and both database migrations are configured and database-tested as of 27 November 2026. Microsoft sign-in, the sending application, sender mailbox, server secret, and shared deployment remain pending. Local drafts and invitation previews are available now; real email sending stays disabled until the required configuration exists.

For the sign-in app, the Supabase Web redirect URI is `https://bzhsobxhpzmqxncnzuoe.supabase.co/auth/v1/callback`. This is separate from the LMS callback allowlist entry, initially `http://localhost:3000/auth/callback`. Register the sign-in app for the company tenant only. App registration access does not itself grant permission to authorize mailbox sending.

## Administrator configuration

1. Select the company mailbox that will send onboarding invitations. Register a company-owned Microsoft Entra application for the sender. Keep its credentials separate from the browser and from the Supabase OAuth provider credentials.
2. Authorize application mail sending, scoped to this mailbox. Exchange Online Application RBAC supports the `Application Mail.Send` role with a resource scope. Avoid leaving an additional organization-wide Entra mail permission that bypasses that scope: Microsoft documents these permissions as additive. The Microsoft administrator must verify both allowed-sender and disallowed-mailbox access. [Microsoft: Application RBAC](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac).
3. Configure the following server-only environment variables through the hosting platform: `MICROSOFT_TENANT_ID`, `MICROSOFT_MAIL_CLIENT_ID`, `MICROSOFT_MAIL_CLIENT_SECRET`, and `MICROSOFT_MAIL_SENDER`. Do not put credentials in chat, Git, frontend code, or logs. This implementation requests an app-only token using the client-credentials flow and the Graph `.default` scope. [Microsoft: Get access without a user](https://learn.microsoft.com/en-us/graph/auth-v2-service).
4. Complete Microsoft sign-in and Supabase setup described in the README. Apply both SQL migrations in order. Set `LMS_MODE=supabase` and `APP_URL` to the shared HTTPS address. A localhost invitation cannot open the same learning record on another employee's system.
5. Give the administrator's authenticated profile the `admin` role. Map every module reviewer's profile to its source reviewer ID below. Final reviewers retain the existing learner-specific assignments. Learners cannot choose their own permissions.
6. Send one approved internal test invitation from the Admin workspace. Confirm it in the sender's Sent Items, the employee's inbox, and the LMS invitation record. Test account matching, one-time acceptance, expiry, revocation, and persistence from a second device before operational use.

## What the app sends and records

The admin enters the employee name, company email, department, and expiration date. The employee receives a personal link and signs in with the matching company Microsoft account. Acceptance creates their learning record using the invited department.

Only the token hash is stored. Sending a fresh invitation rotates the token and invalidates the earlier link. Revocation prevents acceptance; it does not delete an already created learning record. Draft previews on localhost are for testing and do not send mail.

Microsoft Graph returns `202 Accepted` after accepting a send request. The app records **Email accepted**, which does not prove delivery to the inbox. A timeout or rejection does not produce a success status; check Sent Items before retrying an uncertain request. [Microsoft: sendMail](https://learn.microsoft.com/en-us/graph/api/user-sendmail?view=graph-rest-1.0).

## Source reviewer mappings

- Akash Khare: `akash-khare`
- Anupam Karaiya: `anupam-karaiya`
- Tripti Mandal: `tripti-mandal`
- Ankit Arora: `ankit-arora`
- Aditya Singh: `aditya-singh`
- Kamlesh Kumar: `kamlesh-kumar`
- Mohit Kumar Sharma: `mohit-kumar-sharma`
- Michael: `michael`

Set `profiles.source_reviewer_id` to the matching ID and `profiles.role` to `module_trainer`. Module access is checked against the curriculum's ClickUp trainer field. The directory displays all 51 assignments, but only Label & Mobile Printers currently has a live learning and review workflow.
