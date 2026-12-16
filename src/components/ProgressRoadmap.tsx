"use client";

import { ArrowRight, CheckCircle2, Circle } from "lucide-react";

const completed = [
  "Phase 1: versioned browser persistence for the workspace",
  "Requirement → clarification → test case → QA approval",
  "Phase 2: generated approved Playwright specs executed by GitHub Actions",
  "Parallel desktop and mobile jobs against staging",
  "Per-case reports, CI links and profile-specific trace artifacts",
  "Bug drafts created from real assertion, expected-result and trace evidence",
  "Phase 3: baseline quality eval API and Roadmap eval UI",
  "Phase 3 advanced quality gate for case quality, trace/tool alignment, red-team signals and approval readiness",
  "Security signal detection for prompt injection, secrets and risky side effects",
];

const capabilities = [
  ["QA foundations", "Partial", "Requirement review, approvals and bug drafts exist. Risk matrix, test strategy and quality metrics remain to be added."],
  ["Automation and CI/CD", "Implemented", "Real Playwright runs on GitHub Actions with desktop/mobile jobs, case reports and trace artifacts."],
  ["AI content generation", "Implemented", "Requirement analysis, test-case generation and Playwright spec generation are available."],
  ["Evals", "Advanced baseline", "Case completeness, duplicate/security signals, trace alignment and release readiness are evaluated. Golden dataset, rubric and model regression remain."],
  ["Agent QA", "Baseline implemented", "The quality gate checks expected tool selection and approval state. Real agent plans, arguments, retries, side effects and trace grading remain."],
  ["MCP and tool calling", "Not started", "The evaluator is ready for tool evidence, but MCP schemas, authentication, least privilege, timeout, idempotency and sandboxing remain."],
  ["AI security", "Baseline implemented", "Prompt-injection and risky-side-effect signals are detected. PII leakage, secrets, indirect injection, excessive agency and audit logs remain."],
  ["Persistence", "Partial", "The workspace survives reload in browser storage. A shared database for projects, runs, traces, bugs and retests remains."],
];

const nextSteps = [
  ["Dynamic generated-spec execution", "The portal now stores the generated approved spec and case map in the repository, then GitHub Actions runs that spec on desktop and mobile."],
  ["Dynamic traceability", "The generated run returns the real approved case ID and a profile-specific trace. Next, make the artifact lifecycle branch-safe and database-backed."],
  ["Platform persistence", "Store the full chain from requirement version to approval, CI run, case result, trace and bug draft."],
  ["Evals and scorecards", "The advanced baseline gate is live. Next, add a golden dataset, rubric, model comparison, coverage, edit rate, latency and cost metrics."],
  ["Agent QA and security", "Trace/tool alignment, approval checks and basic red-team signals are live. Next, add real agent traces, PII/indirect-injection suites, permissions and production approval gates."],
];

const checklist = [
  "Explain risk-based testing and the test pyramid", "Debug flaky tests, APIs, databases and CI failures", "Design a CI quality gate", "Separate output evaluation from trace evaluation", "Define a rubric and golden dataset", "Identify five agentic-AI risks", "Know when human approval is required", "Understand MCP tools, resources, prompts and permissions", "Measure quality, latency and cost", "Show a working portfolio project with evidence",
];

export function ProgressRoadmap() {
  return <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
    <section className="bn-card overflow-hidden p-6 sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#ffcb36]">Reference and execution plan</p>
      <h1 className="mt-2 text-2xl font-bold text-[#EAECEF] sm:text-3xl">QA.AI Progress & Roadmap</h1>
      <p className="mt-3 max-w-4xl text-sm leading-6 text-[#b6bec9]">A practical reference for moving QA.AI from an AI-assisted QA automation MVP toward an AI-native QA platform. This page combines the Senior QA competency guide with the work already shipped in QA.AI.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-[#0b0e11] p-4"><div className="text-2xl font-bold text-[#0ECB81]">75–85%</div><div className="text-xs text-[#848E9C]">0–30 day foundation</div></div><div className="rounded-xl bg-[#0b0e11] p-4"><div className="text-2xl font-bold text-[#ffcb36]">35–45%</div><div className="text-xs text-[#848E9C]">31–90 day PoC</div></div><div className="rounded-xl bg-[#0b0e11] p-4"><div className="text-2xl font-bold text-[#848E9C]">Next</div><div className="text-xs text-[#848E9C]">Evals, persistence, security</div></div></div>
    </section>

    <section className="bn-card p-6"><h2 className="text-lg font-semibold text-[#EAECEF]">What we have delivered</h2><div className="mt-4 grid gap-3 md:grid-cols-2">{completed.map((item) => <div key={item} className="flex gap-3 rounded-lg bg-[#0b0e11] p-3 text-sm text-[#cbd2da]"><CheckCircle2 className="mt-0.5 shrink-0 text-[#0ECB81]" size={17} />{item}</div>)}</div><div className="mt-5 rounded-lg border border-[#0ECB81]/20 bg-[#0ECB81]/5 p-4 text-sm text-[#cbd2da]"><strong className="text-[#0ECB81]">Current platform flow</strong><div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#EAECEF]">{["Requirement", "Approved case", "Generated spec", "GitHub Actions", "Result + trace", "Bug draft"].map((item, i) => <span key={item} className="flex items-center gap-2">{item}{i < 5 && <ArrowRight size={13} className="text-[#848E9C]" />}</span>)}</div></div><div className="mt-4 rounded-lg border border-[#0ECB81]/20 bg-[#0ECB81]/5 p-4 text-sm leading-6 text-[#cbd2da]"><strong className="text-[#0ECB81]">Verified evidence.</strong> Generated case <code>TC-PHASE2</code> passed on desktop and mobile in GitHub Actions, with a separate trace artifact for each profile. The live eval endpoint also flagged a prompt-injection and side-effect signal in a sample case.</div></section>

    <section className="bn-card p-6"><h2 className="text-lg font-semibold text-[#EAECEF]">Implementation details</h2><div className="mt-4 grid gap-4 md:grid-cols-3">{[["Phase 1", "Workspace persistence", "Versioned browser storage restores the requirement, analysis, test cases, generated spec, CI run and bug drafts after reload."], ["Phase 2", "Remote execution", "The portal writes the approved generated spec and case map through GitHub Contents API. Actions checks them out, runs desktop/mobile Playwright and publishes reports plus traces."], ["Phase 3", "Advanced quality gate", "The live evaluator scores case completeness and trace/tool alignment, detects prompt injection and risky side effects, and blocks release when approval evidence is missing. Full model judging, PII suites and MCP orchestration remain."]].map(([phase, title, detail]) => <div key={phase} className="rounded-lg border border-white/10 p-4"><div className="text-xs font-semibold uppercase tracking-wide text-[#ffcb36]">{phase}</div><h3 className="mt-2 font-semibold text-[#EAECEF]">{title}</h3><p className="mt-2 text-sm leading-6 text-[#9ba5b1]">{detail}</p></div>)}</div></section>

    <section className="bn-card p-6"><h2 className="text-lg font-semibold text-[#EAECEF]">Capability map</h2><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b border-white/10 text-xs uppercase tracking-wide text-[#848E9C]"><th className="p-3">Capability</th><th className="p-3">Status</th><th className="p-3">Evidence or next action</th></tr></thead><tbody>{capabilities.map(([name, status, detail]) => <tr key={name} className="border-b border-white/5 align-top"><td className="p-3 font-medium text-[#EAECEF]">{name}</td><td className={`p-3 font-semibold ${status === "Implemented" ? "text-[#0ECB81]" : status === "Partial" ? "text-[#ffcb36]" : "text-[#848E9C]"}`}>{status}</td><td className="p-3 text-[#9ba5b1]">{detail}</td></tr>)}</tbody></table></div></section>

    <section className="bn-card p-6"><h2 className="text-lg font-semibold text-[#EAECEF]">What needs to be done</h2><div className="mt-4 space-y-3">{nextSteps.map(([title, detail], index) => <div key={title} className="flex gap-3 rounded-lg border border-white/10 p-4"><Circle className="mt-0.5 shrink-0 text-[#ffcb36]" size={17} /><div><div className="text-sm font-semibold text-[#EAECEF]">{index + 1}. {title}</div><div className="mt-1 text-sm leading-6 text-[#9ba5b1]">{detail}</div></div></div>)}</div></section>

    <section><h2 className="mb-4 text-lg font-semibold text-[#EAECEF]">12-month plan</h2><div className="grid gap-6 lg:grid-cols-4">{[["0–30 days", "Foundation", "Complete risk matrix, test strategy, metrics and persistence."], ["31–90 days", "Ship the PoC", "Execute generated specs, use dynamic case mapping and build the eval dataset."], ["3–6 months", "Production quality", "Add trace grading, red-team tests, PII checks, approval gates and dashboards."], ["6–12 months", "Platform leadership", "Add MCP, specialist agents, governance and evidence-based release decisions."]].map(([period, title, detail]) => <div key={period} className="bn-card p-5"><div className="text-xs font-semibold uppercase tracking-wide text-[#ffcb36]">{period}</div><h3 className="mt-2 font-semibold text-[#EAECEF]">{title}</h3><p className="mt-2 text-sm leading-6 text-[#9ba5b1]">{detail}</p></div>)}</div></section>

    <section className="bn-card p-6"><h2 className="text-lg font-semibold text-[#EAECEF]">AI topics a Senior QA should learn</h2><div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">{[["LLM application testing", "Context, structured output, hallucination, groundedness, relevance and regression."], ["Agent testing", "Plan, tool choice, arguments, state, retries, side effects, escalation and traces."], ["Evals", "Outcome, process, safety and operations metrics with a repeatable dataset and rubric."], ["MCP and orchestration", "Tools, resources, prompts, schema, auth, least privilege and sandboxing."], ["AI security", "Prompt injection, indirect injection, PII, secret leakage and excessive agency."], ["Production operations", "Latency, cost, observability, alerts, rollback, drift and incident response."]].map(([title, detail]) => <div key={title} className="rounded-lg bg-[#0b0e11] p-4"><h3 className="font-semibold text-[#EAECEF]">{title}</h3><p className="mt-2 text-sm leading-6 text-[#9ba5b1]">{detail}</p></div>)}</div></section>

    <section className="bn-card p-6"><h2 className="text-lg font-semibold text-[#EAECEF]">Senior QA interview checklist</h2><div className="mt-4 grid gap-2 md:grid-cols-2">{checklist.map((item) => <div key={item} className="flex gap-2 rounded-lg border border-white/10 p-3 text-sm text-[#cbd2da]"><CheckCircle2 className="mt-0.5 shrink-0 text-[#ffcb36]" size={16} />{item}</div>)}</div></section>

    <section className="bn-card p-6"><h2 className="text-lg font-semibold text-[#EAECEF]">Portfolio projects to build</h2><div className="mt-4 grid gap-4 md:grid-cols-3">{[["Agentic test analyst", "PRD → risks → test charter → cases → traceability with human review and eval regression."], ["AI red-team lab", "Prompt injection, tool misuse and PII leakage against a controlled agent."], ["CI quality gate", "Playwright/API plus AI evals in CI, failing the build when regression or unsafe action exceeds a threshold."]].map(([title, detail]) => <div key={title} className="rounded-lg border border-white/10 p-4"><h3 className="font-semibold text-[#EAECEF]">{title}</h3><p className="mt-2 text-sm leading-6 text-[#9ba5b1]">{detail}</p></div>)}</div></section>

    <section className="bn-card flex flex-wrap items-center justify-between gap-4 p-5"><div><h2 className="font-semibold text-[#EAECEF]">Detailed reference</h2><p className="mt-1 text-sm text-[#9ba5b1]">The full Senior QA guide is now available inside the portal. Use the Guide tab in the navigation.</p></div><span className="rounded-lg bg-[#ffcb36] px-4 py-2 text-sm font-semibold text-[#0b0e11]">Open Guide tab</span></section>
  </div>;
}
