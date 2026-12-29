# QA.AI V9 — security and operational release evidence

## Shipped scope

- Administrator-only, read-only security posture in Reports; validates exact
  HTTPS configuration, approved/write origin subset, CI token/scope shape,
  and credential-reference shape. The response contains statuses and generic
  descriptions, never config values, identities, tokens or destinations.
- Always returns releaseAllowed=false. Unknown manual controls are not a PASS.
  This does not validate network ownership, actual TLS, secret strength, or
  enterprise compliance.
- Strengthened backup/migration verification: read-only integrity and foreign
  key checks, active runs/schedules guard; row-ordered per-column SHA-256
  digests of existing durable records (including BLOBs), preservation of every
  existing column through additive migrations, and checks of every referenced
  screenshot and trace. Auth sessions, auth counters, worker heartbeat and
  AI cache are intentionally excluded. Root-only proofs, no data values
  printed. Refuses missing evidence or changes in preserved history.
- Public smoke utility checks HTTPS health, unauthenticated session protection,
  login rendering and horizontal overflow on desktop and mobile. Run only
  in an isolated approved environment with Playwright and no credentials.
- CI tests verify redaction, failed policy checks, unauthorized access,
  responsive Reports UI, additive migration preservation, and detection
  of changes with unchanged row/artifact counts.

## Release procedure

1. Require green CI for exact source, verify image revision, confirm no
   active runs or enabled schedules. Retain existing image and database.
2. Snapshot, copy to isolated staging, migrate schema 6 -> 7 with network
   disabled, verify durable history and artifacts. Do not migrate live DB
   before passing this test.
3. Create fresh verified pre-release backup; replace web and worker using
   the same tested image. Verify schema, records, artifacts, containers,
   health, and public and authenticated responsive workflows.
4. If cutover fails, retain evidence and restore the verified backup with
   matching old image. Never start old code against upgraded schema.
5. Obtain encrypted off-host backup with independent recovery access, retention
   and restore rehearsal. A same-host backup is not disaster recovery.

## Next acceptance gates

An approved external staging environment, protected CI environment and scoped
token; tenant RBAC/SSO and independent isolation tests; managed secrets and
encryption/rotation; SBOM, SCA/SAST and container scan plus exceptions;
authorized AI red-team suite; encrypted off-host backup and recovery drill;
actual load instrumentation and provider evaluation. No external AI calls,
stress tests, infrastructure creation or disclosure of production records are
part of this increment. Operator approval remains required.
