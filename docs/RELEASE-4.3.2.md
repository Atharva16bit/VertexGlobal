# Vertex Global 4.3.2 — website and administrative access
Scope: public account UI and administration only. No CRM, ERP, hero, catalogue, domain or hosting changes.

## Customer sign-in
Public My account offers customer Google sign-in only. A signed-in user sees their Google profile photo in the existing header account icon (initials if absent or unavailable). Existing customers may need to sign out and sign in again so the verified profile is refreshed. The account menu links to account, enquiry history, saved products and sign out. Google images are restricted to HTTPS lh3.googleusercontent.com and loaded without a referrer.

## Staff roles
| Role | Permissions |
| --- | --- |
| Owner | All website and admin features, team access, integrations, audit, backups. Protected from changes via team UI. |
| Manager | Content, media, SEO, enquiries, analytics, customer accounts, publishing and rollback. |
| Content editor | Website pages, product catalogue, media, SEO, draft saves; no publishing. |
| Sales executive | Enquiries and enquiry analytics; cannot edit website. |
| Viewer | Read-only summary dashboard (aggregate counts, no individual customer records). |

All roles use separate admin accounts at /admin/. Existing password + authenticator login stays available. Public Google login does not grant staff access. Existing admin Google backend is retained; the public account page does not advertise it. Live admin Google linking is not part of this release.
Owner can create an invitation under Team & access with the intended email and role plus a fresh authenticator code. Copy and privately deliver the one-time link to the intended employee; not automatically emailed. The link authorizes the named account, expires in 24 hours, and can be revoked. Employee chooses a password and enrolls their own authenticator. Keep the link private; possession of the link is the invitation credential, not independent proof of mailbox ownership. Reissuing invalidates the previous link. Pending invitations are not restored from backups.
Owner can change role or active status with a fresh authenticator code. Changes revoke existing admin sessions; the member must sign in again. Team access changes are audited. New staff cannot become owner through invitation or role change.

## Deploy only after checks
Use a fresh isolated local database for testing. Preserve production DATA_KEY, credentials, current owner and backup. No manual SQL changes should be needed on compatible schemas; startup migrates the old two-role constraint. Full local checks and the disposable PostgreSQL CI integration should pass before deploying. Take an encrypted production backup first; do not restore into production as a test. Follow the existing release process, then verify login, avatar, owner invitations, permissions and audit using test staff identities. Confirm actual Supabase Google OAuth separately; mock tests do not prove a live provider works.
