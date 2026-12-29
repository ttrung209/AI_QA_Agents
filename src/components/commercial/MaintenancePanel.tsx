"use client";
import { useState } from "react";
import type { FailureEvidence } from "@/lib/commercial/failure-intelligence";
import type { proposeLocator } from "@/lib/commercial/maintenance";
type Request=(path:string,body?:unknown)=>Promise<any>;
export function MaintenancePanel({project,failures,request}:{project:string;failures:FailureEvidence[];request:Request}){
  const options=failures.filter(item=>item.profile==="desktop"||item.profile==="mobile");
  const [chosen,setChosen]=useState("");
  const [step,setStep]=useState("1");
  const [digest,setDigest]=useState("");
  const [elements,setElements]=useState("");
  const [reviewed,setReviewed]=useState(false);
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState<ReturnType<typeof proposeLocator>|null>(null);
  const [error,setError]=useState("");
  const key=(e:FailureEvidence)=>e.runId+":"+e.caseId+":"+e.profile;
  const selected=options.find(e=>key(e)===chosen);
  function reset(){setReviewed(false);setResult(null);}
  async function propose(){
    if(!selected)return;
    setBusy(true);setError("");setResult(null);
    try{const parsed=JSON.parse(elements);
      setResult(await request("locator-maintenance",{projectId:project,runId:selected.runId,caseId:selected.caseId,profile:selected.profile,
        step:Number(step),snapshotDigest:digest,elements:parsed,reviewed}));
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  if(!options.length)return null;
  return <section className="cq-panel">
    <h2>Review-only locator maintenance</h2>
    <p className="cq-muted">Failed run → inspect the actual failed step → review a sanitized accessibility excerpt → propose a like-for-like assertion locator → human review and staging rerun. No test is automatically changed or rerun.</p>
    <details className="cq-options">
      <summary>Prepare maintenance evidence</summary>
      <div className="cq-form">
        <label className="cq-field">Failed browser test<select value={chosen} onChange={e=>{setChosen(e.target.value);reset();}}><option value="">Select failed case and profile</option>
        {options.slice(0,100).map(e=><option key={key(e)} value={key(e)}>{e.name} · {e.profile} · {new Date(e.created).toLocaleDateString()}</option>)}</select></label>
        <label className="cq-field">Reviewed failed step number<input type="number" min={1} max={35} value={step} onChange={e=>{setStep(e.target.value);reset();}}/></label>
        <label className="cq-field">SHA-256 of reviewed accessibility excerpt<input value={digest} maxLength={64} onChange={e=>{setDigest(e.target.value);reset();}}/></label>
        <label className="cq-field">Observed accessible elements (JSON)<textarea className="cq-code" rows={5} maxLength={30000} value={elements} placeholder={'[{"role":"heading","name":"Catalog!","visible":true}]'} onChange={e=>{setElements(e.target.value);reset();}}/></label>
        <label className="cq-check"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> I verified the actual failing assertion step, matching route and profile, expected behavior and sanitized observed elements.</label>
        <button type="button" className="cq-button" disabled={!selected||!reviewed||busy||!elements.trim()||!(/^[a-f0-9]{64}$/.test(digest))} onClick={propose}>Prepare review proposal</button>
      </div>
    </details>
    {error&&<p role="alert" className="cq-error">{error}</p>}
    {result&&<div className="cq-insight">
      <strong>{result.status==="REVIEW_REQUIRED"?"Review required":"Abstain"}</strong><p>{result.message}</p>
      {result.proposal&&<pre className="cq-code">{JSON.stringify(result.proposal,null,2)}</pre>}
      <p className="cq-muted cq-wrap">Original test digest: {result.evidence.definitionDigest}</p>
    </div>}
  </section>;
}
