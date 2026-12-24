# Vertex Global v4.3.1 — operator and administrator guide

## Architecture and trust boundaries
Browser → Render Node 24 app → Supabase private PostgreSQL (TLS session pooler, port 5432). Public content is built from the active CMS release; draft edits are separate. Enquiries are encrypted in the database and queued through Resend. The owner and editor roles are enforced server-side. Supabase Auth supplies verified Google identity; app sessions and existing TOTP enforce admin rights. Guest enquiries do not require an account. No CRM, ERP or AI agent is included.

## Daily administrator duties
- Sign in at /admin/ with the existing password and authenticator code. Keep the owner account private; grant editor access only as needed.
- Pages & content or Products: modify fields, save draft, reload and confirm the draft, then review Publishing. Only publish approved changes. Rollback selects a previous release; it is not a database restore.
- Enquiries: review the buyer details and change the status as appropriate. Check Integrations for mail needing review. Do not reply to test enquiries as if they were orders.
- Media: upload approved photos only; preview and associate them with a product before publishing.
- Security & audit: investigate unfamiliar activity, revoke access when needed. Change credentials via the provider securely; never paste secrets into messages.
- Backups: create and download encrypted copies. Save outside the repository.

## Development and release
Separate local development: `npm ci`, `npm run dev:setup`, `npm run dev:local`. Development uses a separate local database/key, strips production email and database configuration, and stays noindex. Never copy the production key into this dev setup.

Before pushing: `npm run build`, `npm run check`, `npm audit --audit-level=high`. For browser tests: `npx playwright install chromium firefox webkit`, then `npm run test:browser`. To run PostgreSQL tests, provision a disposable localhost database named **vertex_test** with a test-only password, set VG_TEST_DATABASE_URL, then run `npm run test:postgres`. The tests reset the private test schema; never use production. CI automatically repeats these checks in isolated runners with no production secrets.

Inspect Git status and diff; stage only intended source/docs/generated assets. Do not commit .env files, encryption keys, actual backups, certificates with private keys or binaries. Render build is npm ci && npm run build, start npm start. Retain existing production secrets and site origin; PUBLIC_SITE=true only on the live service. After reviewing passing GitHub Actions and taking a verified backup, deploy the approved commit and record its SHA. Code updates recompile the active published snapshot separately from the saved draft.

## Live acceptance after deploy
- Confirm apex domain, HTTPS, www/canonical redirect, /api/health and 404.
- In Render Settings set Health Check Path to /api/health once v4.3.1 has deployed. The exact GET route can respond to Render's internal HTTP probe, not any other route; verify the service stays healthy. Keep alerts enabled for deploy failures and health events. No paid plan or external ping service is enabled by this release.
- Review structured http_server_error logs by request ID. Check readiness status without exposing buyer details. A Render Free service may sleep; a custom domain does not prevent this. Do not use artificial pings to avoid platform limits.
- Check desktop/mobile layout, product pictures, enquiry selection and submission, receipt and actual email.
- Use an operator-approved temporary draft, verify save, publish only approved content, then verify rollback. Return original release content. Upload a labelled fixture photo only if authorized; verify after redeploy and remove it safely. Confirm owner/editor permissions and revoke any temporary test account.
- Search Console: verify the existing domain property, submit https://vertexglobals.in/sitemap.xml and inspect the home/product URLs and indexing reports. Do not treat sitemap validation as proof of indexing.
- Google login tests are intentionally out of this release acceptance scope.

## Backup and disaster recovery
The backup includes app DB records and media, not the managed Supabase Auth identity database. Before an app release, make an encrypted backup and verify it with an isolated restore. Keep the current DATA_KEY separately from the encrypted bundle; loss of key makes recovery impossible. Do not overwrite the production data key.

For recurring backups, provision an access-controlled external directory independent of Render and preferably an encrypted offsite copy. Prepare ignored `.env.backup` with NODE_ENV=production, DATA_KEY, DATABASE_URL (session pooler), DATABASE_PASSWORD if needed, DATABASE_CA_CERT, SITE_ORIGIN, separate temporary DATA_DIR and absolute VG_BACKUP_DIR. No email keys needed. Restrict the file to the backup operator. Use `npm run backup:scheduled` once. On Windows run `powershell -File scripts/register-backup-task.ps1` to verify the first backup and register a daily 09:00 interactive-user task. It will not reliably run when the PC is sleeping/offline or logged out. Use an always-on authorized operator host if necessary; independently monitor the last success, copy offsite and retain 7 daily, 4 weekly copies. No automatic deletion. Keep the export and encryption key in different protected locations.

Restore drill: choose an empty local folder, configure only the matching key in a private environment and run `npm run restore -- <backup> <empty-directory>`. The restore performs a SQLite integrity check and clears all saved sessions and pending setup/OAuth challenges. Verify recovered content, enquiries, media and counts without opening the recovered database to public traffic. Never point a recovery drill to live Supabase. For disaster recovery, import into a verified empty replacement database using db:import and the same key; reconcile managed Auth, queued mail and release records, test privately, then switch the production connection with owner approval. Retain the previous database securely. Repeat the isolated drill monthly.
