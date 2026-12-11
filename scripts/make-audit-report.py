"""Render the reviewed checklist data; no network or account actions."""
from pathlib import Path
import json,csv,html,collections
rows=json.loads(Path('docs/master-checklist.json').read_text())
counts=collections.Counter(r['status'] for r in rows)
intro='''# Vertex Global — website and admin audit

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

'''
summary=intro+'## Status counts\n\n'+', '.join(f'{k}: {v}'for k,v in counts.items())+'.\n\n'
for group in dict.fromkeys(r['group']for r in rows):
 summary+='## '+group+'\n\n| Check | Status | Evidence | Remaining work |\n|---|---|---|---|\n'
 for r in rows:
  if r['group']==group:summary+='| '+' | '.join(r[k].replace('|',' / ')for k in ('item','status','evidence','next_step'))+' |\n'
 summary+='\n'
Path('docs/MASTER-AUDIT.md').write_text(summary)
with Path('docs/master-checklist.csv').open('w',newline='')as f:
 w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
esc=html.escape
options=lambda values:''.join('<option>'+esc(v)+'</option>' for v in values)
table=''.join('<tr data-group="'+esc(r['group'])+'" data-status="'+esc(r['status'])+'"><td>'+esc(r['group'])+'</td><th scope="row">'+esc(r['item'])+'</th><td><span class="badge '+r['status'].replace(' ','-')+'">'+r['status']+'</span></td><td>'+esc(r['evidence'])+'</td><td>'+esc(r['next_step'])+'</td></tr>' for r in rows)
body='''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vertex Global — Admin and Launch Checklist</title><style>
*{box-sizing:border-box}body{margin:0;background:#faf5ec;color:#352b30;font:16px/1.6 system-ui,sans-serif}main{max-width:1440px;margin:auto;padding:40px 24px}h1{font:clamp(2rem,5vw,4rem)/1.1 Georgia,serif;color:#351421}h2{margin-top:40px}p{max-width:1000px}.note{padding:22px;background:#fff0d9;border-left:4px solid #bd3b1c}.counts{display:flex;flex-wrap:wrap;gap:12px;margin:24px 0}.counts span{padding:12px 18px;background:white;border:1px solid #d4c5ba;border-radius:8px}.filters{display:flex;flex-wrap:wrap;gap:16px;background:white;padding:20px}label{display:grid;flex:1;min-width:190px;gap:6px}input,select{font:inherit;min-height:46px;padding:10px;width:100%;border:1px solid #887d77;border-radius:4px}:focus-visible{outline:3px solid #17618a;outline-offset:3px}.table{overflow:auto;background:white;border:1px solid #d4c5ba}table{border-collapse:collapse;width:100%;min-width:1100px}td,th{padding:14px;text-align:left;vertical-align:top;border-bottom:1px solid #ddd;font-size:.9rem}thead{color:white;background:#351421}.badge{display:inline-block;padding:4px 8px;border-radius:4px;font-weight:650;white-space:nowrap}.Implemented{background:#dff0e4;color:#15532a}.Partial{background:#fff0c7;color:#684500}.Pending{background:#f9dfd9;color:#762817}.Not-applicable{background:#eee;color:#555}.Unverified{background:#e0ecf9;color:#24486b}li{margin:8px 0}a{color:#9e301b}@media print{.filters{display:none}.table{overflow:visible}table{min-width:0}td,th{font-size:9px;padding:6px}tr{break-inside:avoid}}</style></head><body><main><p>VERTEX GLOBAL · v4.0.2 · 11 DECEMBER 2026</p><h1>Expanded catalogue + admin.<br>What is done. What remains.</h1><div class="note"><strong>Domain: vertexglobals.in. Hosting undecided.</strong><br>The local full-stack implementation passes its stated tests. Live deployment, search accounts and production validation remain pending. This is not a ranking guarantee or security certificate.</div><div class="counts">'''+''.join('<span><strong>'+str(v)+'</strong> '+k+'</span>' for k,v in counts.items())+'''</div><p>Implemented = stated local code/check exists. Partial = broader/live evidence missing. Pending = not done. Not applicable = absent feature. Unverified = not measured. Counts are not a security score.</p><h2>Delivered</h2><ul><li>Owner/editor portal with password + authenticator, sessions, CSRF and server-enforced permissions.</li><li>Product/FAQ/specification/alt-text drafts, safe raster uploads and SEO metadata editing.</li><li>Owner publication, version rollback, audit events and encrypted local backups/restore.</li><li>Explicit server enquiry submission, encrypted owner inbox/status and receipt route; no automatic WhatsApp/email transmission.</li><li>Full HTML, final-domain canonical/OG/sitemap/llms, private/public guards and static hero.</li><li>45 automated tests, build/release/structural checks and interactive CLI setup pass. See verification evidence in the ZIP.</li></ul><h2>Still required</h2><ol><li>Node 24 hosting with persistent disk, production account setup, DNS/TLS, proxy/firewall and host validation.</li><li>Offsite backups, retention, disk monitoring and a host restore drill.</li><li>Business/privacy/image-rights approval, authenticated admin usability and full accessibility/device checks.</li><li>Explicit public build AND admin publish; verify all final URLs and crawlability.</li><li>Google Search Console/Bing verification and sitemap submission; analytics/consent decision, real CWV measurement and legitimate content/link work.</li></ol><p>Browser checked catalogue search, named-product enquiry prefill, local message review and desktop homepage. Backend workflows are API-tested; a full authenticated admin browser acceptance pass is still required. No customer data, accounts or secrets are included.</p><h2>Full mapped checklist</h2><div class="filters"><label>Search<input id="search" type="search" placeholder="Try admin, llms, MFA or sitemap"></label><label>Area<select id="group"><option value="">All areas</option>'''+options(dict.fromkeys(r['group']for r in rows))+'''</select></label><label>Status<select id="status"><option value="">All statuses</option>'''+options(counts)+'''</select></label></div><p id="results" role="status"></p><div class="table"><table id="checklist"><thead><tr><th>Area</th><th>Check</th><th>Status</th><th>Evidence</th><th>Remaining work</th></tr></thead><tbody>'''+table+'''</tbody></table></div><h2>Read the evidence honestly</h2><p>SSG provides full HTML. llms.txt is optional and does not guarantee AI citations. Titles under 60 characters are a writing target. Sitemap/schema checks do not prove indexing. All ten heuristics were reviewed at code level, not certified through user studies. Classical animation principles are not mandatory website requirements.</p><p>See README.md, MASTER-AUDIT.md, SECURITY-FINDINGS.md and ADMIN-AND-LAUNCH.md in the ZIP. The source checklist is also supplied as CSV/JSON.</p></main><script>
const controls=['search','group','status'].map(id=>document.getElementById(id)),rows=[...document.querySelectorAll('#checklist tbody tr')];function filter(){const [search,group,status]=controls;let n=0;for(const row of rows){const show=(!group.value||row.dataset.group===group.value)&&(!status.value||row.dataset.status===status.value)&&row.textContent.toLowerCase().includes(search.value.trim().toLowerCase());row.hidden=!show;if(show)n++;}document.getElementById('results').textContent=n+' of '+rows.length+' items shown.';}controls.forEach(el=>el.addEventListener('input',filter));filter();</script></body></html>'''
Path('docs/VertexGlobal-Audit-Checklist.html').write_text(body)
print(len(rows),'mapped items:',dict(counts))
