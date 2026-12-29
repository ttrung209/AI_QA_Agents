import { all, get, CommercialError } from "./db";
import type { Project } from "./project";
import type { Environment, Result, Run, RunSnapshot, TestDefinition } from "./definitions";

type Suite = {id:string; name:string; cases:string};
export type GateStatus = "PASS" | "FAIL" | "BLOCKED" | "UNKNOWN";
type GateCheck = {label:string; status:GateStatus; detail:string};
export const buildPattern = /^[A-Za-z0-9][A-Za-z0-9._/:@-]{0,127}$/;

function sameCases(a: TestDefinition[], b: TestDefinition[]) {
  // Case order matters for stateful workflows. Compare full approved definitions.
  return JSON.stringify(a) === JSON.stringify(b);
}
function expectedKeys(snapshot: RunSnapshot) {
  return snapshot.cases.flatMap(test => test.kind === "web"
    ? ["desktop","mobile"].map(profile=>test.id + ":" + profile)
    : [test.id + ":"]);
}

export function evaluateSuite(suite: Suite, env: Environment, run?: Run): GateCheck {
  const approved = (JSON.parse(suite.cases) as TestDefinition[]).filter(test=>test.approved);
  if (!approved.length) return {label:suite.name,status:"UNKNOWN",detail:"No approved tests in required suite."};
  if (!run) return {label:suite.name,status:"UNKNOWN",detail:"No execution for this build and environment."};
  if (!["Passed","Failed"].includes(run.status)) return {label:suite.name,status:"BLOCKED",detail:"Latest execution: "+run.status};
  const snapshot = JSON.parse(run.snapshot) as RunSnapshot;
  if (!sameCases(approved,snapshot.cases) || JSON.stringify(snapshot.environment)!==JSON.stringify(env)) {
    return {label:suite.name,status:"UNKNOWN",detail:"Suite or environment changed, or only a subset was executed."};
  }
  const results = JSON.parse(run.results) as Result[];
  const expected = expectedKeys(snapshot);
  const byKey = new Map(results.map(result=>[result.id+":"+(result.profile||""),result]));
  if (results.length!==expected.length || byKey.size!==expected.length || expected.some(key=>!byKey.has(key))) {
    return {label:suite.name,status:"UNKNOWN",detail:"Required case/profile evidence is incomplete."};
  }
  if (results.some(result=>result.status==="failed")) return {label:suite.name,status:"FAIL",detail:"One or more required checks failed."};
  if (results.some(result=>result.status!=="passed") || run.status!=="Passed") return {label:suite.name,status:"BLOCKED",detail:"Skipped or incomplete checks cannot pass a release gate."};
  return {label:suite.name,status:"PASS",detail:expected.length+" required checks passed."};
}

export function releaseGate(project: Project, envId: string, buildRef: string, requiredSuiteIds: string[]) {
  const env = get<Environment>("SELECT * FROM environments WHERE project_id=? AND id=?",project.id,envId);
  if (!env || !buildPattern.test(buildRef)) throw new CommercialError(400,"Select an environment and a valid build reference.");
  const suites = all<Suite>("SELECT id,name,cases FROM suites WHERE project_id=? ORDER BY name",project.id);
  const required = [...new Set(requiredSuiteIds)];
  if (!required.length || suites.filter(suite=>required.includes(suite.id)).length!==required.length) throw new CommercialError(400,"Select at least one required project suite.");
  const checks = suites.filter(suite=>required.includes(suite.id)).map(suite=>{
    const run=get<Run>("SELECT * FROM runs WHERE project_id=? AND environment_id=? AND suite_id=? AND build_ref=? ORDER BY created DESC,rowid DESC LIMIT 1",project.id,envId,suite.id,buildRef);
    return {...evaluateSuite(suite,env,run),runId:run?.id};
  });
  const defects = get<{count:number}>(`SELECT COUNT(*) count FROM defects d JOIN runs r ON r.id=d.run_id
    WHERE d.project_id=? AND r.environment_id=? AND d.approved=1 AND d.status='open' AND d.severity IN ('critical','high')`,project.id,envId)?.count ?? 0;
  const status:GateStatus = defects || checks.some(check=>check.status==="FAIL") ? "FAIL" :
    checks.some(check=>check.status==="BLOCKED") ? "BLOCKED" : checks.some(check=>check.status==="UNKNOWN") ? "UNKNOWN" : "PASS";
  return {status,buildRef,environment:env.name,checks,openHighSeverityDefects:defects,demo:Boolean(project.demo),
    releaseAllowed:status==="PASS" && !project.demo, policy:"All approved cases in selected suites, desktop + mobile for browser, no skipped checks, no open high/critical defects in environment."};
}
