> v4.0.2: expanded catalogue. Existing-install upgrade steps: docs/EXPANDED-CATALOGUE.md.

# Vertex Global — website and admin portal

Complete source and a private-review HTML build for **vertexglobals.in**. Node 24 serves the public catalogue and an authenticated admin portal with a persistent SQLite database. The hero is static; rejected fabric effects and replay controls are absent.

## Run on Windows / macOS / Linux

Install Node.js **24.14 or newer within version 24** and Python 3 (Python is used only for offline checks).

```sh
npm ci
npm run build
npm run check
npm run setup
npm start
```

Open **http://localhost:8000** and **http://localhost:8000/admin/**. Use localhost consistently, not 127.0.0.1: host/origin checks are intentional. Stop an earlier server with Ctrl+C first.

`npm run setup` creates your private configuration and first account. Enter your own email, a 14–128 character password and role `owner`. Manually enroll the displayed secret in an authenticator app (6 digits, 30 seconds, SHA-1), confirm the current code, then wait for the next code before signing in. There is **no default account or password**. The authenticator secret is printed only in your local setup terminal; protect it. Do not copy the blank .env.example over the configuration created by setup.

The first run automatically creates an encrypted local backup once the server is running and an account exists. Keep the DATA_KEY separately backed up. Losing it makes stored enquiries, authenticator secrets and encrypted backups unrecoverable.

## Admin capabilities

| Function | Owner | Editor |
|---|---|---|
| Edit nine existing categories and their listed products, specifications and FAQs | Yes | Yes |
| Upload JPEG/PNG/WebP and choose category image | Yes | Yes |
| Edit titles/descriptions for 15 content routes | Yes | Yes |
| Save draft / inspect saved category preview | Yes | Yes |
| Publish saved draft and roll back previous releases | Yes | No |
| Read enquiries and change their status | Yes | No |
| Inspect audit events / create encrypted server backup | Yes | No |

Publishing builds a new HTML version and switches the active release only after a successful build. Saving a draft does not publish. A conflicting revision is rejected. The saved preview is a category card, not a full unpublished-site preview. New routes, business identity, homepage structure and new product categories still require source edits. Account creation/reset uses the trusted server CLI, not public signup.

## Buyer enquiries

Preparing/reviewing a message is local. **Submit enquiry to Vertex Global** is an explicit separate action that stores a validated, encrypted record in the owner inbox. A receipt appears only after server acceptance. Opening WhatsApp does not send a message and does not create a website lead. There are no email/SMS notifications, CRM integration, customer accounts, payments or inventory management. The owner should check the inbox; its current list is capped at the latest 100 records.

## Important files

- `server/`: HTTP backend, permissions, SQLite, encryption, validation and backups.
- `admin/`: admin HTML, CSS and JavaScript.
- `scripts/build.mjs`: generated page templates and metadata.
- `src/catalog.mjs`: baseline product content and business identity.
- `src/`: public styles and progressive enhancement.
- `dist/`: 17 complete HTML pages, assets, sitemap, robots and llms.txt. This directory alone does **not** include the admin backend.
- `docs/VertexGlobal-Audit-Checklist.html`: searchable mapped checklist.
- `docs/ADMIN-AND-LAUNCH.md`: setup, operations, hosting and launch gates.
- `docs/SECURITY-FINDINGS.md`: controls, threat boundaries and limitations.
- `deploy/`: example Linux service and reverse proxy. Adapt after hosting is selected.

## Hosting and release

GoDaddy currently supplies the domain only. Choose a Node 24 host with **persistent writable local storage**, process supervision, HTTPS/reverse proxy support and SSH/terminal access. Use one app instance with this SQLite design. Static-only hosting, uploading just dist/, and `python -m http.server` cannot run admin or accept enquiries. Ephemeral serverless disks are unsuitable. See deployment instructions before buying hosting.

Default output is **private/noindex**. This prevents intended indexing, not unauthorized viewing: a remotely reachable private review needs host-level access control. The public site is not deployed, Search Console/Bing are not verified, and no ranking/security guarantee is made. Before going live, complete the remaining checklist and explicitly build/publish in public mode. `npm run check` intentionally restores a private build; run it before the final public build.
