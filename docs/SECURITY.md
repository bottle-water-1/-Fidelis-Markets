# Security notes

## Demo boundary

Fidelis Markets is a sandbox. All funds, prices, fills, KYC decisions and payment
intents are simulated. There is no custody, no real execution and no real KYC. Before
any real-money use, obtain legal and regulatory review, replace every mock provider and
perform a full security assessment.

## Authentication

- Client and staff sessions are separate audiences with separate cookies (`fm_user`,
  `fm_admin`) and separate logout endpoints.
- Session cookies have no `expires` or persistent `maxAge`; closing the browser ends the
  session. Idle timeout, absolute lifetime and token rotation are enforced server-side.
- Password hashes use bcrypt. Password reset revokes all client sessions.
- Staff TOTP is available per account; `require_staff_totp` can make it mandatory.
  Disabling TOTP requires the staff password.
- Step-up re-authentication is available for sensitive staff actions. When enabled,
  APIs return HTTP 428 until a recent password or TOTP confirmation is recorded.

## Authorisation

- The role → permission matrix is defined in `src/lib/rbac.ts`.
- Admin pages call `requireStaffPermission`; admin APIs call `guardApi`. Hiding a button
  is never the only control.
- Optional maker/checker dual control requires a different staff member to complete
  financial approvals. The maker cannot approve their own request.
- Impersonation requires a reason, is bounded to an audited event and shows a persistent
  banner. It is not a silent login.

## Money and data integrity

- Integer cents only; balanced double-entry postings; idempotency keys on all mutations.
- Corrections are compensating entries. Ledger rows are immutable.
- Admin ledger search, reversal and CSV export are permission-gated and audited.
- Payment proof and KYC uploads are validated by MIME allowlist and size limit; storage
  keys are server-generated and signed URLs are short-lived.
- Wallet connect never accepts seed phrases, mnemonics or private keys. Requests
  containing those fields are rejected.

## Transport and headers

Terminate TLS at the platform boundary. The middleware sets `nosniff`,
`referrer-policy: no-referrer`, `x-frame-options: SAMEORIGIN`, a restrictive permissions
policy and HSTS in production. Add a Content Security Policy that matches your asset
hosting before production use.

## Secrets

`DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and any future provider credentials stay on
the server. Structured logs redact fields named password, token, secret, code, cookie and
authorization. Never place a raw token, seed phrase or recovery phrase in a URL that is
logged; verification and reset flows use opaque tokens only in the demo in-app sink.

## Auditability

Privileged reads and all writes append to `audit_events` with actor, role, IP, action,
target and before/after values where meaningful. Step-up, impersonation and approval
events have dedicated tables in addition to audit records.
