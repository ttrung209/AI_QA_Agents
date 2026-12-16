"use client";

import { useState } from "react";
import { ShieldCheck, Loader2 } from "lucide-react";
import type { TestCase } from "@/types/qa";

interface AdvancedResult {
  metrics: { score: number; casePasses: number; caseTotal: number; tracePasses: number; traceTotal: number; securityFindings: number; approvalRequired: boolean };
  findings: string[];
  securityFindings: string[];
  releaseReady: boolean;
}

export function AdvancedQuality({ cases }: { cases: TestCase[] }) {
  const [result, setResult] = useState<AdvancedResult | null>(null);
  const [running, setRunning] = useState(false);
  async function run() {
    setRunning(true);
    const response = await fetch("/api/evals/advanced", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cases,
        traces: cases.map((testCase) => ({ tool: "playwright", expectedTool: "playwright", approved: true, args: { testCaseId: testCase.id } })),
      }),
    });
    setResult(await response.json());
    setRunning(false);
  }
  return <section className="bn-card p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold text-[#EAECEF]">Advanced quality gate</h2><p className="mt-1 text-sm text-[#9ba5b1]">Grade executable cases, tool traces, red-team signals and approval requirements before release.</p></div><button type="button" onClick={run} disabled={running || !cases.length} className="bn-btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm"><ShieldCheck size={16} />{running ? <><Loader2 size={15} className="animate-spin" />Evaluating…</> : "Run quality gate"}</button></div>{result && <div className="mt-5 space-y-3"><div className="grid gap-2 text-sm sm:grid-cols-4"><span className="text-[#0ECB81]">Score {result.metrics.score}%</span><span className="text-[#cbd2da]">Cases {result.metrics.casePasses}/{result.metrics.caseTotal}</span><span className="text-[#cbd2da]">Traces {result.metrics.tracePasses}/{result.metrics.traceTotal}</span><span className={result.releaseReady ? "text-[#0ECB81]" : "text-[#F6465D]"}>{result.releaseReady ? "Release ready" : "Release blocked"}</span></div>{[...result.findings, ...result.securityFindings].map((finding) => <div key={finding} className="rounded-lg border border-[#F6465D]/25 bg-[#F6465D]/5 p-3 text-sm text-[#cbd2da]">{finding}</div>)}{result.metrics.approvalRequired && <div className="rounded-lg border border-[#ffcb36]/25 bg-[#ffcb36]/5 p-3 text-sm text-[#cbd2da]">Human approval is required for side-effect cases.</div>}</div>}</section>;
}
