"use client";
import {useState} from "react";
import type {performanceEvidence} from "@/lib/commercial/performance-evidence";
type Entry={id:string;name:string};
type Request=(path:string,body?:unknown)=>Promise<any>;
const ms=(value:number|null)=>value===null?"—":value+" ms";
export function PerformancePanel({project,request,environments,suites}:{project:string;request:Request;environments:Entry[];suites:Entry[]}){
  const [environment,setEnvironment]=useState("");
  const [suite,setSuite]=useState("");
  const [baseline,setBaseline]=useState("");
  const [candidate,setCandidate]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [data,setData]=useState<ReturnType<typeof performanceEvidence>|null>(null);
  const reset=()=>setData(null);
  async function compare(){
    setBusy(true);setError("");setData(null);
    try{setData(await request("performance-evidence?"+new URLSearchParams({project,environment,suite,baseline,candidate})));}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <section className="cq-panel"><h2>Performance regression evidence</h2>
    <p className="cq-muted">Compare historical case durations for the same current suite, environment and browser profile across two exact build references (up to 100 recent executions per build). This is not request latency, throughput or a load test.</p>
    <details className="cq-options"><summary>Compare build timings</summary>
      <div className="cq-form">
        <div className="cq-fields">
          <label className="cq-field">Performance environment<select value={environment} onChange={e=>{setEnvironment(e.target.value);reset();}}><option value="">Select environment</option>{environments.map(e=><option value={e.id} key={e.id}>{e.name}</option>)}</select></label>
          <label className="cq-field">Performance suite<select value={suite} onChange={e=>{setSuite(e.target.value);reset();}}><option value="">Select suite</option>{suites.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select></label>
          <label className="cq-field">Baseline build<input value={baseline} maxLength={128} onChange={e=>{setBaseline(e.target.value);reset();}}/></label>
          <label className="cq-field">Candidate build<input value={candidate} maxLength={128} onChange={e=>{setCandidate(e.target.value);reset();}}/></label>
        </div>
        <button type="button" className="cq-button" disabled={busy||!environment||!suite||!baseline||!candidate||baseline===candidate} onClick={compare}>Compare performance</button>
      </div>
    </details>
    {error&&<p role="alert" className="cq-error">{error}</p>}
    {data&&<div className="cq-insight"><div className="cq-row"><strong>{data.status}</strong><span>{data.baselineRuns} baseline · {data.candidateRuns} candidate runs</span></div>
      <p className="cq-muted">{data.policy}</p>
      {data.notes.map((note,i)=><p className="cq-muted cq-wrap" key={i}>{note}</p>)}
      {data.rows.map(r=><details className="cq-test" key={r.key}><summary><strong>{r.name} · {r.profile}</strong><span className="cq-status" data-state={r.status}>{r.status}</span></summary>
        <div className="cq-row"><span>p50 baseline → candidate</span><strong>{ms(r.baseline.p50)} → {ms(r.candidate.p50)}</strong></div>
        <div className="cq-row"><span>p95 baseline → candidate</span><strong>{ms(r.baseline.p95)} → {ms(r.candidate.p95)}</strong></div>
        <div className="cq-row"><span>p99 baseline → candidate</span><strong>{ms(r.baseline.p99)} → {ms(r.candidate.p99)}</strong></div>
        <div className="cq-row"><span>Successful / failed samples</span><strong>{r.baseline.passed}/{r.baseline.failed} → {r.candidate.passed}/{r.candidate.failed}</strong></div>
        {r.reasons.map(reason=><p key={reason}>{reason}</p>)}
      </details>)}
    </div>}
  </section>;
}
