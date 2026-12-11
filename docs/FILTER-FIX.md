# Filter visibility fix — v4.0.2

The v4 catalogue filter changed layout while GSAP ScrollTrigger retained pre-filter geometry. A matching card could remain at opacity zero, leaving an apparently empty results area despite a count of one. Earlier build/API checks did not catch this visual interaction.

- Product cards no longer participate in scroll-reveal animations; they stay visible immediately. Existing hover styling remains.
- Reveal animation targeting explicitly excludes product cards. Other section animation is unchanged.
- CSS/JS links carry the code version so the browser requests the new bundle instead of cached v4 assets.
- On application restart, older active published content is rebuilt with current templates/assets once, preserving its content and the separate unpublished draft.
- Content rollback to an older compatible code release also rebuilds that snapshot using the current templates/assets, so rollback cannot reintroduce the old filter bundle.

Browser regression: every one of nine category filters showed exactly one matching card, opacity 1, display block and nonzero height. Fruit Powders was visually checked; reset, no-match and guava-search recovery passed. Forty-five automated tests passed, including published code upgrade, idempotent restart, rollback and existing authentication/content/enquiry/backup checks. Physical mobile devices and authenticated admin browser acceptance remain outside these checks.

Apply: stop the old server; back up your project; copy the complete updated source over it while KEEPING .env and data. Run npm ci, npm run build, npm run check, npm start. Open /products/ and press Ctrl+Shift+R. Existing enrolled accounts do not need setup/reset. Hosting/GitHub/search-account work has not been performed.

## Rebuilt footer

Replaced the long, unbalanced category column with a compact four-part desktop layout: brand, Explore navigation, two-column product navigation and contact panel. Added native phone, enquiry and WhatsApp links, a separated legal row, responsive layouts and 44px navigation targets. Current desktop browser inspection found all nine product links present, no horizontal page overflow and visible keyboard focus. No physical-device audit is claimed.
