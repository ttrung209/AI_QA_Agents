import { all, get, write, transaction, id, CommercialError } from "./db";
import { hash } from "./traceability";
import type { Result, Run, RunSnapshot } from "./definitions";

export type FailureEvidence = {runId:string; caseId:string; profile:string; name:string; checks:string[]; created:number};
export type FailureGroup = {fingerprint:string; title:string; classification:string; hypothesis:string; evidence:FailureEvidence[]; defectId?:string};

/** Correlate exact test identity and failed checks. Cross-channel correlation is only
 * asserted for the predefined synthetic fixture; other correlations need QA review. */
export function groupFailures(runs: Run[]): FailureGroup[] {
  const groups = new Map<string,FailureGroup>();
  for (const run of runs) {
    if (run.status!=="Failed") continue;
    const snapshot = JSON.parse(run.snapshot) as RunSnapshot;
    for (const result of JSON.parse(run.results) as Result[]) {
      if (result.status!=="failed") continue;
      const checks = result.assertions.filter(check=>!check.passed).map(check=>check.label).sort();
      const definition = snapshot.cases.find(test=>test.id===result.id);
      if (!definition) continue;
      const inventory = Boolean(run.demo) && (result.id==="api-stock" || result.id==="web-availability");
      const fingerprint = hash(JSON.stringify([run.environment_id, inventory ? "demo-inventory" : [snapshot.environment,result.id,definition,checks.length?checks:["no assertion evidence"]]]));
      const group = groups.get(fingerprint) ?? { fingerprint,
        title:inventory ? "Invalid inventory data" : result.name,
        classification:inventory ? "application defect" : "unknown",
        hypothesis:inventory ? "The inventory business rule is violated in the synthetic fixture. Verify the underlying data validation." :
          checks.length ? "Repeated failure of the same test definition and check. Review the assertion and application evidence before determining root cause." :
            "No failed assertion was recorded; inspect execution evidence before classifying.", evidence:[] };
      group.evidence.push({runId:run.id,caseId:result.id,profile:result.profile??"",name:result.name,checks,created:run.created});
      groups.set(fingerprint,group);
    }
  }
  return [...groups.values()].sort((a,b)=>b.evidence.length-a.evidence.length);
}

export function failureGroups(projectId:string) {
  const runs=all<Run>("SELECT * FROM runs WHERE project_id=? AND status='Failed' ORDER BY created DESC LIMIT 50",projectId);
  const linked=all<{fingerprint:string;defect_id:string}>("SELECT fingerprint,defect_id FROM correlated_defects WHERE project_id=?",projectId);
  return groupFailures(runs).map(group=>({...group,defectId:linked.find(item=>item.fingerprint===group.fingerprint)?.defect_id}));
}

export function draftCorrelatedDefect(projectId:string,fingerprint:string) {
  return transaction(()=>{
    const group = failureGroups(projectId).find(item=>item.fingerprint===fingerprint);
    if (!group?.evidence.length) throw new CommercialError(404,"No matching failure evidence.");
    const first = group.evidence[0];
    const existing = group.defectId ?? get<{id:string}>("SELECT id FROM defects WHERE project_id=? AND run_id=? AND case_id=?",projectId,first.runId,first.caseId)?.id;
    const defectId = existing ?? id();
    if (!existing) write("INSERT INTO defects VALUES (?,?,?,?,?,'medium',?,0,'open')",defectId,projectId,first.runId,first.caseId,group.title,group.classification);
    write("INSERT OR IGNORE INTO correlated_defects VALUES (?,?,?)",projectId,fingerprint,defectId);
    for (const item of group.evidence) write("INSERT OR IGNORE INTO defect_evidence VALUES (?,?,?,?)",defectId,item.runId,item.caseId,item.profile);
    return defectId;
  });
}

export function flakyCandidates(runs: Run[]) {
  const groups = new Map<string,{name:string;profile:string;pass:number;fail:number}>();
  for (const run of runs) {
    if (!["Passed","Failed"].includes(run.status)) continue;
    const snapshot=JSON.parse(run.snapshot) as RunSnapshot;
    for (const result of JSON.parse(run.results) as Result[]) {
      if (result.status==="skipped") continue;
      const definition=snapshot.cases.find(test=>test.id===result.id);
      if (!definition) continue;
      const key=hash(JSON.stringify([snapshot.environment,run.build_ref||"unversioned",definition,result.profile]));
      const group=groups.get(key) ?? {name:result.name,profile:result.profile||"API",pass:0,fail:0};
      if (result.status==="passed") group.pass++; else group.fail++;
      groups.set(key,group);
    }
  }
  return [...groups.values()].filter(group=>group.pass+group.fail>=5 && group.pass>0 && group.fail>0)
    .map(group=>({...group, failureRate:Math.round(group.fail*100/(group.pass+group.fail))}));
}
