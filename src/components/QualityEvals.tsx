"use client";

import { useState } from "react";
import { FlaskConical, Loader2 } from "lucide-react";
import type { TestCase } from "@/types/qa";

export function QualityEvals({ cases }: { cases: TestCase[] }) {
  const [result, setResult] = useState<{ score: number; total: number; passed: number; findings: string[]; securityFindings: string[] } | null>(null);
  const [running, setRunning] = useState(false);
  async function runEval() {
    setRunning(true);
    const response = await fetch("/api/evals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cases }) });
    setResult(await response.json());
    setRunning(false);
  }
  return <section className="bn-card p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold text-[#EAECEF]">Quality evals</h2><p className="mt-1 text-sm text-[#9ba5b1]">Check cases for executable steps, expected results, duplicates and basic AI-security risk signals.</p></div><button type="button" onClick={runEval} disabled={running || !cases.length} className="bn-btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm"><FlaskConical size={16} />{running ? <><Loader2 size={15} className="animate-spin" />Running…</> : "Run eval"}</button></div>{!cases.length && <p className="mt-4 text-sm text-[#848E9C]">Generate test cases first.</p>}{result && <div className="mt-5 space-y-3"><div className="flex gap-6 text-sm"><span className="text-[#0ECB81]">Score {result.score}%</span><span className="text-[#cbd2da]">{result.passed}/{result.total} cases passed</span></div>{[...result.findings, ...result.securityFindings].map((finding) => <div key={finding} className="rounded-lg border border-[#ffcb36]/25 bg-[#ffcb36]/5 p-3 text-sm text-[#cbd2da]">{finding}</div>)}{!result.findings.length && !result.securityFindings.length && <p className="text-sm text-[#0ECB81]">No issues found by the current baseline eval.</p>}</div>}</section>;
}
