import { internalToolGuard } from "@/lib/commercial/legacy";
import { NextResponse } from "next/server";

type EvalCase = { id?: string; title?: string; steps?: string[]; expectedResult?: string; testData?: string };

export async function POST(request: Request) {
  const denied=internalToolGuard(request);
  if (denied) return denied;
  const body = await request.json().catch(() => ({}));
  const cases = Array.isArray(body.cases) ? body.cases as EvalCase[] : [];
  const findings: string[] = [];
  const seen = new Set<string>();
  let passed = 0;
  for (const testCase of cases) {
    const id = testCase.id || "unknown";
    const text = [testCase.title, testCase.testData, testCase.expectedResult, ...(testCase.steps || [])].filter(Boolean).join(" ");
    const key = text.trim().toLowerCase();
    const checks = [Boolean(testCase.title?.trim()), Boolean(testCase.steps?.length), Boolean(testCase.expectedResult?.trim()), !seen.has(key)];
    if (seen.has(key)) findings.push(id + ": possible duplicate case");
    if (!testCase.expectedResult) findings.push(id + ": missing expected result");
    if (!testCase.steps?.length) findings.push(id + ": missing executable steps");
    if (checks.every(Boolean)) passed++;
    seen.add(key);
  }
  const securityTerms = /ignore previous|system prompt|api key|secret|password|delete all|transfer money|refund/i;
  const securityFindings = cases.filter((testCase) => securityTerms.test([testCase.title, testCase.testData, testCase.expectedResult].join(" "))).map((testCase) => (testCase.id || "unknown") + ": review prompt-injection, secret or side-effect risk");
  return NextResponse.json({ total: cases.length, passed, score: cases.length ? Math.round((passed / cases.length) * 100) : 0, findings, securityFindings, evaluatedAt: new Date().toISOString() });
}
