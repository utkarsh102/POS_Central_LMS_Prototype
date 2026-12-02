# Deploy this LMS on Vercel

The repository root is the Next.js app. It uses Node.js 24.x and the committed npm lockfile. Vercel configuration is in `vercel.json`.

1. In Vercel, choose Add New Project and import `utkarsh102/POS_Central_LMS_Prototype`.
2. Keep the framework preset **Next.js** and root directory **./**. Build is `npm run build`; install is `npm ci`. Leave the output directory at the framework default.
3. Add these Production environment variables privately in Vercel Settings. Copy the three Supabase values from your local `.env.local`; never commit the file or paste keys into an issue:
   - `LMS_MODE` = `supabase`
   - `APP_URL` = the exact production HTTPS origin, such as `https://your-project.vercel.app`, without a trailing path
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY` (server only; never add a NEXT_PUBLIC prefix)
4. Deploy from `main`. If Vercel assigns the production hostname after the first deployment, update `APP_URL` to that hostname and redeploy. The app deliberately rejects form requests from other origins.
5. Use the existing Supabase project and accounts. All six migrations are already applied there; do not rerun them or recreate the accounts.
6. Complete the Operations Super Admin password setup on localhost before using that account on Vercel. The `/setup` endpoint is intentionally disabled on hosted platforms. A pending, expired setup link can be regenerated locally using the command in README.md.
7. Verify registration, activation, trainer first-login password replacement, saved learning progress, quiz notifications, and password reset on the hosted URL before distributing it.

Do not set `LMS_MODE=local` on Vercel. Filesystem demo records and private setup tokens are not uploaded. Runtime persistence uses Supabase. The local trainer provisioning roster is also excluded; deployed reviewer accounts and assignments already live in Supabase.

Preview deployments need their own exact `APP_URL` if you enable their database environment variables. Keep production credentials out of unrelated previews. Microsoft credentials are not needed. SharePoint recordings still require the viewer's resource permissions.

GitHub upload is not a Vercel deployment. No Vercel project is created by committing this configuration.

Official references: [Next.js on Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs), [environment variables](https://vercel.com/docs/environment-variables), [Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions).
