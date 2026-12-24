# WhatsApp update — apply over v4.0.3

Copy the three source files into your existing project, replacing the files with the same paths (src/catalog.mjs, src/site.js and scripts/build.mjs). This is an amendment to the v4.0.3 update, not a complete website. Rebuild with npm run build. No extra npm packages are needed.

Business WhatsApp: +91 95291 82309
Target: https://wa.me/919529182309
Existing call number remains +91 96655 69281 because the new number was specified for WhatsApp only.

Both direct WhatsApp links (generated from business.wa) and the prepared enquiry message target the new business number.

Run npm run check and verify the WhatsApp button opens the expected business account. Email activation and the database migration are separate pending steps. The video hero is not installed yet; generate and approve the clip first.

## Operations — pre-deployment hardening candidate

### Local development (separate from production)
- Install the supported Node 24.x version and run `npm ci`.
- `npm run dev:setup` creates a **local** account using an independent key and local database; `npm run dev:local` starts localhost. The launcher excludes Supabase, Resend and production bootstrap settings, enforces private preview, and stores local data under ignored `data/development/`.
- Production continues to use `npm start` with Render-injected variables. Do not copy Render secrets into local development or commit environment files, keys, backups or installers.
- For authorized operational checks only, use a private, ignored environment file containing current production credentials. Keep it outside ordinary developer workflows. Do not overwrite a persistent database's DATA_KEY.

### Release and security checks
- Run `npm run check` before any push. Run PostgreSQL integration tests with `VG_TEST_DATABASE_URL` pointing to a **disposable localhost PostgreSQL instance**; never point tests at Supabase production.
- The public build checks canonical URLs, robots, sitemap, structured data and the private preview guard. Search Console verification/indexing and real-device visual checks are separate acceptance gates.
- New enquiries use an escaped branded HTML email and plaintext fallback. Existing outbox records keep the legacy template body for idempotent retries. Do not roll back the *application code* to the old mailer while new-template messages are pending; content rollback within the CMS is unaffected.
- Use the owner account only for publishing, team changes, and encrypted backups. The initial setup token hash must stay removed after first-owner creation. Never paste credentials, TOTP seeds, or backups into chat or logs.

### Automated backup job (operator setup required)
- Provision an external, access-controlled backup directory, independent of Render's ephemeral filesystem, ideally a dedicated encrypted disk synced to a separately protected backup destination.
- Create an ignored `.env.backup` containing current production database settings, DATA_KEY, NODE_ENV=production, a separate DATA_DIR, and VG_BACKUP_DIR (absolute path to the existing external directory). Restrict access to that file and store the encryption key separately from the backup files. No email API key or admin setup token is needed.
- Run `npm run backup:scheduled` once from the project root and verify an encrypted bundle appears in the destination. Schedule this exact command daily through Windows Task Scheduler or an always-on operator host. Set working directory to the project, configure Node 24 PATH, run even when logged out if supported, and set an alert on nonzero exit. A sleeping/offline PC cannot run the job. Do not assume a free Render web service provides reliable scheduling.
- Rotate backup files according to a documented retention policy (e.g., 7 daily and 4 weekly copies), preserve separate offsite copies, and perform a monthly isolated restore using `npm run restore`. Never restore over production in place. Restores must identify the key version required. The job does not automatically delete previous backups.

### Monitoring and launch
- Configure a Render health check or approved uptime monitor against `/api/health` on the verified canonical host. It returns only a readiness result and 503 if the database is unavailable. Do not use uptime pings to circumvent free-instance inactivity policies.
- Inspect Render logs for structured `http_server_error` events with status and correlation ID. Avoid logging payloads, secrets or buyer details. Watch the mail outbox review count in admin Integrations. Provider acceptance does not guarantee inbox delivery.
- The Free service can cold-start despite a custom domain. A paid always-on service requires explicit approval; alternatively redesign public hosting separately.
- Before deployment, review all changes, run desktop/tablet/mobile browser tests, run a dependency vulnerability audit, confirm the backup schedule, and review Search Console index coverage. Keep the previous release recoverable and repeat a real enquiry test after deployment.

### v4.3.0 — Google sign-in and customer workspace

Google sign-in uses managed Supabase Auth (official Supabase JavaScript SDK).
It is disabled until both `SUPABASE_AUTH_URL` (the hosted project HTTPS origin)
and `SUPABASE_AUTH_PUBLISHABLE_KEY` (the project's sb_publishable_ key) are
configured. Do not use a secret/service-role key. Google OAuth client ID and
secret belong in Supabase Auth's Google provider, not Render. The Google Cloud
authorized redirect URI is the callback URL shown on that provider page.
Supabase Auth Site URL is `https://vertexglobals.in` and the allowed redirect
is `https://vertexglobals.in/api/account/google/callback`. Enable Google only;
disable email/password, phone, anonymous sign-in, other providers and manual
identity linking for this dedicated Auth project. Allow new users to sign up.
Do not expose the private Vertex database schema through the Data API.

Use a separate Supabase development project for OAuth integration tests. Its
allowed callback is `http://localhost:8002/api/account/google/callback` when
using port 8002. In PowerShell set `VG_DEV_SUPABASE_AUTH_URL` and
`VG_DEV_SUPABASE_AUTH_PUBLISHABLE_KEY` to the development project values and
`PORT=8002`, then use `npm run dev:local`; the static preview does not serve
authentication APIs. The launcher strips production Auth credentials.

The backend exchanges the provider code using PKCE, retrieves the authenticated
Supabase user and accepts a single verified Google identity. It retains only
the existing Vertex Global application session; the temporary Supabase
session is revoked. Existing account IDs, links, permissions, customer
history and encryption key are preserved. Supabase Auth identities themselves
live in Supabase's managed auth schema and are not included in the Vertex
application backup; plan separate provider recovery and backup procedures.

Existing administrators sign in normally using password and TOTP. In Settings,
link Google using the same verified Google email; Google administrator sign-in
then requires the existing authenticator code. Customer sign-in never creates
or grants an administrator role. If Google is disabled or unreachable, existing
administrator sign-in and guest enquiries still work. Admin Google identities
are immutable links; an operator-managed recovery/relink process is required
if the linked Google identity is lost. No Google access/refresh tokens are stored.

The customer workspace supports profile editing, category bookmarks, enquiry
history/status (only enquiries submitted while signed in), and starting a
similar enquiry. Owners can suspend/reactivate customer accounts. Old guest
enquiries are not linked by email, which prevents unauthorized history access.
The customer list and history currently display up to 100 records. All database
changes are additive; the existing content, owner, records, and encryption key
must be retained. Take a verified encrypted backup before deploying.

## v4.3.1 release validation
See [Operations and administrator guide](docs/OPERATIONS.md). Automated release-quality workflow checks dependencies, regression tests, a disposable localhost PostgreSQL database and multi-browser viewport smoke tests. Responsive hero variants are derived at build time from the existing approved artwork. No business functionality or visual layout redesign is introduced.
