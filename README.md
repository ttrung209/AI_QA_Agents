# QA.AI

Open **Requirements & AI** in the main QA Workspace to draft and review tests for the selected project. The legacy assistant at `/assistant` keeps the original browser-based workflow. There, type or paste your requirement. Choose **Add details** to include acceptance criteria and technical context. Review the clarification questions, generate test cases, approve cases and export a Playwright spec. Run previews are simulated. The legacy workspace saves bug drafts in the current browser. Record the evidence from your own retest to close or reopen a report.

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

## Reviewed Playwright smoke tests

In the workspace, approve a case and map it to the matching reviewed script under **Run Playwright on GitHub Actions**. The desktop and mobile jobs run checked-in scripts against a fresh QA.AI staging build. The portal polls GitHub, maps outcomes to the approved case and links to trace artifacts when available. An authenticated administrator can use the configured server Actions credential.

Generated specs remain available for export and human review. The GitHub workflow uses the checked-in test suite and no longer writes shared generated files.

## Commercial workspace

Open `/` for customers, projects and environments, verified regression executions, scheduled runs, results and published PDF reports. Existing `/commercial` links still open the workspace. Local setup, configuration, a five-minute demo, onboarding, and deployment requirements are in [the commercial workspace guide](commercial/README.md).
