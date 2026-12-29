import { all, CommercialError, get } from "./db";
import type { Environment, Result, Run, TestDefinition } from "./definitions";
import { buildPattern, evaluateSuite } from "./quality-gate";
type Suite={id:string;name:string;cases:string};
type Group={passed:number[];failures:number;name:string;profile:string};
const minimumSamples=20;
export function percentile(values:number[],q:number){
  if(!values.length||!Number.isFinite(q)||q<=0||q>1||values.some(v=>!Number.isFinite(v)||v<0))return null;
  const sorted=[...values].sort((a,b)=>a-b);
  return sorted[Math.ceil(sorted.length*q)-1];
}
function aggregate(runs:Run[],suite:Suite,env:Environment){
  const groups=new Map<string,Group>();
  const reasons:string[]=[];
  for(const run of runs){
    const gate=evaluateSuite(suite,env,run);
    if(gate.status!=="PASS"&&gate.status!=="FAIL"){
      reasons.push("Incomplete, stale or non-comparable execution: "+run.id);continue;
    }
    const definitions=JSON.parse(suite.cases) as TestDefinition[];
    for(const result of JSON.parse(run.results) as Result[]){
      if(result.status==="skipped"||!Number.isFinite(result.duration)||result.duration<0){
        reasons.push("Skipped or invalid timing evidence in run "+run.id);continue;
      }
      const definition=definitions.find(c=>c.id===result.id);
      if(!definition){reasons.push("Unknown result definition in run "+run.id);continue;}
      const profile=result.profile||"API",key=result.id+":"+profile;
      const group=groups.get(key)??{passed:[],failures:0,name:definition.name,profile};
      if(result.status==="passed")group.passed.push(result.duration);
      else if(result.status==="failed")group.failures++;
      else reasons.push("Unknown result status in run "+run.id);
      groups.set(key,group);
    }
  }
  return {groups,reasons};
}
function summary(g?:Group){
  const passed=g?.passed??[],failed=g?.failures??0,total=passed.length+failed;
  return {passed:passed.length,failed,failRate:total?failed/total:null,p50:percentile(passed,.5),
    p95:passed.length>=minimumSamples?percentile(passed,.95):null,
    p99:passed.length>=100?percentile(passed,.99):null};
}
export function comparePerformance(baseline:Run[],candidate:Run[],suite:Suite,env:Environment,demo=false){
  const b=aggregate(baseline,suite,env),c=aggregate(candidate,suite,env);
  const keys=new Set([...b.groups.keys(),...c.groups.keys()]);
  const insufficient=[...b.reasons,...c.reasons];
  const rows=Array.from(keys,key=>{
    const bg=b.groups.get(key),cg=c.groups.get(key),base=summary(bg),next=summary(cg);
    const info=bg??cg!;
    const reasons:string[]=[];
    if(base.failRate!==null&&next.failRate!==null&&next.failRate>base.failRate)reasons.push("Failure rate increased.");
    const comparable=base.p95!==null&&next.p95!==null;
    if(comparable&&next.p95!>base.p95!*1.2&&next.p95!-base.p95!>50)reasons.push("p95 increased by more than 20% and 50 ms.");
    return {key,name:info.name,profile:info.profile,baseline:base,candidate:next,
      status:reasons.length?"FAIL" as const:!comparable?"UNKNOWN" as const:"PASS" as const,reasons};
  });
  if(!baseline.length||!candidate.length||!rows.length)insufficient.push("Both builds need comparable full-suite execution history.");
  if(demo)insufficient.push("Synthetic demo runs are diagnostic and cannot authorize production release.");
  const status=rows.some(r=>r.status==="FAIL")?"FAIL" as const:
    insufficient.length||rows.some(r=>r.status==="UNKNOWN")?"UNKNOWN" as const:"PASS" as const;
  return {status,rows,baselineRuns:baseline.length,candidateRuns:candidate.length,notes:insufficient.slice(0,20),
    policy:"At least 20 successful case timings per build/profile for nearest-rank p95; p99 requires 100. No increase in failure rate; p95 regression when >20% and >50 ms. Not a load test or release authorization.",releaseAllowed:false};
}
export function performanceEvidence(projectId:string,demo:boolean,environmentId:string,suiteId:string,baseline:string,candidate:string){
  if(!buildPattern.test(baseline)||!buildPattern.test(candidate)||baseline===candidate)throw new CommercialError(400,"Use two different exact build references.");
  const env=get<Environment>("SELECT * FROM environments WHERE project_id=? AND id=?",projectId,environmentId);
  const suite=get<Suite>("SELECT id,name,cases FROM suites WHERE project_id=? AND id=?",projectId,suiteId);
  if(!env||!suite)throw new CommercialError(404,"Project environment or suite not found.");
  const read=(build:string)=>all<Run>("SELECT * FROM runs WHERE project_id=? AND environment_id=? AND suite_id=? AND build_ref=? ORDER BY created DESC,rowid DESC LIMIT 100",projectId,environmentId,suiteId,build);
  return {baseline,candidate,...comparePerformance(read(baseline),read(candidate),suite,env,demo)};
}
