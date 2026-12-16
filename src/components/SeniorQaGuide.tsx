import { CheckCircle2, Circle } from "lucide-react";

const phases = [
  ["0–30 days", "Foundation", "Current progress: 75–85%", [
    "Requirement analysis, clarification and QA approval flow",
    "Playwright and TypeScript fundamentals",
    "Remote CI execution with desktop and mobile profiles",
    "Versioned browser persistence for workspace data",
    "Risk matrix, test strategy and quality metrics",
  ]],
  ["31–90 days", "Ship the PoC", "Current progress: 35–45%", [
    "Generated Playwright spec execution is working in GitHub Actions",
    "Case IDs are returned with profile-specific traces",
    "Baseline test-case quality and security evals are available",
    "Advanced quality gate checks trace/tool alignment, risky side effects and approval readiness",
    "Replace repository-backed generated specs with branch-safe run artifacts",
    "Add a 30–50 requirement golden dataset and rubric",
  ]],
  ["3–6 months", "Production quality", "Current progress: 10–20%", [
    "Trace grading for agent plans and tool calls",
    "Model, prompt and retrieval version regression",
    "Prompt-injection, PII and excessive-agency red-team suites",
    "Human approval gates for side effects",
    "Quality, latency, cost and failure dashboards",
  ]],
  ["6–12 months", "Platform leadership", "Current progress: 5%", [
    "Database-backed multi-project workspace",
    "MCP tools with auth, least privilege and sandboxing",
    "Specialist-agent orchestration with guardrails",
    "Release decisions based on quality risk and evidence",
    "Team governance, mentoring and measurable case studies",
  ]],
] as const;

const delivered = [
  "Phase 1 workspace persistence survives browser reloads",
  "Approved cases can trigger real GitHub Actions runs",
  "Generated Playwright specs run on staging outside the local machine",
  "Desktop and mobile results are reported by test-case ID",
  "Trace artifacts are available for each profile",
  "Bug drafts contain assertion, expected result and evidence links",
  "Baseline evals detect missing steps, missing expected results, duplicates and security signals",
];

export function SeniorQaGuide() {
  return <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
    <section className="bn-card p-6 sm:p-8"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#ffcb36]">Senior QA AI-Native Guide</p><h1 className="mt-2 text-2xl font-bold text-[#EAECEF] sm:text-3xl">Skills, progress and execution plan</h1><p className="mt-3 max-w-4xl text-sm leading-6 text-[#b6bec9]">A practical reference for continuing a Senior QA career with AI. The progress below is based on the current QA.AI implementation and verified CI/eval work.</p></section>
    <section className="bn-card p-6"><h2 className="text-lg font-semibold text-[#EAECEF]">What we have completed</h2><div className="mt-4 grid gap-3 md:grid-cols-2">{delivered.map((item) => <div key={item} className="flex gap-3 rounded-lg bg-[#0b0e11] p-3 text-sm text-[#cbd2da]"><CheckCircle2 className="mt-0.5 shrink-0 text-[#0ECB81]" size={17} />{item}</div>)}</div></section>
    <section><h2 className="mb-4 text-lg font-semibold text-[#EAECEF]">30-day, 90-day and 12-month plan</h2><div className="grid gap-6 md:grid-cols-2">{phases.map(([period, title, progress, items]) => <article key={period} className="bn-card p-6"><div className="flex flex-wrap items-center justify-between gap-2"><div className="text-xs font-semibold uppercase tracking-wide text-[#ffcb36]">{period}</div><div className="text-xs font-semibold text-[#0ECB81]">{progress}</div></div><h3 className="mt-2 text-lg font-semibold text-[#EAECEF]">{title}</h3><ul className="mt-4 space-y-3">{items.map((item, index) => <li key={item} className="flex gap-3 text-sm leading-6 text-[#b6bec9]"><span className="mt-1 shrink-0">{index < (period === "0–30 days" ? 4 : 3) ? <CheckCircle2 className="text-[#0ECB81]" size={16} /> : <Circle className="text-[#ffcb36]" size={16} />}</span>{item}</li>)}</ul></article>)}</div></section>
    <section className="bn-card p-6"><h2 className="text-lg font-semibold text-[#EAECEF]">Senior QA capability checklist</h2><div className="mt-4 grid gap-2 md:grid-cols-2">{["Risk-based test strategy and quality gates", "Playwright/API/mobile automation", "CI/CD, logs, traces and failure analysis", "LLM application testing and structured output", "Agent plans, tool calls and side effects", "Evals, golden datasets and rubrics", "Prompt injection, PII and excessive agency", "MCP, permissions and sandboxing", "Latency, cost and production observability", "Leadership, governance and release decisions"].map((item) => <div key={item} className="rounded-lg border border-white/10 p-3 text-sm text-[#cbd2da]">{item}</div>)}</div></section>
  </main>;
}
