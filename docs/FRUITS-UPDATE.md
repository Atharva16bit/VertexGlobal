# Fruits / pomegranate update — v3.1.0

- Replaces the Chillies category with Fruits, featuring pomegranate. No red/green chilli listing remains in the current catalogue.
- Updates homepage artwork and copy, product cards, /products/fruits/, filters, enquiry selections/validation, admin, FAQ, metadata, sitemap and llms summary.
- Existing accounts, encryption key, enquiries and unrelated saved edits are retained. On startup an old chilli draft is migrated; an active published catalogue is rebuilt with the replacement fruit category. A pre-upgrade SQLite snapshot is saved privately as DATA_DIR/before-fruits-v31.sqlite. Existing historical enquiries keep their original details.
- Old release rollback is blocked if it would restore the retired category. Source-version rollback needs the corresponding source/database backup and review.
- Five categories remain: Onions, Fruits (pomegranate), Spices, Jaggery, Textiles. Other fruit availability must be confirmed; no invented varieties, grades or certification.
- Raster artwork generated with built-in image generation: replace only the chilli pile in the handoff with whole/cut pomegranates while preserving hands/fabric/products; separate cream-background pomegranate category photo. Assets are illustrative, optimized as WebP. Prompt scope and image status are recorded here.

## Apply to your current folder

1. Stop the server (Ctrl+C). Make a backup copy of your existing project including private .env and data; do not upload that backup publicly.
2. Extract this ZIP into a separate folder first. Copy its project files into your existing project, keeping your existing .env and data folder. Do not delete or replace those private files.
3. Using the supported Node 24.14–24.x runtime, run npm ci, npm run build, npm run check, then npm start.
4. No account setup/reset is needed for an existing successfully enrolled account. Open localhost:8000 and hard refresh. Check Fruits in the public catalogue and admin.
5. This update remains private/noindex by default. Production launch steps remain in ADMIN-AND-LAUNCH.md.

Earlier baseline checklist/browser evidence is retained as history; this catalogue update is validated by automated migration, server enquiry and build checks, not a new full browser/accessibility or live-host audit.
