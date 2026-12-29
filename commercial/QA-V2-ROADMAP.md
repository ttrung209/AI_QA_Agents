# QA.AI V2 — Intelligent Quality Engineering Platform

## North star
Requirements → API/browser design → human approval → deterministic execution → evidence & triage → release gate. Keep Next.js, existing SQLite and worker; do not add distributed infrastructure before there is a scale requirement. Existing users and run history stay intact.

## Delivered in this increment
- Five primary navigation sections, Results sub-navigation, historical quality overview, visual API assertion and browser step editors, advanced JSON retained. Clear demo designation.
- Requirement revision hashes and traceability by paragraph; exact evidence links only, with stale links identified. This is **link coverage**, not proof of semantic correctness. Existing drafts without version links are not counted as coverage.
- Evidence-based grouping of failures: same case/definition/assertion in an environment; predefined demo inventory failure correlates across API, desktop and mobile. Draft defects are idempotent and unapproved. Optional AI RCA is a hypothesis with numbered evidence and next checks, not autonomous remediation.
- Flakiness candidates require mixed outcomes over at least five comparable observations (same build reference when known). No automatic quarantine or retries hiding failures.
- Per-check execution progress; partial/in-flight results do not inflate historical pass rate. Build-specific strict quality gate: required suites, exact current approved definitions and environment snapshot, both web profiles, no failures/skips, no approved open high/critical defects. Missing/stale evidence is UNKNOWN, incomplete execution BLOCKED, failure FAIL. Synthetic results cannot authorize release.
- AI validation telemetry records model/provider, prompt version, source hash, duration, draft and link counts, gaps, invalid response/provider error and cache hits. Does not record keys or raw provider output; telemetry is not a model accuracy benchmark. Optional four-case synthetic golden evaluation checks supported generation, abstention and an adversarial instruction, with explicit model calls and stored versioned results. It is a smoke suite, not a production accuracy estimate.
- Impact selection using explicit affected path prefixes and critical cases. Unknown change, unlinked case or stateful chain falls back to all approved cases. A full suite is still required for release.
- OpenAPI importer withholds operations without concrete response codes and warns on obvious status contradictions; fresh demo contracts preserve status responses. Existing custom project specs are not overwritten.
- Legacy simulated Playwright trigger retired (HTTP 410 for signed-in admin); old assistant remains redirected. Provider status is admin-only. Historical data and other legacy routes remain for migration/compatibility.
- Additive SQLite migration 005, regression tests, GitHub Actions V2 verification workflow and an optional scoped CI API.

## Setup CI
The API is disabled until all four server settings are configured. Use a random 32+ character secret (never put it in the repository).
- QA_CI_TOKEN
- QA_CI_PROJECT_ID (non-demo)
- QA_CI_ENVIRONMENT_ID (authorized staging)
- QA_CI_SUITE_IDS (comma-separated UUIDs, minimum one; configure the mandatory release suites)

In a **trusted** CI job after deploying the tested application to that environment:
```yaml
- name: QA.AI release gate
  env:
    QA_WORKSPACE_URL: https://qaagent.minhstudy.com
    QA_CI_TOKEN: ${{ secrets.QA_CI_TOKEN }}
    QA_BUILD_REF: ${{ github.sha }}
    QA_CI_REQUEST_ID: ${{ github.run_id }}-${{ github.run_attempt }}
  run: node commercial/ops/quality-ci.mjs
```
Run only from trusted workflow definitions, not untrusted fork PR code. The integration scope is fixed server-side, queues only reviewed suites and uses request IDs for idempotency. The CI caller is responsible for deploying and attesting the actual build on the environment; supplying a build reference alone does not prove the deployed app revision. No automatic delivery to production is enabled here. The script fails closed when the gate cannot establish a PASS.

## Rollout / rollback
1. Build and run all V2 verification on a fresh isolated DB. Verify migration on a **copy** of the existing DB (not production).
2. Ensure the VPS has a durable backup of SQLite (consistent snapshot including WAL) and artifact directory. Wait for active runs to finish, pause worker, upgrade both web and worker together, and verify health. Migration 005 is additive; older apps reject newer schema versions, so rollback must restore a consistent pre-upgrade DB backup with the old version.
3. Use the synthetic demo to observe three expected failures and draft a grouped defect; switch off the synthetic defect only in a disposable demo environment and rerun full suite, then verify scoped gate. Verify desktop/mobile and confirm historical reports are retained.
4. Configure CI only after staging access, policy, and secrets have been reviewed.

## Subsequent milestones (not implemented in this increment)
1. Larger human-labelled golden LLM eval datasets, judge calibration and reproducible provider comparisons, token/cost metrics and privacy policy for AI evidence.
2. Repository ingestion/retrieval with access checks, semantic code search and change/dependency graphs; richer intelligent test selection with measured missed-failure rate.
3. OpenAPI schema/property-based contract test generation, consumer contracts, synthetic data lifecycle, fixture isolation and broader negative/boundary examples.
4. Structured traces, distributed worker queue and per-run logs, automated CI PR annotations, live Jira/GitHub integration, signed artifact retention and safe locator repair suggestions.
5. Enterprise identity/RBAC and tenant isolation (administrator-only workspace today), backup drills, secrets manager, audit retention and end-to-end AI red-teaming.
6. Only if justified: multi-document RAG/vector store, LangGraph/MCP tool orchestration, performance/chaos suites and horizontal scaling.

Never equate a historic test pass rate with LLM accuracy or release permission. Never auto-approve AI output or silently change a failing assertion.
