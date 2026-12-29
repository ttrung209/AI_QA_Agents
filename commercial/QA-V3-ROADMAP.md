# QA.AI V3 — grounded knowledge, schema lab and operational evidence

V3 is a **separate development increment**, based on V2. Deploy V2 only after verifying a consistent production backup. V3 requires its own backup, CI and production acceptance; never apply both migrations blindly.

## Implemented
- Per-project, admin-only curated repository snapshot, supplied full Git SHA, relative text paths and bounded input. Snapshot content is persisted in SQLite; secret detection is best-effort. Do not upload confidential material without authorization. One snapshot per project; replacement/deletion is transactional. Backups may retain previous source.
- Local lexical retrieval with exact path, inclusive line ranges, snippet references and commit. Optional AI answer requires matching reviewed excerpts and explicit consent. Model output is schema-checked for existing references; citations do not prove factual grounding. No auto-execution, no arbitrary remote clone, no external embedding calls. Git revision is operator-supplied, not independently attested.
- Transitive relative JS/TS import expansion. Missing/stale snapshots, unknown paths, unresolved local imports and stateful cases force full recommendation. Static import discovery is partial (aliases, other languages, runtime and build-time dependencies may be missed). A full suite remains mandatory for release.
- Local synthetic-data lab for a bounded inline JSON Schema subset. Deterministic lower/upper examples and up to three validator-rejected payloads. No customer data, no network calls, no invented HTTP status for negative cases. OpenAPI imports add supported inline response schema assertions for the declared response status; unsupported refs/constraints produce warnings. All imported cases remain unapproved.
- Provider-reported token usage across commercial draft, RCA, golden, knowledge and optional report requests. Unknown usage is nullable. Request JSON success is not model correctness. Optional configured estimate, not vendor invoice: set server-only `QA_AI_TOKEN_PRICES` to a JSON map keyed by `provider/model`, with `input` and `output` prices in USD per million tokens. Only complete and internally consistent token counts receive an estimate; pricing excludes vendor discounts, cached-token pricing and other charges. No pricing is hard-coded.
- Additive migration 006, isolated backup drill and read-only verification of backup DB integrity, foreign keys and referenced screenshot/trace files. Verify on offline backup directories only, never on live DB. This proves readable referenced files, not a full application disaster-recovery drill.

## Production acceptance
1. Verify current production checkout, running Compose project and existing data volume. Never use a different project name or create a fresh production database.
2. Arrange maintenance; stop incoming job requests, drain active runs, pause web and worker, and create a consistent SQLite/artifact backup using the **current** version's manage command. Copy it off-host to encrypted storage. Confirm integrity and compare counts; test restoration/migration on a separate volume before proceeding. Preserve old image and configuration.
3. Once V2 is merged, deployed and verified separately, retarget V3 PR to main and require CI. Repeat backup procedure before V3. Upgrade web and worker together; inspect health and confirm preserved project/run/report counts.
4. Verify on desktop/mobile: requirement persistence, repository search with exact line refs, explicit consent, synthetic data lab, release gate and report. Exercise the demo fixture rather than arbitrary production API writes. Verify AI with a configured approved provider only when operator requests it.
5. If rollback is required, preserve the post-upgrade database and restore the pre-upgrade backup into a separate volume with the old image; older code intentionally rejects newer schema. Never overwrite the only good copy.

## Remaining roadmap
| Milestone | V3 status | Next deliverable |
|---|---|---|
| AI quality / LLMOps | Partial: smoke, measured token usage and optional estimate | Human-labelled golden dataset, calibrated judge, model promotion policy and drift/shadow evaluation |
| Repository intelligence | Partial: lexical, relative JS/TS graph, consent-backed AI citations | Authorized Git connector, vector/hybrid retrieval and measured missed-failure rate |
| API & test data | Partial: inline response contracts, validated boundary examples | Supported local refs, property-based generator, consumer/stateful contracts and fixture lifecycle |
| Observability & maintenance | Existing deterministic runs, evidence, failure groups and CI API | OTel trace correlation, per-run logs, PR annotations, signed retention, review-only locator repair |
| Governance & resilience | Existing admin/project isolation, audit, backup validation | Enterprise tenant identity, RBAC, policy retention, approved secret-manager and security acceptance, recovery exercise |
| Advanced orchestration | Deferred pending actual scale and workload | Vector infrastructure, agent orchestration/MCP and isolated performance/chaos verification after explicit environment approval |

These later infrastructure and identity changes need acceptance criteria, a real deployment environment and rollback strategy. No claim of enterprise tenant isolation or live-provider accuracy is made.
