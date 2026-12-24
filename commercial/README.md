# Commercial QA workspace

The QA Workspace opens at `/`, with `/commercial` available for existing links and invitations. Administrators can open **Requirements & AI** for the selected project. The legacy assistant and roadmap are available at `/assistant` after administrator sign-in. An administrator can use the configured server provider or enter a temporary Gemini, OpenAI, or OpenRouter key in **AI provider settings**. New requirements are stored per project and can be turned into reviewed API or Playwright suites and suite-specific reports.

## Local start

Use Node.js 22.16 or later and install Chromium once. The worker and Next.js must share the same working directory and persistent paths.

~~~sh
npm ci
npx playwright install chromium
cp -n .env.example .env.local
~~~

Set `QA_ADMIN_EMAIL`, `QA_ADMIN_PASSWORD` (at least 12 characters), and `QA_PUBLIC_ORIGIN=http://localhost:3000` in `.env.local`. Start two terminals.

~~~sh
npm run dev
npm run commercial:worker
~~~

Open `http://localhost:3000/` and sign in. The worker initializes SQLite on first start using the versioned SQL migrations under `commercial/migrations/`. An existing admin is preserved when the worker restarts. Mark a customer Inactive or a project Archived to suspend customer access and prevent new runs. The bootstrap password is used only to create the first account. Remove it from the service environment after bootstrap. The desktop and mobile portal can also be tested through a compiled production build.

The worker checks persisted schedules and claims queued runs independently of the browser. Keep it running alongside Next.js. SQLite WAL and the queue claim transaction allow the web process and worker to share a disk. This is a single-host design. Give the application a private service account, a persistent local disk, HTTPS and a service supervisor. Back up the database using SQLite's backup method and retain the associated artifact folder with restricted permissions. Test restores before inviting customers.

## Configuration

| Variable | Purpose |
|---|---|
| `QA_DB_PATH` | Persistent SQLite path, default `.commercial/data.sqlite` |
| `QA_ARTIFACT_DIR` | Persistent file directory for run-specific evidence |
| `QA_ADMIN_EMAIL` and `QA_ADMIN_PASSWORD` | Bootstrap the first admin locally |
| `QA_PUBLIC_ORIGIN` | Exact origin for session cookie security and same-origin API writes |
| `QA_APPROVED_ORIGINS` | Comma-separated exact HTTPS origins approved by the operator |
| `QA_SANDBOX_ORIGINS` | Subset of approved origins eligible for explicit environment-level write approval |
| `QA_SECRET_REFS` | JSON keyed by environment ID and alias, supplied by the host's secret manager |
| `QA_COMMERCIAL_AI_PROVIDER` | `gemini`, `openai`, `openrouter` or `custom`. Existing server-side provider variables apply |
| `QA_AI_REPORT_SUMMARY=1` | Let a provider select the executive-summary focus from measured metrics |
| `QA_PLAYWRIGHT_TOKEN` | Optional Actions read/write token for reviewed GitHub smoke tests, available to signed-in admins only |
| `QA_PLAYWRIGHT_REF` | Optional reviewed workflow branch for the legacy GitHub smoke handoff |

The QA Workspace requires a persistent Node.js host with a writable SQLite volume and a continuously running worker.

## Five-minute demo

1. Sign in as the local administrator. Open **Demo Commerce** from the Dashboard. The seed creates an isolated staging environment, three approved suites, an OpenAPI draft and a disabled daily schedule.
2. Open **API Testing** or **Web Automation**, select **Commerce regression**, and run it in both Chromium profiles. The worker runs 16 API cases and 10 browser scenarios per profile. The demonstration includes only synthetic orders, payment and refund transitions.
3. Open **Test Results**. The expected seeded defect causes the API stock assertion and desktop and mobile availability assertions to fail. Download the browser screenshots or traces. Draft and approve a defect from the failed result. Set `SEEDED_DEFECT` to `off` in the demo environment and rerun to show the fix.
4. Under **Schedules**, enable the demo schedule or use **Run now**. Under **Reports**, generate an execution PDF and preview it before publishing.
5. Under **Projects**, create a one-time invitation for a synthetic mailbox. Open the link in a separate browser profile, set a password and view the dashboard, approved bug and published PDF as the customer.

## Onboard a customer

1. Obtain written testing authorization, scope and a dedicated sandbox. Set its HTTPS origin in `QA_APPROVED_ORIGINS` and configure a project and environment. Sandbox writes additionally require the sandbox list, the environment checkbox and approved test definitions.
2. Import a spec or requests and review import warnings. Add credentials as environment-scoped references. Confirm method, assertion, expected status, test data and cleanup before approving. Leave secrets out of docs sent to AI.
3. Run smoke checks and inspect failed assertions. Approve bugs only after human review. Enable scheduling after the test suite completes reliably.
4. Review the generated draft, publish it, and create an invite for the customer's own email. Invitation links expire after 24 hours, are single-use and are displayed only to the administrator. Share them through an approved channel.
5. For migration from the existing assistant, choose a destination project and **Import current draft**. This stores an administrator-only copy and keeps the browser workspace available. Imported demonstrations are never inserted into execution metrics.

## Data and execution boundaries

- Customer endpoints check both membership and project state. A customer session sees filtered execution results, approved defects and published reports. The commercial screens do not ask customers to provide a GitHub token.
- Browser suites use reviewed steps or built-in demo scenarios, per-run snapshots and isolated Chromium contexts. Approved staging requests go through the worker's HTTPS transport. The transport pins a checked public DNS address, blocks external redirects, and denies writes unless the origin is a declared sandbox. The worker does not run pasted shell snippets or imported scripts.
- API case order controls chaining. Header and credential references are resolved in the worker. Test results store approved HTTP metadata and redacted JSON shape. The controlled demo can show synthetic values. Real browser screenshots, videos and traces are deliberately disabled pending a customer-specific artifact redaction policy.
- Exports from the legacy AI assistant remain available. The legacy GitHub workflow runs checked-in scripts and retains case reports and traces. Commercial runs currently use the persistent worker. Server-side GitHub credentials are optional for the legacy reviewed smoke scripts. Linked remote CI results are not imported into commercial dashboards.
- Failed-case reruns work for independent cases. Run a stateful API suite from the start to recreate prerequisites with controlled state. Infrastructure retries are restricted to read-only suites and the synthetic fixture. The worker coalesces missed slots and logs late or invalid schedules in project audit.
- Launch the interactive loopback storefront with `npm run commercial:demo`. Use `npm run commercial:demo -- --fixed` to compare the repaired version.
- Commercial API and web case definitions are structured JSON with a form-based API request builder. Postman custom scripts, complex OAuth/multipart file imports, remote OpenAPI references, and automated customer notification are outside this implementation. The advanced QA roadmap tracks follow-up work.

## Verification and readiness

~~~sh
npm run typecheck
npm run build
npm run commercial:test
npm run commercial:verify
PLAYWRIGHT_CI_STAGING=1 npx playwright test
~~~

The commercial verification command starts a fresh local database, builds real results through the local worker and uses an isolated HTTP stand-in for AI. The trace, screenshots and PDF evidence are generated locally. Legacy smoke and commercial tests are separate.

Before first paid use, configure HTTPS, persistent storage, a supervised worker and a restrictive network policy. Verify backup/restore, rotate credentials, exercise each client's authorized environment with read-only cases first, and review the draft/PDF approval path. The local setup has no metered hosting cost. Estimate a 2 GB host, encrypted backups and evidence storage using the selected provider's pricing. AI calls and external CI minutes depend on actual usage.

## Deploy on a persistent Linux host

`compose.production.yaml` runs separate web and worker services with the same persistent data volume. The web service binds to the host loopback address. Caddy is available as an optional HTTPS profile for a host that owns ports 80 and 443. Use a fresh production database and keep the local synthetic demo database separate.

1. Transfer the reviewed checkout to the host using an authorized account. Install Docker Engine and Compose. Create `.env.production.local` with mode `0600`. Set `QA_PUBLIC_ORIGIN=http://127.0.0.1:3212` for host-only preflight. Start with blank approved origins and provider keys until production access has been verified.
2. Build and start with `docker compose -f compose.production.yaml up -d --build`. From the host, verify that `curl -fsS http://127.0.0.1:3212/api/commercial/health` returns `{"ready":true}`. Confirm that the volume is persistent and both services are running.
3. Use a unique admin password from a password manager. Pipe it into `docker compose -f compose.production.yaml run --rm -T worker node --import tsx commercial/ops/manage.ts bootstrap ADMIN_EMAIL`. Open the port over an SSH tunnel for preflight. Confirm login, scheduled execution, report download, and denial for an unrelated test tenant.
4. Create an online backup with `docker compose -f compose.production.yaml exec worker node --import tsx commercial/ops/manage.ts backup /data/backup-YYYY-MM-DD`. Copy it to encrypted off-host storage. On a separate volume, confirm that the snapshot opens and its report/evidence downloads work. Repeat backups on a host schedule.
5. Set `QA_PUBLIC_ORIGIN=https://qaagent.minhstudy.com`, enable the HTTPS profile with `docker compose -f compose.production.yaml --profile https up -d`, and switch only the `qaagent` DNS record after preflight succeeds. Save the old Vercel record for DNS rollback. Verify the new hostname's HTTPS certificate, health, signin, worker and report download before sharing with customers.

When an existing proxy already terminates HTTPS, route the QA hostname to `127.0.0.1:3212` instead of starting the profile. Restarts and image upgrades should reuse the named volume. Keep backup copies beyond the host and use maintenance windows for upgrades that could interrupt running tests.
