# QA.AI V4 — trusted CI release evidence

V4 is a small, independently reviewable workflow increment on V3. It does not require a database migration, new credentials in source, or new infrastructure.

## Implemented workflow
Manual staging attestation → scoped CI queue → poll exact build/request → check all required suite run IDs → fail closed or retain bounded evidence → GitHub job summary.

- A manual-only GitHub Actions workflow, `QA.AI staging release evidence`, with a preflight job that fails for a non-default branch, a non-branch ref, invalid 40-character commit SHA, or missing operator attestation.
- The existing scoped CI API continues to own the required project, staging environment and suite policy; the workflow cannot select arbitrary targets or tests.
- JSON artifact (`qa-ci-evidence.json`, ignored by Git) with build/request ID, run IDs, verified statuses, timestamps and release decision; no secrets, raw details, labels, URLs or provider bodies. Fixed failure annotations and a readable GitHub Actions summary.
- Client checks that the gate matches this exact build and every unique queued run, all required statuses PASS, project is not a demo, high/critical defect count is zero and server explicitly permits release. Invalid, stale, mismatched, blocked, timeout and HTTP errors fail closed.
- No workflow deploys the application, automatically approves generated tests, or posts public PR comments. The staging revision is operator-attested rather than cryptographically verified.

## Operator setup (required before using live token)
1. In the server's **existing secret store** or protected runtime environment, configure `QA_CI_TOKEN` (high-entropy random secret, at least 32 characters), `QA_CI_PROJECT_ID`, `QA_CI_ENVIRONMENT_ID`, `QA_CI_SUITE_IDS`. Use an authorized, non-demo staging project. Do not use a production target; read-only or synthetic operations only unless separately reviewed.
2. In GitHub repository Settings → Environments create/configure `qa-staging`: deployment branches restricted to the default branch only, required authorized reviewer(s), environment secret `QA_CI_TOKEN` and variable `QA_WORKSPACE_URL` (HTTPS origin only, e.g., `https://qaagent.minhstudy.com`). Do not put secrets in repository content or artifacts. Environment protection is operator-configured, not enforced by workflow source alone.
3. Deploy the application under test to the staging environment via its trusted deployment pipeline. Verify exact Git SHA independently. Dispatch the workflow from main, supply the SHA and attest staging deployment. It queues only server-configured reviewed suites and waits up to 30 minutes.
4. Review Actions summary and the seven-day retained evidence; investigate FAIL/UNKNOWN/BLOCKED, then rerun with new request ID after remediation. A PASS is necessary evidence for QA but not permission to deploy environments or unrelated repositories.
5. Keep the token server-side and in the protected GitHub environment. Rotate if exposed and never share it in chat.

## Acceptance and residual risks
Local deterministic tests cover successful evidence, stale/partial/duplicate run IDs, demo, defects, blocked and timeout, malformed and failed responses, HTTP/insecure origins, and sanitized evidence. The workflow uses only pinned checkout, setup-node and artifact actions. Build revision attestation, real staging integration, GitHub environment protection and actual CI token use must be verified separately by the operator. A skipped/cancelled workflow or missing artifacts is not a release authorization.

## Next phases
- Add versioned, human-approved golden datasets and calibrated evaluator comparison with model/prompt promotion controls.
- Expand repository retrieval with authorized connectors, hybrid search and change-impact evaluation.
- Add broader contract/stateful property testing and synthetic fixture lifecycle.
- Correlate OTel traces, structured run events and artifact retention, then add review-only locator maintenance.
- Plan enterprise tenancy/identity and isolated performance/resilience tests after staging acceptance.
