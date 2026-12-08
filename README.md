# QA.AI — Gemini AI QA Agent Web Portal

An enterprise-grade, Binance.com-inspired web portal powered by **Google Gemini AI** that orchestrates an end-to-end **4-Agent, 3-Human-Touchpoint QA Pipeline** — from User Story in Jira / Azure DevOps to verified closed bugs.

> **4 agents. 3 human touchpoints. Story to closed bug.**

---

## Architecture Overview

| People (Human Touchpoints) | Gemini AI Agents | Systems & Tools |
| :--- | :--- | :--- |
| **Product Team** — Answers `questions.md` | **1. Requirements Analysis Agent** — Reviews user stories for gaps, ambiguities, and contradictions (`questions.md`) | **Azure DevOps / Jira** — User Story & Acceptance Criteria (`read`) |
| **QA Engineer** — Reviews & approves test cases | **2. Test Case Writer Agent** — Writes Positive, Negative, Edge, and Security test cases from the clarified story | — |
| *Automated Staging Gate* | **3. Playwright Automation Agent** — Compiles approved cases into TypeScript `@playwright/test` specs & triggers runner *(Phase 2 Webhook Ready)* | **Playwright Test Runner** — Runs on staging (`run` / `results`) |
| **Developer** — Fixes & marks Resolved | **4. Bug Agent** — Files failures, drafts root-cause hypotheses, re-verifies fixes, comments, and closes tickets | **Azure DevOps / Jira** — Bugs (`create`, `comment`, `close`) |

---

## Key Features

- **Binance-Inspired Institutional Dark UI**: High-contrast obsidian canvas (`#0B0E11`), crisp `#181A20` / `#1E2329` panels, signature gold CTAs (`#F0B90B`), emerald/crimson status telemetry, and tabular monospace metrics.
- **Interactive Landing Page & Architecture Guideline**: Clickable 3-column architecture diagram faithful to the 4-agent pipeline, live agent fleet ticker, quick-launch story bar, 4-step operational playbook, and FAQ.
- **Google Gemini AI Powered (`@google/genai`)**:
  - Supports `gemini-2.5-flash`, `gemini-2.5-pro`, and `gemini-2.0-flash`.
  - Configure your API key via `.env.local` or directly in the Portal Settings UI (`localStorage` only).
  - Includes a full **Interactive Demo Mode** fallback when no API key is configured so teams can explore the entire workflow immediately.
- **Agent 1 — Requirements Analysis**: Scores requirement readiness, flags Critical/High/Medium Gaps, Ambiguities, and Contradictions, exports `questions.md`, and collects Product Team answers.
- **Agent 2 — Test Case Writer**: Generates structured Positive, Negative, Edge, and Security test cases with QA Engineer inline Approve / Request Changes / Reject controls and CSV export.
- **Agent 3 — Playwright Automation Agent (Extensible Trigger Architecture)**:
  - Generates clean TypeScript `@playwright/test` spec files (`.spec.ts`) from approved test cases.
  - Built-in Staging Dry-Run Simulator today + pluggable **Phase 2 Webhook Adapter** (`POST /api/agents/playwright/trigger`) ready to connect your live CI or local Playwright runner.
- **Agent 4 — Bug Agent**: Auto-drafts Jira / Azure DevOps bug tickets with root-cause hypotheses and reproduction steps, supports Developer resolution notes, and runs AI re-verification & ticket closing comments.

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. (Optional) Configure server-side Gemini API key
cp .env.example .env.local
# Edit .env.local and add GEMINI_API_KEY=your_key_here
# Or enter your Gemini API key directly in the Portal UI Settings modal.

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
