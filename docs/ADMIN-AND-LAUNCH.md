# Admin operations and launch handoff

Date: 4 December 2026 · domain: https://vertexglobals.in · hosting not chosen.

## Local setup

Follow README.md. Run commands from the project root. Python is only an offline verifier; the web server and backend are Node. Generated HTML is in dist/index.html and dist/<route>/index.html. The build templates are in scripts/build.mjs rather than a hand-maintained root index.html.

Use `npm run setup` interactively on a trusted terminal to create named owner/editor accounts. To reset a named account's password and MFA, rerun setup with its email and type RESET when prompted. Reset revokes its sessions. Keep at least one owner. No public reset endpoint or default password exists. Account recovery therefore requires secure server access. Do not share accounts or check .env into Git.

Authentication uses a password plus an authenticator code; no email service is required. Server time must be synchronized. A code already used to enroll/sign in cannot be reused. Sessions expire after 30 minutes idle or 8 hours absolute. Logout revokes the session. Passwords are salted scrypt hashes; TOTP secrets and enquiry payloads are AES-256-GCM encrypted. Keep DATA_KEY separate from backups and do not rotate it by simply replacing the value: old encrypted records would become unreadable.

## Content workflow

1. Sign in at /admin/ and edit product copy, specs, FAQs, alt text or SEO fields.
2. Save the draft. Other editors' stale revisions are rejected; reload before retrying.
3. Upload still JPEG, PNG or WebP images up to 5MB / 16 million pixels, at least 200×200. The server decodes, strips metadata, resizes to a maximum 1600px and converts to WebP. Select the returned image and save. SVG/documents/animated images are not supported uploads.
4. Review the saved category preview and copy. The owner publishes the saved revision. Refresh the public page to see it; immutable version folders support rollback.
5. If necessary, roll back from Publish & versions. This restores the previous site and saved draft; rollback is a content operation, not a database/code deployment rollback.

The source catalogue seeds the database only once. Later source copy edits do not overwrite existing admin drafts. To change public business details, update source and deliberately migrate the draft if relevant. Nine category routes remain fixed; their listed product names, descriptions, specs and FAQs are editable. UI lists show the latest 100 enquiries/audit events and latest 30 releases; records are not automatically deleted. Pagination, deletion/export, full-site draft preview and remote account management are outside this release.

## Backups and restore

The running process checks hourly and creates an encrypted `.vgbackup` when the previous backup is over 24 hours old. Owners can also request a backup in Operations. Files stay in DATA_DIR/backups and include an online SQLite snapshot, uploads and published releases. Backups do not include source, dependencies, .env or DATA_KEY. Preserve the project ZIP/source separately.

This is local backup creation, **not an offsite disaster-recovery service**. Arrange encrypted off-server copies, retention, available-disk monitoring and alerts. Nothing prunes old uploads, versions, leads or backups automatically. The bundled backup has a 250MB raw-content ceiling and buffers its archive in memory; use managed storage/database backups before exceeding this small-business single-instance design. Do not expose the data directory via Nginx/static hosting. On Windows restrict NTFS permissions; Unix permission bits alone do not set Windows ACLs.

Restore drill (stop the app first):

```sh
npm run restore -- /secure/path/vertex-backup.vgbackup /secure/path/empty-restore-folder
```

The command decrypts with the configured DATA_KEY, restores to an empty directory only, verifies SQLite integrity and revokes restored sessions. Set DATA_DIR to the new directory and restart after checking ownership/permissions. Keep the original directory until verification completes. Database integrity, encrypted enquiry survival and release/upload restoration are covered by local automated tests; run a drill on the actual host too.

## Hosting requirements

- Node.js 24.14–24.x, npm installation including sharp's platform-specific optional dependencies; build/start scripts and an assigned PORT.
- Persistent writable volume for DATA_DIR across restarts/deployments; one running app instance. Do not use multiple instances sharing this SQLite file or an unreliable network filesystem.
- Enough memory for a 128MB scrypt operation, image processing and small backups. Test your actual memory budget and traffic; this is not a high-volume multi-tenant platform.
- SSH/secure terminal for setup/recovery, TLS reverse proxy, firewall, service supervisor, logging and offsite backups.

GoDaddy domain registration does not provide these resources. A suitable VPS or a verified Node-capable plan can be used; check persistence, terminal access and native sharp support before paying. No hosting purchase, DNS change, certificate or external deployment has been performed.

## Production configuration and launch order

1. Run all checks on the clean source before shipping. Install on the selected server using `npm ci` (do not copy local node_modules across operating systems).
2. As the dedicated app user, run setup on the host. Keep .env private, DATA_DIR outside web roots, and a separately protected copy of DATA_KEY. Move existing private data only through the documented backup/restore process.
3. Adapt deploy/vertex.service and deploy/nginx.conf. Only the reverse proxy should reach the app's PORT. Block external access to that port. Set exact trusted proxy peer addresses; never trust arbitrary X-Forwarded-* headers. The supplied Nginx overwrites them. On managed hosting confirm its socket IPs and forwarded-proto behavior with the provider.
4. Set `.env`: NODE_ENV=production; SITE_ORIGIN=https://vertexglobals.in; PORT to the host's port; DATA_DIR to the persistent directory; TRUSTED_PROXY_IPS to actual proxy peers. Keep PUBLIC_SITE=false for gated review. Production requires HTTPS forwarding and issues Secure cookies. Do not use development mode as a production workaround.
5. Point root/www DNS to the chosen host, provision valid TLS for both names, verify HTTP→HTTPS and www→apex redirects, paths and queries, actual headers, genuine 404s, upload behavior, permissions and restart persistence. Preview access control must also protect API routes and must be compatible with enquiry/admin POSTs during testing.
6. Approve business/contact/product claims, image usage, privacy/retention policy, consent wording and who may access enquiries. No invented certification, shipment history, testimonials or legal clearance is supplied.
7. For public launch set PUBLIC_SITE=true and SITE_ORIGIN=https://vertexglobals.in in the runtime environment; run `npm run build`, restart the app and **publish the saved draft again**. A previously active private release otherwise keeps its private HTML/robots metadata. Do not roll back to an older private release after launch without rebuilding/publishing it in public mode. `npm run check` restores private dist output: do not run it after the final public build without rebuilding.
8. Verify public homepage and every canonical/OG/sitemap/llms URL, robots Allow, absence of public noindex, redirect chain, security headers and /admin/ noindex. Sitemap should contain 15 content URLs; exclude thank-you, admin and 404.
9. Verify the domain property in Google Search Console (DNS TXT), verify Bing Webmaster Tools, submit https://vertexglobals.in/sitemap.xml and inspect primary URLs. No real verification token is supplied. Search Console does not host the website or guarantee indexing.
10. Decide whether analytics are needed and the applicable consent behavior. Add actual IDs only. Count accepted server enquiries as submissions; opening WhatsApp is not a completed lead. Measure deployed CWV, mobile/keyboard/screen-reader behavior and actual buyer completion, then monitor errors, indexing and backups.

Do not advertise this as “100% secure”, guaranteed SEO/GEO/AEO ranking or fully legally approved. The checklist distinguishes implementation from external/live validation.
