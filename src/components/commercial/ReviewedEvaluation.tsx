"use client";

import { useCallback, useEffect, useState } from "react";
import type { reviewedHistory } from "@/lib/commercial/reviewed-eval";
type History = ReturnType<typeof reviewedHistory>;
type Request = (path:string,body?:unknown,headers?:Record<string,string>)=>Promise<any>;
const exampleManifest=JSON.stringify({version:"golden-v1",cases:[{caseId:"security-001",category:"security",critical:true,caseDigest:"<sha256-of-reviewed-synthetic-case>"}]},null,2);
const exampleRatings=JSON.stringify({baseline:"provider/model@baseline",candidate:"provider/model@candidate",judge:"provider/judge@version",ratings:[{caseId:"security-001",baseline:{humanPass:true,judgePass:true},candidate:{humanPass:true,judgePass:true}}]},null,2);
const percent=(n:number|null)=>n===null?"Unknown":(n*100).toFixed(1)+"%";

export function ReviewedEvaluation({project,request}:{project:string;request:Request}) {
  // Isolate project state when switching projects. Inputs must never leak into a different project.
  return <ReviewWorkspace key={project} project={project} request={request}/>;
}
function ReviewWorkspace({project,request}:{project:string;request:Request}) {
  const [history,setHistory]=useState<History|null>(null);
  const [manifest,setManifest]=useState("");
  const [ratings,setRatings]=useState("");
  const [selected,setSelected]=useState("");
  const [reviewed,setReviewed]=useState(false);
  const [reviewedRating,setReviewedRating]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [revision,setRevision]=useState(0);
  const refresh=useCallback(()=>setRevision(v=>v+1),[]);
  useEffect(()=>{
    let active=true;
    request("reviewed-evaluations?"+new URLSearchParams({project})).then((result:History)=>{
      if(active){setHistory(result);setSelected(old=>result.datasets.some(d=>d.id===old)?old:result.datasets[0]?.id??"");}
    }).catch(err=>{if(active)setError(err.message);});
    return ()=>{active=false;};
  },[project,request,revision]);
  async function submit(kind:"reviewed-dataset"|"reviewed-comparison"){
    setBusy(true);setError("");setMessage("");
    try{
      const payload=JSON.parse(kind==="reviewed-dataset"?manifest:ratings);
      if(!payload||typeof payload!=="object"||Array.isArray(payload))throw Error("Enter a JSON object.");
      const result=await request(kind,kind==="reviewed-dataset"
        ?{...payload,projectId:project,reviewed,syntheticOrSanitized:reviewed}
        :{...payload,projectId:project,datasetId:selected,reviewed:reviewedRating});
      if(kind==="reviewed-dataset"){setManifest("");setReviewed(false);setSelected(result.id);setMessage("Immutable reviewed dataset saved.");}
      else{setRatings("");setReviewedRating(false);setMessage("Comparison recorded. No model settings were changed.");}
      refresh();
    }catch(err){setError((err as Error).message);}
    finally{setBusy(false);}
  }
  const chosen=history?.datasets.find(d=>d.id===selected);
  return <details className="cq-options">
    <summary>Reviewed golden datasets &amp; model promotion evidence</summary>
    <p className="cq-muted">Use case IDs and SHA-256 digests of reviewed synthetic or sanitized cases. Keep case content and model outputs in an approved evidence store. No provider calls are made here. Human labels are operator-attested, not independently verified. PASS is evidence only, never automatic promotion.</p>
    {error&&<p role="alert" className="cq-error">{error}</p>}
    {message&&<p role="status">{message}</p>}
    <details className="cq-test cq-form"><summary>Create an immutable reviewed dataset</summary>
      <label className="cq-field">Golden case manifest (JSON)<textarea rows={7} value={manifest} placeholder={exampleManifest} onChange={e=>{setManifest(e.target.value);setReviewed(false);}}/></label>
      <label className="cq-check"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> I reviewed every case and confirm it is synthetic or sanitized.</label>
      <div className="cq-toolbar"><button type="button" className="cq-button secondary" onClick={()=>{setManifest(exampleManifest);setReviewed(false);}}>Load example</button>
      <button type="button" className="cq-button" disabled={!reviewed||!manifest.trim()||busy} onClick={()=>submit("reviewed-dataset")}>Save reviewed dataset</button></div>
      <p className="cq-muted">At least 20 unique cases and critical security/tool-policy coverage are required for promotion evidence. Replace example digests with actual SHA-256 values; never include secrets or raw documents.</p>
    </details>
    {history&&history.datasets.length>0?<details className="cq-test cq-form" open><summary>Record paired review &amp; judge calibration</summary>
      <label className="cq-field">Dataset version<select value={selected} onChange={e=>{setSelected(e.target.value);setRatings("");setReviewedRating(false);}}>
        {history.datasets.map(d=><option key={d.id} value={d.id}>{d.version} · {d.cases.length} cases</option>)}</select></label>
      {chosen&&<p className="cq-muted cq-wrap">Manifest SHA-256: {chosen.digest}</p>}
      <label className="cq-field">Baseline, candidate, judge versions and paired ratings (JSON)<textarea rows={8} value={ratings} placeholder={exampleRatings} onChange={e=>{setRatings(e.target.value);setReviewedRating(false);}}/></label>
      <label className="cq-check"><input type="checkbox" checked={reviewedRating} onChange={e=>setReviewedRating(e.target.checked)}/> I reviewed the baseline and candidate outputs against the exact same cases and recorded independent human verdicts.</label>
      <div className="cq-toolbar"><button type="button" className="cq-button secondary" onClick={()=>{setRatings(exampleRatings);setReviewedRating(false);}}>Load example</button>
      <button className="cq-button" type="button" disabled={!chosen||!reviewedRating||!ratings.trim()||busy} onClick={()=>submit("reviewed-comparison")}>Calculate evidence</button></div>
    </details>:<p className="cq-muted">No reviewed datasets yet.</p>}
    {history?.comparisons.map(c=><details className="cq-test cq-form" key={c.id}>
      <summary><strong>{c.candidate}</strong><span className="cq-status" data-state={c.evidence.status}>{c.evidence.status}</span></summary>
      <p className="cq-muted cq-wrap">Baseline: {c.baseline} · Judge: {c.judge} · {new Date(c.created).toLocaleString()}</p>
      <div className="cq-metrics"><div><small>Human candidate pass</small><strong>{percent(c.evidence.metrics.candidatePassRate)}</strong></div>
        <div><small>Judge agreement</small><strong>{percent(c.evidence.metrics.judgeAccuracy)}</strong></div>
        <div><small>Judge false accepts</small><strong>{percent(c.evidence.metrics.falseAcceptRate)}</strong></div></div>
      <p>{c.evidence.metrics.caseCount} cases · {c.evidence.metrics.regressions} regressions · {c.evidence.metrics.criticalFailures} critical candidate failures</p>
      {c.evidence.reasons.map(reason=><p key={reason}>{reason}</p>)}
      <div className="cq-row"><span>Judge TP / TN / FP / FN</span><strong>{Object.values(c.evidence.metrics.confusion).join(" / ")}</strong></div>
      <p className="cq-muted">Evidence policy {c.evidence.policy.version}; no model change was performed.</p>
    </details>)}
    <button type="button" className="cq-button secondary" onClick={refresh}>Refresh reviewed evidence</button>
  </details>;
}
