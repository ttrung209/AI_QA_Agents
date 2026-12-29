# Authenticated deployment smoke
This script navigates the existing synthetic E-commerce Quality Assurance demo
after real login in independent desktop (1440x900) and mobile (390x844)
Chromium contexts. It checks Overview, Requirements/RAG, Browser and API tabs,
a fixed local synthetic schema, Results/Defects, review-only maintenance,
Reports/AI evaluation, performance, security, existing report preview, logout,
horizontal overflow, API errors and page errors.

It fails closed on unexpected external requests or mutations. Only login,
logout, and the exact deterministic synthetic schema validation POST are
allowed. No model calls, new reports, test execution, fixture edits, evidence
export, screenshots, traces, or stored authentication state. The seeded demo
must already exist with at least one failed browser check. Full destructive
workflow validation remains on isolated CI/staging.

Use the same verified image or a disposable container with the verified script
and pinned dependencies. Never put credentials in a command line, repository,
artifact or shell history. If the production operator is entering the credentials,
run the following in an authorized private terminal (no shell tracing):

```bash
set +x
read -r -p 'QA.AI admin email: ' QA_SMOKE_EMAIL
read -r -s -p 'QA.AI admin password: ' QA_SMOKE_PASSWORD
printf '\n'
printf '%s\n%s\n' "$QA_SMOKE_EMAIL" "$QA_SMOKE_PASSWORD" |
  docker run --rm -i --shm-size=256m     --mount type=bind,source=/root/qa-authenticated-smoke.cjs,target=/app/authenticated-smoke.cjs,readonly     qaai-commercial:local node /app/authenticated-smoke.cjs
result=$?
unset QA_SMOKE_EMAIL QA_SMOKE_PASSWORD
test "$result" -eq 0
```

The script must be copied from a CI-verified, exact source revision. No database
mount or privileged container access is needed. CI passes synthetic fixture
credentials privately through stdin and restricts fixture mode to loopback.
A PASS checks real application rendering and read-only interactions, not a
production traffic load, model correctness or release authorization.
