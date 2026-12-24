# QA.AI
Open **Requirements & AI** in the local [QA Workspace](http://127.0.0.1:3210/) to draft and review tests for the selected project. Use **Skills** to configure document-backed design, or **MCP setup** for Codex and Playwright MCP instructions. Run approved suites in **API Testing** or **Web Automation**, then review results and generate a report. Existing `/commercial` links open the same workspace. The retired `/assistant` URL redirects to `/`.

## AI settings

In **Requirements & AI**, open **AI provider settings**. Choose the server configuration or enter a temporary Gemini, OpenAI, or OpenRouter key. For a server-configured OpenAI-compatible provider, see `.env.example`.

## Local setup

Run `npm run build` once, then `npm run qa:local` to start the Workspace and worker on your Mac. See the [workspace guide](commercial/README.md) for first-time setup and demo verification. The [hosted demo](https://qaagent.minhstudy.com/) has its own database and worker. The [Product Guide](public/qa-guide.html) explains the architecture and workflow.

## Playwright CI

The GitHub Actions smoke workflow runs checked-in workspace tests in desktop and mobile Chromium and stores the test results and traces as artifacts.
