# Vertex Global — website and admin audit

11 December 2026 · v4.0.2 · final domain https://vertexglobals.in · hosting undecided.

## Honest verdict
The local website and admin backend are implemented. Production deployment, live security validation and search-account setup are NOT complete. A working local test is not evidence of indexing, field performance, legal compliance or complete security.

Implemented = code exists and the stated local check passed. Partial = broader/live/operational validation missing. Pending = not performed. Not applicable = feature absent, not a future security pass. Unverified = not measured. Counts are scope statuses, not a security score.

## Delivered
- Static hero and original product cards, nine category routes and editable listed products, full generated HTML and responsive UI.
- Password + authenticator login, owner/editor authorization, cookie sessions and trusted-terminal account recovery.
- Product/spec/FAQ/alt text drafts, image upload processing, SEO titles/descriptions, owner publication and content rollback.
- Explicit buyer enquiry submission, encrypted persistent owner inbox, status workflow and receipt route. Local message review/WhatsApp remains separate; no automatic external messages or email notifications.
- SQLite persistence, strict server schemas, safe content rendering, CSRF/origin checks, rate limits, security headers and audit events.
- Encrypted local backups, restore tool, deployment examples and setup/operations instructions.
- Final domain in canonical, OG, sitemap and llms output. Default remains private/noindex; public launch is a deliberate operational step.

## Actual verification
- npm run check: 10 public/client/local HTTP tests + 25 admin/backend + 10 catalogue-upgrade tests pass, including authorization, password/MFA replay, CSRF, upload handling, saved injection escaping, publish/rollback, encrypted enquiries and backup restore.
- Public/private build checks and structural checks pass: 17 generated HTML pages, 15 sitemap URLs, unique metadata, one H1, parseable JSON-LD and no broken local references.
- Interactive CLI setup tested in a disposable terminal/data directory: hidden password, authenticator confirmation and account creation.
- Dated npm audit JSON and offline source/build inventory supplied. These scans have limited scope and do not prove absence of vulnerabilities/secrets.
- Current public browser check: catalogue/search, product detail, named-product enquiry prefill, valid local message review and static desktop hero/navigation. Prior baseline mobile/keyboard checks are recorded separately. Authenticated admin browser usability, full accessibility, physical-device checks and final-host validation are not claimed.
- No real customer enquiry was sent, no external message sent and no domain/hosting/search account changed. Automated tests use disposable local fixtures; no fixture credentials or databases are shipped.

## Remaining before public launch
1. Choose Node 24 hosting with persistent writable storage, one instance, secure terminal access, TLS proxy and process supervision. Domain registration alone does not supply hosting.
2. Create actual named owner accounts and protect DATA_KEY; configure production host permissions, firewall/proxy, DNS/TLS and restart persistence. Retest auth/cookies/headers/redirects/upload/publish on the host.
3. Configure off-server backup copies, retention, disk alerts and restore monitoring. Local scheduled backup exists but depends on a running process; no automatic pruning is provided.
4. Approve product/business/contact facts, image rights and privacy/retention. No fabricated certification, review, destination or shipment history. Collect real enquiries only after retention/access responsibilities are accepted.
5. Run authenticated admin usability, real-device/keyboard/screen-reader checks and buyer task testing. All ten heuristics have code-level review, not independent compliance certification.
6. Build AND publish with PUBLIC_SITE=true after final tests, restart runtime, then verify all public robots/meta/headers and actual domain URLs. Previously published private versions must be republished in public mode.
7. Verify Google Search Console/Bing, submit the sitemap and inspect indexing. Decide analytics/consent; measure real CWV and accepted-enquiry conversion.
8. Improve content using authentic evidence, buyer research and legitimate links. No SEO/GEO/AEO/AIO ranking or AI-citation guarantee exists.

## Corrections to checklist assumptions
- SSG supplies full HTML; per-request SSR is unnecessary for this catalogue.
- Under 60 characters is an editorial title target, not a strict Google limit.
- llms.txt is an optional summary, not a Google ranking requirement or AI-citation switch.
- Sitemap/schema/robots validation is not evidence of indexing or rich results.
- SQLite permissions/API role checks are not database RLS; all owners share a single-company inbox.
- Browser storage is not authentication or secure record isolation. No auth token is stored there.
- Not every classical animation principle applies to a B2B website. No decorative hero motion has been added after the rejected experiments.
- robots/noindex do not protect a private preview. Use real host-level access control for remote review.
- See SECURITY-FINDINGS.md and ADMIN-AND-LAUNCH.md for threat boundaries, operational steps and single-instance limits.

## References
- https://nodejs.org/download/release/v24.22.2/docs/api/sqlite.html
- https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- https://www.rfc-editor.org/rfc/rfc6238
- https://sharp.pixelplumbing.com/api-output/
- https://developers.google.com/search/docs/fundamentals/ai-optimization-guide
- https://developers.google.com/search/docs/monitor-debug/search-console-start
- https://web.dev/articles/defining-core-web-vitals-thresholds
- https://www.nngroup.com/articles/ten-usability-heuristics/

## Status counts

Implemented: 47, Partial: 52, Pending: 8, Unverified: 1, Not applicable: 18.

## SEO and AI discovery

| Check | Status | Evidence | Remaining work |
|---|---|---|---|
| Unique page titles | Implemented | 17 distinct titles, all under 60 characters; docs/audit-evidence.json. | Google may rewrite or truncate titles; 60 is a writing target, not a rule. |
| Unique meta descriptions | Implemented | 17 distinct non-empty descriptions in initial HTML. | Search engines choose the displayed snippet. |
| XML sitemap | Implemented | Generated sitemap has 15 content routes with https://vertexglobals.in origin; receipt/admin/404 excluded. | Submit after the final public deployment. |
| robots.txt | Partial | Private build disallows crawling; public build emits Allow and a sitemap URL. Both build modes tested. | Keep private now; enable public release only at launch. |
| One H1 and H2 hierarchy | Implemented | Each of 17 pages has exactly one H1; meaningful H2 sections exist. | Maintain hierarchy when admin-editable content is added. |
| Image alternative text | Implemented | All images have alt attributes; decorative imagery uses empty alt. | Human review still needed for future images. |
| Clean URLs and native links | Implemented | Real /products/category/ HTML pages; native href links. | Final host must preserve directory redirects and genuine 404s. |
| Server-rendered content | Implemented | SSG emits full HTML; admin publication rebuilds and atomically activates a content version. | No per-request SSR needed for current catalogue; static content still requires public deployment. |
| Open Graph and Twitter cards | Partial | Title, description, URL and 1200x630 shared image metadata in initial HTML. | Test previews on final public URLs; private authentication prevents external preview bots. |
| Canonical tags | Implemented | Absolute canonicals use https://vertexglobals.in; product filters canonicalize to catalogue. | Verify the same URLs and redirects on the live host. |
| Responsive mobile layout | Partial | Responsive CSS; mobile viewport checks recorded below. | Physical devices, zoom and full accessibility review remain. |
| Google Search Console | Pending | No property verification or submission performed in this task. | After final hosting: verify ownership, submit sitemap, inspect URLs and monitor reports. |
| Core Web Vitals | Unverified | Image dimensions, eager hero, lazy secondary images and local compressed font are implemented. | Measure deployed site: LCP <=2.5s, INP <=200ms, CLS <=0.1 at p75. No field pass claimed. |
| Orphan content routes | Implemented | Local link-graph traversal from / reaches every content route; 404 intentionally excluded. | Repeat after future page changes. |
| Schema markup | Implemented | Organization, WebSite, appropriate WebPage types, BreadcrumbList and ItemList JSON-LD parses. CSP hashes cover each block. | Validate semantics with Google/Schema tools after launch; no rich-result guarantee. |
| Original and useful content | Partial | Category-specific buyer briefs, specification checklists and honest FAQ copy. | Business must approve availability, evidence, examples and real photography; not an expert-certified trade manual. |
| Quality backlinks | Pending | No outreach, purchased links or fabricated mentions performed. | Earn relevant links from legitimate partners and directories. |
| Broken local links and custom 404 | Implemented | No broken local references. npm start returns actual HTTP 404 with helpful page. | Repeat on final host and monitor Search Console. |
| Crawlable JavaScript/content | Implemented | Core content is full HTML; GSAP and scripts served locally with ordered defer. | Indexing remains intentionally disabled during private review. |
| Keyword cannibalization | Partial | One distinct detail page per category, broad catalogue and separate trade guide. | Validate query overlap using post-launch Search Console data. |
| Author bios / business accountability | Partial | Business identity, proprietor contact and guide publisher/date are visible. | No fictional expert credentials; approve an accurate author/reviewer bio if publishing expert articles. |
| Titles under 60 characters | Implemented | All current titles fit this editorial target. | Google has no strict 60-character title limit. |
| Thin content consolidation | Partial | No duplicate city doorway pages; category pages answer distinct specification questions. | Do not pad copy or merge useful categories solely to reach a word count; review actual buyer needs. |
| Compressed images | Implemented | Category WebPs below 300KB; fruit/hero/social imagery regenerated and optimized in v4.0.2. See current audit-evidence.json. | Recheck future uploads and responsive image opportunities. |
| Search intent | Partial | Copy targets B2B bulk sourcing and trade requirements; no invented retail checkout. | Business approval and actual query/customer research still needed. |
| Low-competition keywords | Pending | No volume, competition or keyword-tool evidence collected. | Research target countries and product-specific commercial queries; do not label keywords low-competition without data. |
| Preview URLs not indexed | Partial | HTML noindex, robots disallow and X-Robots-Tag configured for private output. | Require access control on any preview host; robots.txt is not authentication. |
| www / non-www and HTTP / HTTPS consolidation | Partial | Final domain configured; production host/HTTPS checks and example Nginx canonical redirects supplied. | Provision actual DNS/TLS and verify redirect chains on both names. |
| AI crawler access | Partial | Private build blocks all crawlers; public robots permits general crawling. | Decide crawler policy at launch; bot access does not guarantee AI citation. |
| llms.txt | Implemented | Generated summary includes all nine categories, real page URLs and accuracy notes; public/private origin tests pass. | Optional convenience file. Google does not use it for ranking or AI-search eligibility. |
| AEO / GEO / AIO foundations | Partial | Readable HTML, plain answers, clear entity details and consistent product information. | Public discovery, trustworthy content and external evidence still required; no special certification or ranking guarantee. |
| SXO / enquiry journey | Partial | Local review remains separate from explicit server submission; encrypted owner inbox and receipt endpoint covered by API tests. | Run actual buyer usability, production delivery and conversion checks; no email notifications configured. |
| Bing Webmaster Tools | Pending | Not verified or submitted. | Verify the final property and submit the final sitemap; do not fabricate verification tokens. |
| Search Console fixes | Pending | No account reports inspected. | Cannot mark coverage, indexing or performance fixes complete without real reports. |
| Empty HTML, starter titles and lorem ipsum | Implemented | Full HTML; no Vite starter title or lorem ipsum in output. | Keep checks running after edits. |

## 30 security checks

| Check | Status | Evidence | Remaining work |
|---|---|---|---|
| 01. Broken access control | Implemented | Server checks owner/editor permissions on every admin API; anonymous/direct requests tested. | Retest on deployed host and after future permission changes. |
| 02. IDOR / BOLA | Implemented | Owner-only enquiry list and individual IDs; editor and anonymous direct ID requests rejected in tests. | Single company: all owners share the inbox; there are no customer accounts. |
| 03. Exposed API keys | Partial | No real credentials/accounts/data shipped; .env excluded. Source/build pattern scan and packaging inventory supplied. | Scan eventual Git history, hosting configuration and third-party services; rotate any leaks. |
| 04. Price manipulation | Not applicable | No pricing engine or checkout. | If pricing is added, compute it from trusted server data. |
| 05. Negative quantity exploit | Implemented | Server and client reject non-positive/invalid quantities; server validates allowed product units and decimal bounds. | Maintain shared business rules if quantity/unit options change. |
| 06. Fake payment | Not applicable | No payment processing, orders or paid state. | If added, verify provider webhooks and payment amounts server-side. |
| 07. Coupon and reward abuse | Not applicable | No coupons or rewards. | If introduced, enforce atomic redemption and usage limits. |
| 08. Privilege escalation | Implemented | Roles assigned through trusted CLI only; request-field allowlists and editor denial tests cover owner actions. | Protect server/CLI access and review staff roles operationally. |
| 09. Authentication / OTP bypass | Implemented | Scrypt password plus mandatory RFC6238 authenticator; generic failure, replay guard and rate limits tested. | Secure CLI account recovery and host time synchronization; no external identity service configured. |
| 10. Prompt injection | Not applicable | No AI chatbot, retrieval system or agent tools inside this website. | If added, isolate untrusted content and restrict tool permissions. |
| 11. Cross-site scripting | Implemented | Admin/public content rendered with escaping or textContent; stored malicious spec is escaped during publication; CSP supplied. | Final-host CSP enforcement, broader penetration testing and future sinks require review. |
| 12. Malicious file upload | Implemented | Authenticated uploads capped at 5MB/16MP, decoded, metadata stripped and WebP re-encoded; spoof/oversize tests pass. | Monitor disk capacity and production native sharp support; only still raster photos supported. |
| 13. Environment variable exposure | Partial | Private .env created by setup and excluded from package; backend never serves project root. | Protect production env/secret access and Windows ACLs; inspect hosting settings. |
| 14. SQL / NoSQL injection | Implemented | SQLite SQL statements are parameterized; input schemas reject extra fields; no client-controlled SQL fragments. | Continue review for new queries; this is not a full penetration test. |
| 15. JWT vulnerabilities | Not applicable | No application JWT tokens. | If used later, validate algorithm, issuer, audience, signature, expiry and rotation. |
| 16. Rate limits and DoS | Partial | Persistent SQLite limits for login/account, enquiry, admin, uploads and publish; one hash/image task at once; bounded HTTP timeouts. | Configure edge limits, capacity and monitoring; distributed DDoS protection is not provided. |
| 17. Row-level security | Not applicable | SQLite has no database RLS layer. Single-business owner/editor permissions are enforced by the server API. | A future multi-tenant design requires ownership policies and cross-tenant tests. |
| 18. Predictable security tokens | Implemented | Crypto-random session/CSRF/receipt tokens, hashed session tokens, signed expiring public form tokens; no sequential lead IDs. | Protect DATA_KEY and TLS; tokens do not replace authorization. |
| 19. CSRF | Implemented | Exact origin, same-site cookies and CSRF checks on admin writes; signed double-submit token for public enquiries. Negative tests pass. | Recheck any reverse proxy, cross-origin UI or future auth changes. |
| 20. CORS misconfiguration | Implemented | Same-origin application only; no permissive Access-Control-Allow-Origin response; cross-origin writes rejected. | Do not add wildcard credentials support; CORS is not authentication. |
| 21. SSRF | Not applicable | No server fetches user-provided URLs. | If imports/webhooks added, restrict destinations and redirects. |
| 22. Session management | Implemented | HttpOnly/SameSite cookie, production Secure, 30-minute idle/8-hour absolute expiry, server logout and reset invalidation. | Verify production TLS/cookies; sessions are single-instance and no browser token storage is used. |
| 23. OAuth / SSO | Not applicable | No OAuth/SSO integration; local password + authenticator is used. | If added, validate provider flow, callbacks and account-linking boundaries. |
| 24. Prototype pollution | Implemented | Strict request-field allowlists and explicit product/SEO selection; no recursive merge of arbitrary input. Extra fields tested. | Recheck future merge utilities or new input formats. |
| 25. Regular expression DoS | Partial | Bounded bodies/fields, simple bounded validation expressions and server timeouts; no arbitrary regular expressions accepted. | Load-test realistic traffic and actual hosting limits. |
| 26. WebSocket hijacking | Not applicable | No WebSocket service. | If introduced, enforce origin, session and channel authorization. |
| 27. Server-side template injection | Implemented | Editable strings remain data and are escaped; no eval or user-supplied templates. Publication injection regression passes. | Review every future template sink; no untrusted template execution allowed. |
| 28. Dependency vulnerabilities | Implemented | npm audit: zero known vulnerabilities in current locked dependency set on 4 Dec 2026. | Repeat before release; zero known issues is not proof of complete security. |
| 29. Mass assignment | Implemented | Explicit top-level/nested schemas and protected role/status/revision behavior; injected privileged fields rejected in API tests. | Maintain allowlists for new writable models. |
| 30. Security misconfiguration | Partial | Headers, proxy/host/origin checks, no public database/source, private config and bounded timeouts implemented. | Final-host configuration, permissions, TLS and independent security review still needed. |

## Security image extras

| Check | Status | Evidence | Remaining work |
|---|---|---|---|
| Keep secrets out of GitHub | Partial | .gitignore excludes .env/data/backups; final archive has no account or production key. | Enable repository secret scanning and review history when connecting Git. |
| Secure login / protected admin routes | Implemented | Password + authenticator, cookie sessions and server authorization implemented. The public login shell itself is not secret. | Deploy behind HTTPS and perform authenticated browser usability/security review. |
| Users see only their own data | Partial | Editors cannot read company enquiries; all owners can. No customer accounts or multi-tenant ownership model exists. | Approve which staff are owners; use tenant/record ownership if customers are introduced. |
| Login rate limiting | Implemented | Persisted IP/account attempt buckets, Retry-After and concurrent hash guard; 429 tested independently of UI. | Add monitoring/edge protection and test legitimate recovery after lockout. |
| Password hashing | Implemented | Salted Node scrypt N=131072/r=8/p=1, 14–128 character setup passwords; verify/wrong-password tests pass. | Keep supported Node runtime and protect trusted setup access. |
| Daily backups | Partial | Encrypted local backup on startup/hourly check once 24h old; manual owner backup; restore/integrity/files tests pass. | Configure offsite copies, retention, alerts and host restore drill. Scheduler needs a running process. |
| Hide internal errors / disable debug | Partial | Generic public 500s, no backend source exposed by static server; private audit events avoid lead/password content. | Verify production logging, retention and debug settings on actual host. |
| Remove unused code | Partial | Rejected ripple/unfurl scripts and replay control removed; compressed local font replaces larger TTF. | Further dead CSS cleanup should follow visual regression checks; not claimed complete. |
| HTTPS | Partial | Production requires TLS or exact trusted HTTPS proxy; Secure cookies/HSTS and proxy example supplied. | Provision and verify real certificates, firewall and forwarding on vertexglobals.in. |
| Lock down database | Partial | Private persistent data path, Unix directory0700/database0600, parameterized SQLite and encrypted lead/TOTP fields. | Provision actual host/Windows ACLs, volume encryption and disk access; no database RLS claimed. |
| Run security audit | Partial | 45 automated tests plus release/HTML checks and source/dependency scan. Auth, roles, upload, publish and restore tested. | Full penetration test, live host/config review and authenticated browser usability remain. |

## 15 launch-PDF items

| Check | Status | Evidence | Remaining work |
|---|---|---|---|
| 1. Custom 404 | Implemented | 404 document exists and local Node server returns 404. | Confirm final host does not return a soft 200. |
| 2. Unique title per page | Implemented | Initial HTML titles checked. | See page inventory. |
| 3. Meta descriptions | Implemented | Unique descriptions checked. | Business review before launch. |
| 4. Share preview image | Partial | 1200x630 OG image and Twitter metadata exist. | Test real public social previews. |
| 5. Alt text | Implemented | Alt attributes exist on all images. | Do not stuff keywords. |
| 6. Internal links | Implemented | Link graph reaches all content pages. | Recheck after admin edits. |
| 7. Sitemap submitted | Partial | Sitemap generated and validated, not submitted. | Search Console/Bing submission after domain verification. |
| 8. robots checked | Partial | Private disallow deliberately retained; public release tested. | Switch only for final launch. |
| 9. HTTPS everywhere | Pending | Final domain/TLS not configured in this task. | Verify certificate, mixed content and redirects. |
| 10. Form spam protection | Partial | Honeypot, signed form token/min-age, strict server validation and IP rate limits; abuse cases tested. | Monitor actual abuse; add suitable edge protection if necessary. No CAPTCHA/service configured. |
| 11. Thank-you page | Implemented | /thank-you/ confirms only a recent accepted server receipt; endpoint returns reference only and requires cookie. | Noindex and sitemap exclusion retained; direct visit does not imply submission. |
| 12. GA4 / consent / conversion tracking | Pending | No analytics scripts or measurement ID configured. | Decide analytics scope and consent requirements; track successful backend acceptance, not mere button clicks. |
| 13. Privacy policy | Partial | Text now describes optional encrypted website inbox vs local review/WhatsApp; access and retention limits disclosed. | Owner/legal review, retention schedule and any required rights process before collecting real data. |
| 14. FAQ section | Implemented | Visible product and trade FAQs in HTML. | Business must confirm answers; no FAQ rich-result promise. |
| 15. Real reviews | Pending | No verified testimonials supplied or invented. | Collect genuine customer permission and exact wording; omit until available. |

## 10 Nielsen heuristics

| Check | Status | Evidence | Remaining work |
|---|---|---|---|
| Visibility of system status | Partial | Saving, publishing and submit controls show pending/success/error; saved draft and published release are distinguished. | Code-level review only; actual buyer, authenticated admin, keyboard/screen-reader usability acceptance remains. |
| Match with the real world | Partial | Product names, category-specific units, packing and destination terminology. | Code-level review only; actual buyer, authenticated admin, keyboard/screen-reader usability acceptance remains. |
| User control and freedom | Partial | Edit/clear enquiry, logout, unsaved-change warning, draft-before-publish and owner content rollback. | Code-level review only; actual buyer, authenticated admin, keyboard/screen-reader usability acceptance remains. |
| Consistency and standards | Partial | Shared navigation, buttons, labels and real routes; native controls. | Code-level review only; actual buyer, authenticated admin, keyboard/screen-reader usability acceptance remains. |
| Error prevention | Partial | Client/server validation, upload limits, revision conflicts and publish/rollback confirmation. | Code-level review only; actual buyer, authenticated admin, keyboard/screen-reader usability acceptance remains. |
| Recognition rather than recall | Partial | Selected categories, quantity fields and requirement summary remain visible. | Code-level review only; actual buyer, authenticated admin, keyboard/screen-reader usability acceptance remains. |
| Flexibility and efficiency | Partial | Keyboard-operable tabs, saved drafts, search/filter and direct contact alternatives. | Code-level review only; actual buyer, authenticated admin, keyboard/screen-reader usability acceptance remains. |
| Aesthetic and minimalist design | Partial | No splash loader, no replay button, no fabric loop or scroll-led experiment. | Code-level review only; actual buyer, authenticated admin, keyboard/screen-reader usability acceptance remains. |
| Recognize, diagnose and recover from errors | Partial | Error summary links to actual field IDs; inline messages and editable input. | Code-level review only; actual buyer, authenticated admin, keyboard/screen-reader usability acceptance remains. |
| Help and documentation | Partial | Trade FAQs, form guidance, admin Operations and README/launch/recovery instructions. | Code-level review only; actual buyer, authenticated admin, keyboard/screen-reader usability acceptance remains. |

## 20 UX and motion principles

| Check | Status | Evidence | Remaining work |
|---|---|---|---|
| Squash and stretch | Not applicable | No character/cloth physics in scope. | Not a universal website requirement; add only when it improves a real task. |
| Anticipation / wind-up | Not applicable | No elaborate entrance sequence. | Not a universal website requirement; add only when it improves a real task. |
| Pose to pose | Not applicable | No keyframe character artwork. | Not a universal website requirement; add only when it improves a real task. |
| Follow through | Not applicable | No independently layered fabric or products. | Not a universal website requirement; add only when it improves a real task. |
| Moving in arcs | Not applicable | No moving physical objects. | Not a universal website requirement; add only when it improves a real task. |
| Secondary action | Not applicable | No decorative secondary loop. | Not a universal website requirement; add only when it improves a real task. |
| Exaggerated feedback | Not applicable | Clear text and checkmark used instead of large motion. | Not a universal website requirement; add only when it improves a real task. |
| Solid drawing in 3D | Not applicable | No 3D scene. | Not a universal website requirement; add only when it improves a real task. |
| Frequency of use | Not applicable | This B2B site is not a repetitive high-frequency application; no frequency study available. | Not a universal website requirement; add only when it improves a real task. |
| Staging the focus | Partial | Hero copy and primary enquiry/product CTAs establish hierarchy. | Code-level design assessment; usability and performance evidence remain limited. |
| Slow in / slow out | Partial | Existing short section reveals use easing; reduced motion disables movement. | Code-level design assessment; usability and performance evidence remain limited. |
| Snappy timing | Partial | No artificial waiting or splash loader; local enquiry feedback is immediate. | Code-level design assessment; usability and performance evidence remain limited. |
| Overall appeal | Partial | Visual direction remains subject to business approval; prior motion experiments rejected. | Code-level design assessment; usability and performance evidence remain limited. |
| Fitts law | Partial | Larger task controls and labels; major buttons minimum 44px. | Code-level design assessment; usability and performance evidence remain limited. |
| Bigger hit areas | Partial | Task buttons and inputs minimum 44px; labels expand checkbox target. | Code-level design assessment; usability and performance evidence remain limited. |
| Hick law | Partial | Nine grouped category choices, clear main CTAs and progressive enquiry fields. | Code-level design assessment; usability and performance evidence remain limited. |
| Miller law | Partial | Information grouped by product and specification; no literal seven-item rule imposed. | Code-level design assessment; usability and performance evidence remain limited. |
| Doherty threshold | Partial | Local selections respond immediately; real backend save/publish states are shown. No measured latency guarantee. | Code-level design assessment; usability and performance evidence remain limited. |
| Postel law | Partial | Helpful formatting tolerance, strict bounded security validation; do not accept unsafe input broadly. | Code-level design assessment; usability and performance evidence remain limited. |
| Jakob law | Partial | Conventional navigation, forms, tabs and links. | Code-level design assessment; usability and performance evidence remain limited. |

## Earlier SEO screenshot

| Check | Status | Evidence | Remaining work |
|---|---|---|---|
| Navigation uses links | Implemented | Native href links for routes, buttons for local actions. |  |
| No fake progress | Implemented | Thin navigation indicator only appears after an actual same-tab navigation starts. |  |
| No 5MB hero | Implemented | New pomegranate hero is compressed WebP with a 640px responsive variant; reserved image dimensions retained. |  |
| Multiple useful pages | Implemented | 15 indexable content routes, separate non-indexable receipt and custom 404; admin served separately. |  |
| No hashtag routing | Implemented | Fragments used only for in-page targets such as skip links and error recovery. |  |

