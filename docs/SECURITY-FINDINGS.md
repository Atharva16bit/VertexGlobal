# Security scope and remaining risks

4 December 2026. This release contains a single-business Node/SQLite backend. Tests are engineering regression checks, not a penetration-test certificate.

## Implemented and locally exercised

- Owner/editor authorization on the server, including direct API/record requests; editors cannot access leads, audit, publish, rollback or backups.
- Salted scrypt passwords (N=131072, r=8, p=1), mandatory RFC6238 authenticator codes and replay rejection; generic sign-in failure, IP/account limits and one concurrent password-hash operation.
- Cryptographically random cookie sessions, hashed session tokens in SQLite, HttpOnly/SameSite=Strict, production Secure, expiry and logout invalidation. Auth tokens are not stored in browser localStorage.
- Exact-origin checks, CSRF tokens and request-body/field limits; parameterized SQL, explicit field allowlists and safe HTML/text sinks. Stored malicious-looking content is escaped in published HTML.
- Positive quantities/units, encrypted durable leads, receipt cookie with no personal details, honeypot, signed public form token and submission limits. This is baseline abuse mitigation, not proof of spam prevention.
- Image decoder/type/dimension/pixel/size checks; raster re-encoding with metadata stripped; random storage names outside the public root until publication.
- CSP and JSON-LD hashes, anti-framing, nosniff, referrer/permissions policy, real 404s, traversal/dotfile protection, production HTTPS/proxy/host checks and bounded server timeouts.
- Private data directory and database permissions on Unix, encrypted enquiry/TOTP fields and authenticated encrypted local backups. Tested restore to empty storage, database integrity and file survival.
- Optimistic draft revisions, atomic publication, content rollback, audit events without lead bodies/passwords, generic public 500s and dependency scan evidence.

## Boundaries and pending work

- Password hashing/MFA do not protect a compromised server or owner session. DATA_KEY is available to the process: this is application-level encryption, not protection from server administrators. SQLite metadata, roles, timestamps and audit events are not all encrypted. Use host disk encryption where appropriate.
- Single tenant: all owners can see all company enquiries. Editors see product drafts/media, not leads. There are no customer logins or customer-owned records, and no database RLS layer.
- No distributed rate limits, WAF/DDoS service or high-volume queue. Host/edge limits and availability remain operational responsibilities. Login-account limits can temporarily affect legitimate sign-ins after targeted abuse.
- No email verification, remote password recovery, email notifications or external identity provider. Trusted CLI recovery and server time synchronization are required.
- No live TLS/DNS/headers/cookie verification yet; no full penetration test, Git-history secret scan, cloud-permission review or authenticated admin browser usability pass claimed. Browser checked homepage and admin login shell; API tests exercise account permissions and workflows.
- Offsite backups, retention/pruning, alerting, log rotation, restore monitoring, disk capacity and update cadence must be configured. No automatic lead deletion exists; approve a retention process before collecting real data.
- Node built-in SQLite is the persistence layer; pin a supported Node 24 runtime and revalidate upgrades. Only one process should publish and use this database. Large-scale concurrency requires redesign, not extra app replicas.
- Generated image examples are illustrative. Business claims, trademarks, image rights and privacy/legal text require owner review; implementation cannot guarantee legal clearance.

See MASTER-AUDIT.md / the searchable checklist for all mapped items and remaining work. Payment, coupons, JWT/OAuth, AI-agent tools, WebSockets and URL-fetch imports are absent; their checks are inapplicable rather than security passes.
