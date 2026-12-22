const features = [
  {
    name: "Customer & Project Management", status: "Verified",
    completed: "Persistent customers, projects, environments, sessions, project membership, one-time invitations and audit entries.",
    acceptance: "An invited customer can see assigned projects after signing out and back in.",
    evidence: "Commercial workflow test exercises authenticated access and cross-tenant denial for results, evidence and reports.",
    remaining: "Provision an HTTPS host with persistent storage, automated backup and administrator account recovery.",
  },
  {
    name: "API Automation", status: "Implemented",
    completed: "OpenAPI, Postman and cURL drafts, manual builder, structured assertions, chained variables, credential references and redacted results.",
    acceptance: "Import an API specification, approve a request and inspect the actual HTTP assertion results.",
    evidence: "Demo Commerce executes 16 functional HTTP cases, including a seeded stock invariant failure.",
    remaining: "Connect an approved customer sandbox and configured AI provider. Postman scripts, file uploads and general OpenAPI schema references require manual setup.",
  },
  {
    name: "Web Automation", status: "In Progress",
    completed: "Run-specific approved snapshots, desktop and mobile Chromium, evidence bundles for Demo Commerce, and checked-in GitHub smoke tests.",
    acceptance: "Each execution keeps independent case IDs and evidence under its project.",
    evidence: "Demo suite runs 10 browser scenarios in both Chromium profiles. Test artifacts are tied to the execution ID.",
    remaining: "Verify approved customer staging and worker isolation on the intended deployment. Customer CI artifact ingestion and videos remain open.",
  },
  {
    name: "Scheduled Regression", status: "Verified",
    completed: "Persistent schedules with timezone-aware cron, timeout, idempotent queueing, retry policy and optional draft reports.",
    acceptance: "A due schedule starts and records results while the browser is idle.",
    evidence: "Local worker test advances the scheduled slot and verifies one execution plus a separate timeout retry.",
    remaining: "Install the worker as a supervised service and verify restart and backup recovery on the hosting environment.",
  },
  {
    name: "Customer Dashboard", status: "Verified",
    completed: "Role-specific views, project filtering, execution and defect drill-down, quality rules and published reports.",
    acceptance: "A customer understands readiness and can inspect permitted results without access to administration.",
    evidence: "Browser test reads actual Demo Commerce results and a second account cannot open another project's results or evidence.",
    remaining: "Validate dashboards with real customer data and independent review before onboarding.",
  },
  {
    name: "Professional PDF Reports", status: "Verified",
    completed: "A4 PDF, saved report snapshots, customer branding, an evidence section, drafts and explicit publication.",
    acceptance: "An assigned customer downloads a published report while drafts remain private.",
    evidence: "Commercial workflow generates and downloads an actual report containing the seeded failures.",
    remaining: "Review default branding with the first customer and configure provider-assisted report focus if desired.",
  },
];

const future = [
  ["Phase A — Business Expansion", "Commercial landing page, public service pricing, lead generation, consultation booking, customer contracts, subscription management, invoice management, payment integration, working hours tracking, monthly recurring revenue, profitability dashboard and advanced AI cost management."],
  ["Phase B — Advanced Automation", "Advanced AI application testing, LLM evaluation, RAG evaluation, agent trace evaluation, golden datasets, model comparison, AI regression detection, visual regression, cross-browser expansion, performance testing, flaky test detection, AI-assisted maintenance and self-healing suggestions."],
  ["Phase C — Integrations", "Advanced Jira, GitHub Issues, Slack, Microsoft Teams, email reporting, webhooks, deployment-triggered execution and advanced CI/CD."],
  ["Phase D — SaaS Platform", "Self-service registration, onboarding wizard, advanced RBAC, additional QA engineers, subscription billing, white-label branding, distributed workers, scalable infrastructure, enterprise audit and compliance, advanced observability and MCP integrations."],
];

export function CommercialRoadmap() {
  return <section className="bn-card p-6">
    <h2 className="text-lg font-semibold">Commercial MVP — First Paying Customers</h2>
    <p className="mt-2 text-sm text-[#b6bec9]">Verified indicates local end-to-end evidence. Production verification is pending hosting configuration.</p>
    <div className="mt-4 grid gap-3 md:grid-cols-2">
      {features.map((feature)=><article className="rounded-lg border border-white/10 p-4" key={feature.name}>
        <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">{feature.name}</h3><span className="text-xs text-[#ffcb36]">{feature.status}</span></div>
        <dl className="mt-3 space-y-2 text-sm text-[#b6bec9]">
          <div><dt className="font-semibold text-white">Completed</dt><dd>{feature.completed}</dd></div>
          <div><dt className="font-semibold text-white">Acceptance</dt><dd>{feature.acceptance}</dd></div>
          <div><dt className="font-semibold text-white">Verification evidence</dt><dd>{feature.evidence}</dd></div>
          <div><dt className="font-semibold text-white">Remaining and limitations</dt><dd>{feature.remaining}</dd></div>
        </dl>
      </article>)}
    </div>
    <h3 className="mt-6 font-semibold">Future development</h3>
    <div className="mt-3 grid gap-3 md:grid-cols-2">
      {future.map(([title,description])=><article key={title} className="rounded-lg border border-white/10 p-4"><h4 className="font-semibold">{title}</h4><p className="mt-2 text-sm text-[#b6bec9]">{description}</p></article>)}
    </div>
  </section>;
}
