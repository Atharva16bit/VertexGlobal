# Vertex Global hero, UX and email update — v4.0.3

Prepared against the current GitHub main source, 16 December 2026. This is a changed-files overlay, not a complete replacement repository. The database/admin upgrade remains deferred.

## Install

1. Save your current work. In the repository run `git status --short`; review any local edits before overwriting the files listed in this ZIP.
2. Copy the ZIP contents into `E:\FRONT-END\Projects\VertexGlobal`, preserving the `src`, `server`, `scripts` and `docs` folders. Replace all listed files together. Do not copy files from the separate unfinished v4.1 admin update.
3. Use Node 24 (project range >=24.14 <25), then run:

```powershell
npm ci
npm run build
npm run check
```

4. Inspect your local site with `npm start` at http://localhost:8000. Keep local mail environment variables unset for a preview that cannot email anyone. The preview stores submissions locally. Production refuses submission when mail configuration is absent; the page displays a direct contact fallback.
5. After checking, stage only the update paths and commit. The ZIP contains no .env, data directory, generated dist, uploads or logo replacements.

```powershell
git add package.json package-lock.json src/styles.css src/site.js src/enquiry-submit.js scripts/build.mjs scripts/check.mjs scripts/admin.test.mjs scripts/catalog.test.mjs scripts/enquiry-mail.test.mjs server/app.mjs server/config.mjs server/enquiry-mail.mjs docs/HERO-EMAIL-UPDATE.md
git commit -m "Improve responsive hero and queue sales enquiry emails"
git push origin main
```

## Email activation (required before production forms work)

Your GoDaddy/Titan mailbox receives email. It does not automatically authorize your website server to send email. This update uses the Resend HTTPS API, without new npm dependencies. It does not use your mailbox password.

1. Create/sign into https://resend.com and add **notify.vertexglobals.in** as a sending domain. Use a sending-only configuration; do not enable inbound receiving for your business mailbox.
2. Add only the DNS records Resend supplies for this sending subdomain and verify it. Keep the apex website A, www CNAME, existing GoDaddy email MX, SPF, DKIM, DMARC and Google/Bing verification records. Do not replace the business mailbox MX or add a second apex SPF record. Use exact provider-supplied names/values, not guessed DNS values.
3. Create a sending API key and set these two variables in Render's Environment:

```text
RESEND_API_KEY=<your Resend sending API key>
ENQUIRY_MAIL_FROM=website@notify.vertexglobals.in
```

4. Keep your existing DATA_KEY, SITE_ORIGIN=https://vertexglobals.in, PUBLIC_SITE=true and NODE_ENV=production. Save and redeploy. Do not commit keys.
5. Submit a clearly marked test enquiry with a real reply address. Confirm the reference page appears, Resend shows the message accepted/delivered, the full enquiry reaches sales@vertexglobals.in, and clicking Reply targets the buyer. Check spam too. A website receipt confirms storage, not inbox delivery.

All website form email notifications target **sales@vertexglobals.in**. The sender is the verified website subdomain; Reply-To is the buyer. User input cannot choose recipients or subjects. Direct mailto links also point to sales. WhatsApp remains a separate, explicitly chosen channel: a WhatsApp-only message does not automatically create an email.

Without the two variables, production submissions return a clear 503 message and direct contact instructions. No email delivery was activated or sent during this update. Provider/account limits and sender verification still apply.

## Behaviour and failure handling

- An encrypted enquiry and its queue row are saved in one SQLite transaction before the email worker runs.
- The notification contains the reference, buyer/company details, product quantities/specifications/packaging, destination, timing and additional requirements.
- Plain-text messages keep supplied HTML inert. API credentials stay on the server.
- API acceptance is recorded as `accepted`; this is not a delivery/read confirmation.
- Temporary failures retry while the app is running, with exponential backoff. Provider requests reuse an idempotency key. Retries stop after 23 hours from the first attempt, before Resend's 24-hour deduplication window expires, and require review.
- Invalid credentials/domain failures are marked `review`. Review provider settings and logs; no unbounded resend loop.
- Pending rows resume on startup only if the same SQLite database still exists. No old enquiries are automatically mass-emailed. No delivery webhooks are included.
- Mail statuses are exposed to the existing owner inbox API; a new mail-status admin screen is not part of this update.

**Storage limitation:** Render Free uses an ephemeral filesystem and sleeps when idle. A restart/redeploy/spin-down can lose the local database, pending notifications and admin data. A timer does not keep the service awake. This update cannot guarantee every email survives those events. The next database stage must move enquiry records AND the mail queue into durable storage. Until then, monitor the sales mailbox/provider and keep direct email/WhatsApp available.

## Design and language changes

- One high-resolution hero artwork on every breakpoint, with its aspect ratio preserved. No alternate mobile image source.
- Desktop copy/art split; mobile headline → artwork → description → actions. The artwork blends with the cream background.
- Short GSAP entrance without continuous motion, cursor dependence, pinned scrolling or a loader. Reduced-motion users see static content. The page is visible if GSAP is unavailable.
- More readable heading tracking, shorter mobile header, accessible button sizing, two-column category links and compact footer spacing. Existing navigation, product filtering and enquiry preparation remain.
- Clearer homepage/product-requirement copy, consent guidance and submission labels; sales contact links in footer/contact. Privacy explains email processing and retention accurately.
- Uses the existing image; no newly generated image, logo replacement, fabricated certificates, stock or service guarantees.
- Version bump causes existing published snapshots to be rebuilt while preserving draft content. User-saved CMS text/SEO overrides can still supersede defaults and should be reviewed separately.

## Checklist

Completed in code and automated checks:
- [x] Fetch current main files before editing.
- [x] Same hero image source for desktop and mobile.
- [x] Responsive hero layout and short GSAP entrance.
- [x] Reduced-motion and no-animation fallback.
- [x] Heading spacing, mobile header/footer and action sizing adjusted.
- [x] Reviewed generated page copy, contact labels, consent and privacy wording.
- [x] Sales recipient fixed; buyer used as Reply-To.
- [x] Encrypted transaction/outbox, retry handling and idempotency.
- [x] Version and release-regression expectations updated.
- [x] 51 automated tests pass (10 security + 35 existing admin/catalog + 6 email).
- [x] 17 HTML pages / 15 sitemap URLs and structural/public-release safeguards pass.

Still required before marking live work complete:
- [ ] Review on actual phone Safari/Chrome and desktop at 320, 375/390, 768 and 1440 px. Verify no overflow, image cropping, overlapping header, unreadable text or hidden actions. Local browser preview access was blocked by the preview gateway, so visual acceptance is not claimed.
- [ ] Test keyboard navigation/menu, product filters and full enquiry preparation/submission in a browser.
- [ ] Verify reduced motion and JavaScript-disabled fallback on devices.
- [ ] Configure/verify Resend sending subdomain and Render variables.
- [ ] Deploy all changed files together and confirm the live public build remains indexable.
- [ ] Send one test enquiry and confirm actual sales mailbox receipt and Reply-To.
- [ ] Test invalid/expired token and retry UI on live deployment.
- [ ] Move admin/enquiry database AND notification outbox to durable storage in the next stage.

## Sources

- https://resend.com/docs/api-reference/emails/send-email
- https://resend.com/docs/dashboard/emails/idempotency-keys
- https://render.com/docs/free
