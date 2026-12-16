# QA.AI

Type or paste your requirement on the home page. Choose **Add details** to include acceptance criteria and technical context. Review the clarification questions, generate test cases, approve cases and export a Playwright spec. Run previews are simulated. Local bug reports last until you reload the page. Record the evidence from your own retest to close or reopen a report.

## AI settings

Select Google Gemini, OpenAI, OpenRouter or an OpenAI-compatible provider in Settings. The same provider and model apply to all four agents. The browser stores one key at a time. Leaving it blank uses the selected provider’s server key when available, otherwise demo mode.

For a custom provider, set `AI_BASE_URL` in `.env.local` to the API base including its version and restart the server. The app appends `/chat/completions`. Set `AI_MODEL` or enter the model in Settings. See `.env.example` for server key names.

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. (Optional) Configure server-side API keys
cp .env.example .env.local
# Edit .env.local and add GEMINI_API_KEY=your_key_here
# Or enter your provider API key directly in the Portal UI Settings modal.

# 3. Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Connecting a Live Playwright Runner (Phase 2)

When ready to connect your external Playwright framework or CI job:
1. Open **Settings** in the top navigation bar.
2. Switch **Trigger Execution Mode** to **External Playwright Runner Webhook (Phase 2)**.
3. Enter your runner endpoint URL (or set `PLAYWRIGHT_RUNNER_WEBHOOK_URL` in `.env.local`).
4. Clicking **Trigger Playwright Agent** dispatches a JSON payload containing `runId`, `storyId`, `specFilename`, `stagingUrl`, `browser`, and `testCaseIds`.

---

## Tech Stack

- **Framework**: Next.js 15 (App Router) + React 19 + TypeScript
- **Styling**: Tailwind CSS v4 (Binance.com-inspired dark design system)
- **AI SDK**: Official Google GenAI SDK (`@google/genai`)
- **Icons**: Lucide React

## Run the QA Agent smoke suite from the portal

Open **Playwright**, enter a fine-grained GitHub token scoped to this repository with **Actions: Read and write**, and select **Run Playwright**. The portal polls GitHub for the run status. Desktop and mobile jobs each run the checked-in browser tests in Chromium and upload a trace bundle for 7 days. Download the bundle while signed in to GitHub and open the enclosed trace files in Playwright Trace Viewer.

The workflow is pinned to the checked-in test suite and the production QA Agent URL. Generated specs are available for export separately. The GitHub token stays in the active tab's memory and the server forwards it to GitHub to dispatch and read the run.
# Playwright CI for approved cases

In the workspace, approve a case and open **Run Playwright on GitHub Actions**. Map it to the matching reviewed script and supply a GitHub token with Actions read/write access. The MVP provides two checked-in scenarios: requirement retention and provider switching. Add reviewed specs and register their keys to expand the suite. The runner executes checked-in code on a freshly built, isolated QA.AI staging instance.

The portal polls the workflow and joins each browser result to the approved case selected at dispatch. For traces, download the linked artifact and open the displayed trace path in Playwright Trace Viewer. **Draft bug from failure** copies the assertion, expected result, and evidence references into a local draft. Drafts and run associations live in the current portal session.

For a branch preview, set the server-side `QA_PLAYWRIGHT_REF` to the pushed branch. The live portal defaults to `main`.

Validate the same staging build locally:

```sh
npm run build
PLAYWRIGHT_CI_STAGING=1 PLAYWRIGHT_STAGING_PORT=3149 npx playwright test --reporter=line,./e2e/ci-reporter.ts
```
