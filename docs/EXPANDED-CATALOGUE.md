# Expanded catalogue — v4.0.2 — 11 December 2026

## Included scope

Nine categories retain the existing fresh produce routes and add four new groups:

- Onions: fresh onions.
- Fruits: fresh pomegranate.
- Cereals: basmati rice, non-basmati rice, wheat, maize (corn grain).
- Vegetable Powders: dehydrated onion, garlic, ginger, moringa and beetroot powders.
- Fruit Powders: banana, pineapple, pomegranate and guava. Dried or freeze-dried processes are requests to confirm, not an assertion that every product is available in both forms.
- Jaggery: powder, blocks and cubes.
- Millet Flours: ragi, jowar and bajra.
- Spices: turmeric powder, coriander powder and black pepper (whole or ground).
- Textiles & Linen: terry towels, bath towels, bedsheets, bed linen and fabric sourcing.

The earlier red/green chilli exclusion remains in force, including red chilli powder. Maize is listed as cereal grain; planting seed, germination and seed certification are not assumed. Organic jaggery and gluten-free flour requirements can be discussed, but certified supply must be verified for the actual lot/facility. No unsupported certification, year-round availability or inventory claims were added.

## Website changes

- Seventeen generated HTML pages / fifteen sitemap content URLs, full initial HTML and nine category detail pages.
- Each category lists its named products and links to an enquiry with that product prefilled. Related category cards and footer/navigation stay connected.
- Search includes the named products (e.g. basmati, moringa, guava, towels). Filters, category selection, units and server validation derive from catalogue data instead of a five-category limit.
- Optional product suggestions in the specification field; buyers can supply grade and multiple product quantities in free text.
- Admin listed-product editor (one name per line, 1–20 entries, case-insensitive duplicate rejection), nine category drafts, images, specs, FAQ and fifteen SEO routes.
- Four new illustrative generated photographs for cereals, vegetable powders, fruit powders and millet flours, optimized to WebP. Existing static handoff hero retained.
- Existing authentication, owner/editor permissions, encrypted enquiries, publish/rollback and backups preserved. No GitHub upload or deployment performed.

## Existing-install upgrade

1. Stop npm start with Ctrl+C. Back up your existing project including private .env and data; keep that backup private.
2. Extract the new ZIP separately, then copy its project files into your existing project. Keep your existing .env and data folder; this ZIP has neither.
3. With Node 24.14–24.x, run npm ci, npm run build, npm run check, npm start.
4. No setup/reset is required for an existing enrolled account. Check the catalogue, hard refresh the browser and open /admin/.
5. Startup upgrades v3/v3.1 drafts and, if present, rebuilds the separately published snapshot. Other category edits, accounts and historical enquiry details remain. A pre-upgrade SQLite snapshot is saved privately as DATA_DIR/before-catalog-v4.sqlite. Repeat startups do not repeatedly migrate.
6. Old content rollback is blocked where its schema would remove the new categories/products. Keep source and data backups together for a reviewed full-version rollback.

## Verification boundaries

Automated build/API/migration checks and public browser checks are recorded with this release. Hosting, production TLS, offsite backups, authenticated admin browser acceptance, Search Console/Bing, live CWV and full accessibility remain pending. Default output stays private/noindex until the separate launch stage.

## Image-generation provenance

Built-in image generation created four cream-stone product photographs: (1) basmati/non-basmati rice, wheat and maize kernels; (2) five dehydrated vegetable powders with matching ingredients; (3) four fruit powders with matching fruit; (4) ragi/jowar/bajra flours and grains. Prompts required natural light, photorealistic ingredient textures, responsive-crop space and no labels/certification/watermarks/chillies. Generated PNGs were optimized as project WebP assets. Images illustrate categories and are not photographs of verified stock.
