# Commercial QA workspace

The personal QA Workspace opens at `/`. Existing `/commercial` links open the same workspace. Administrators can open **Requirements & AI** for the selected project. The retired `/assistant` URL redirects to the workspace. An administrator can use the configured server provider or enter a temporary Gemini, OpenAI, or OpenRouter key in **AI provider settings**. New requirements are stored per project and can be turned into reviewed API or Playwright suites and suite-specific reports.

## Local start

Use Node.js 22.16 or later and install Chromium once. The worker and Next.js must share the same working directory and persistent paths.

~~~sh
npm ci
npx playwright install chromium
cp -n .env.example .env.local
~~~

Set `QA_ADMIN_EMAIL` and a unique `QA_ADMIN_PASSWORD` (at least 12 characters) in the ignored `.env.local` for first sign-in. The worker creates the admin only when no admin exists. You can remove the bootstrap credentials from the environment after that.

~~~sh
npm run build
npm run qa:local
~~~

Open [QA Workspace](http://127.0.0.1:3210/) and sign in. The launcher binds the web app to loopback and starts the web app and worker together with the same SQLite and artifact paths. Press Ctrl+C to stop both. Use `QA_LOCAL_PORT` to select a different port if needed. The launcher sets the matching origin automatically. For development with hot reload, run Next.js and `npm run commercial:worker` in separate terminals with the same environment and set the matching `QA_PUBLIC_ORIGIN`.

The local worker runs while the Mac is awake. It checks schedules and claims queued runs independently of the browser. SQLite and run artifacts persist on the Mac. The hosted VPS is a separate Demo Commerce instance.

## Codex setup

Open this repository as a trusted Codex project. The [project configuration](../.codex/config.toml) registers Playwright MCP with an isolated headless Chrome session. On macOS it uses the installed Google Chrome application. Start a new session from the repository after changing MCP configuration. Use `$qa-document-test-design` for source-backed cases with open questions for gaps. Its instructions live under [repository skills](../.agents/skills/qa-document-test-design/SKILL.md).

Use MCP to inspect an authorized browser target. The workspace worker executes reviewed suites independently. The current worker accepts the built-in loopback fixture and approved public HTTPS origins. MCP can inspect local development URLs separately.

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
4. Under **Schedules**, enable the demo schedule or use **Run now**. Under **Reports**, generate, preview and download a PDF.

## Personal project workflow

1. Create a project and select it in the workspace. Set an authorized environment in **Environments** when the project needs a live target.
2. In **Skills**, select **Document-backed test design** for a source-only draft, or **Functional draft** for a general QA draft. The skill is saved per project.
3. In **Requirements & AI**, paste the approved source excerpt or load a `.txt` or `.md` file. Remove credentials and use an AI provider approved to receive the material before generating.
4. Review the source excerpt on each draft and the list of missing details. The server verifies that the excerpt exists in the document. The QA reviewer checks whether it supports the steps and assertions.
5. Save approved cases into a suite and run it on an approved environment. View results and download the project PDF. Use **Reference → Architecture** for the system diagram and **MCP setup** for Codex configuration.

## Data and execution boundaries

- The workspace requires an administrator session. Old customer accounts, reports and other stored data remain in SQLite for migration compatibility. Customer login and invitation access are disabled.
- Browser suites use reviewed steps or built-in demo scenarios, per-run snapshots and isolated Chromium contexts. Approved staging requests go through the worker's HTTPS transport. The transport pins a checked public DNS address, blocks external redirects, and denies writes unless the origin is a declared sandbox. The worker does not run pasted shell snippets or imported scripts.
- API case order controls chaining. Header and credential references are resolved in the worker. Test results store approved HTTP metadata and redacted JSON shape. The controlled demo can show synthetic values. Real browser screenshots, videos and traces are deliberately disabled pending an appropriate artifact redaction policy.
- The GitHub workflow runs checked-in workspace smoke tests and retains case reports and traces. Project runs use the persistent worker and appear in the workspace.
- Failed-case reruns work for independent cases. Run a stateful API suite from the start to recreate prerequisites with controlled state. Infrastructure retries are restricted to read-only suites and the synthetic fixture. The worker coalesces missed slots and logs late or invalid schedules in project audit.
- Launch the interactive loopback storefront with `npm run commercial:demo`. Use `npm run commercial:demo -- --fixed` to compare the repaired version.
- Commercial API and web case definitions are structured JSON with a form-based API request builder. Postman custom scripts, complex OAuth/multipart file imports, remote OpenAPI references are outside this implementation. The advanced QA roadmap tracks follow-up work.

## Verification and readiness

~~~sh
npm run typecheck
npm run build
npm run commercial:test
npm run commercial:verify
PLAYWRIGHT_CI_STAGING=1 npx playwright test
~~~

The commercial verification command starts a fresh local database, builds real results through the local worker and uses an isolated HTTP stand-in for AI. The trace, screenshots and PDF evidence are generated locally. CI smoke tests cover requirement persistence and AI provider switching.

Before using company data, configure HTTPS, persistent storage, a supervised worker and a restrictive network policy. Verify backup/restore, rotate credentials, exercise each client's authorized environment with read-only cases first, and review the draft/PDF approval path. The local setup has no metered hosting cost. Estimate a 2 GB host, encrypted backups and evidence storage using the selected provider's pricing. AI calls and external CI minutes depend on actual usage.

## Deploy on a persistent Linux host

`compose.production.yaml` runs separate web and worker services with the same persistent data volume. The web service binds to the host loopback address. Caddy is available as an optional HTTPS profile for a host that owns ports 80 and 443. Use a fresh production database and keep the local synthetic demo database separate.

1. Transfer the reviewed checkout to the host using an authorized account. Install Docker Engine and Compose. Create `.env.production.local` with mode `0600`. Set `QA_PUBLIC_ORIGIN=http://127.0.0.1:3212` for host-only preflight. Start with blank approved origins and provider keys until production access has been verified.
2. Build and start with `docker compose -f compose.production.yaml up -d --build`. From the host, verify that `curl -fsS http://127.0.0.1:3212/api/commercial/health` returns `{"ready":true}`. Confirm that the volume is persistent and both services are running.
3. Use a unique admin password from a password manager. Pipe it into `docker compose -f compose.production.yaml run --rm -T worker node --import tsx commercial/ops/manage.ts bootstrap ADMIN_EMAIL`. Open the port over an SSH tunnel for preflight. Confirm login, scheduled execution, report download, and denial for a non-admin session.
4. Create an online backup with `docker compose -f compose.production.yaml exec worker node --import tsx commercial/ops/manage.ts backup /data/backup-YYYY-MM-DD`. Copy it to encrypted off-host storage. On a separate volume, confirm that the snapshot opens and its report/evidence downloads work. Repeat backups on a host schedule.
5. Set `QA_PUBLIC_ORIGIN=https://qaagent.minhstudy.com`, enable the HTTPS profile with `docker compose -f compose.production.yaml --profile https up -d`, and switch only the `qaagent` DNS record after preflight succeeds. Save the old Vercel record for DNS rollback. Verify the new hostname's HTTPS certificate, health, signin, worker and report download before using company data.

When an existing proxy already terminates HTTPS, route the QA hostname to `127.0.0.1:3212` instead of starting the profile. Restarts and image upgrades should reuse the named volume. Keep backup copies beyond the host and use maintenance windows for upgrades that could interrupt running tests.

## Intelligent Quality Engineering V2
See [QA.AI V2 roadmap, CI configuration, rollout and rollback](QA-V2-ROADMAP.md). Use `QA_VERIFY_API_ONLY=1 npm run commercial:verify` for isolated HTTP/worker verification including the mocked AI evaluation. Run the full verification with Chromium for browser evidence.

## QA.AI V3
See [V3 roadmap and staged rollout](QA-V3-ROADMAP.md). Repository knowledge, local synthetic contract examples and provider usage are project-scoped. For an offline backup created by the manage tool, run `node --import tsx commercial/ops/verify-backup.ts BACKUP_DIRECTORY` to verify referenced evidence as well as SQLite integrity. This does not replace a restore test.

### Trusted staging release evidence (V4)
See [QA-V4-ROADMAP.md](QA-V4-ROADMAP.md) for the manual protected-environment workflow, evidence contract, token setup, verification requirements and remaining roadmap.
