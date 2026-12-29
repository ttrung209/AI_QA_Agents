"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Activity, ArrowRight, CheckCircle2, CircleAlert, GitCommitHorizontal, ShieldCheck } from "lucide-react";
import { MaintenancePanel } from "./MaintenancePanel";
import { ReviewedEvaluation } from "./ReviewedEvaluation";
import type { FailureGroup } from "@/lib/commercial/failure-intelligence";
import type { releaseGate } from "@/lib/commercial/quality-gate";
import type { traceability } from "@/lib/commercial/traceability";

type Request = (path:string,body?:unknown,headers?:Record<string,string>)=>Promise<any>;
type Entry = {id:string;name:string};
function Section({title,children,icon}:{title:string;children:ReactNode;icon?:ReactNode}) {
  return <section className="cq-panel"><div className="cq-section-title">{icon}<h2>{title}</h2></div>{children}</section>;
}
function useProjectData<T>(request:Request,path:string,project:string) {
  const [data,setData]=useState<T|null>(null);
  const [error,setError]=useState("");
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let active=true;
    setError("");
    request(path+"?"+new URLSearchParams({project})).then(value=>{if(active)setData(value);}).catch(err=>{if(active)setError(err.message);});
    return ()=>{active=false;};
  },[request,path,project,revision]);
  const refresh=useCallback(()=>setRevision(previous=>previous+1),[]);
  return {data,error,refresh};
}

export function CoveragePanel({project,request}:{project:string;request:Request}) {
  const {data,error,refresh}=useProjectData<ReturnType<typeof traceability>>(request,"traceability",project);
  return <Section title="Requirement traceability" icon={<GitCommitHorizontal size={18}/>}>
    {error && <p role="alert" className="cq-error">{error}</p>}
    {!data ? <p className="cq-muted">Loading coverage…</p> : <>
      <div className="cq-metrics"><div><small>Linked &amp; approved</small><strong>{data.approvedLinked}/{data.requirements.length}</strong></div>
        <div><small>Outdated source links</small><strong>{data.staleCases}</strong></div><div><small>Saved revisions</small><strong>{data.revisions.length}</strong></div></div>
      <progress className="cq-progress" max={Math.max(1,data.requirements.length)} value={data.approvedLinked} aria-label="Approved requirement links"/>
      <p className="cq-muted">Links are exact-source evidence for the current revision, not proof of complete semantic or execution coverage. Save requirements in separate paragraphs to track them individually.</p>
      {!data.requirements.length && <p>No requirements saved yet.</p>}
      {data.requirements.map(req=><details className="cq-test" key={req.id}><summary><strong>{req.id}</strong><span className="cq-status" data-state={req.covered?"PASS":"UNKNOWN"}>{req.covered?"Linked":"Gap"}</span></summary>
        <p className="cq-wrap">{req.text}</p>
        {req.links.map(link=><div className="cq-row" key={link.suiteId+link.id}><span>{link.name} · {link.suiteName}</span><span>{link.approved?"Approved":"Draft"}</span></div>)}
      </details>)}
      <details className="cq-options"><summary>Revision history</summary>{data.revisions.map(rev=><div className="cq-row" key={rev.digest}><code>{rev.digest.slice(0,12)}</code><span>{new Date(rev.created).toLocaleString()}</span></div>)}</details>
      <button type="button" className="cq-button secondary" onClick={refresh}>Refresh coverage</button>
    </>}
  </Section>;
}

type RCA = {classification:string;hypothesis:string;nextChecks:string[];references:number[];provider:string;model:string;evidence:{ref:number;name:string;profile:string;checks:string[]}[]};
export function FailurePanel({project,request,onRun,onDefect}:{project:string;request:Request;onRun:(id:string)=>void;onDefect:()=>void}) {
  const {data,error,refresh}=useProjectData<{groups:FailureGroup[];flaky:{name:string;profile:string;pass:number;fail:number;failureRate:number}[]}>(request,"failure-intelligence",project);
  const [busy,setBusy]=useState("");
  const [feedback,setFeedback]=useState("");
  const [rca,setRca]=useState<Record<string,RCA>>({});
  async function action(group:FailureGroup,kind:"correlated-defect"|"failure-rca") {
    setBusy(group.fingerprint);setFeedback("");
    try {
      const result=await request(kind,{projectId:project,fingerprint:group.fingerprint});
      if(kind==="failure-rca")setRca(old=>({...old,[group.fingerprint]:result}));
      else {refresh();setFeedback("Defect draft linked to evidence. Review before approval.");onDefect();}
    } catch(err){setFeedback((err as Error).message);}
    finally{setBusy("");}
  }
  return <>
    <Section title="Failure intelligence" icon={<CircleAlert size={18}/>}>
      <div className="cq-toolbar"><p className="cq-muted">Evidence-based correlation across recent failed runs. Hypotheses need human review. AI RCA sends only test names and failed-check labels to the configured model; avoid confidential names and labels.</p><button type="button" className="cq-button secondary" onClick={refresh}>Refresh</button></div>
      {error && <p role="alert" className="cq-error">{error}</p>}
      {feedback && <p role="status">{feedback}</p>}
      {!data ? <p className="cq-muted">Loading failures…</p> : !data.groups.length ? <p>No failed runs available for correlation.</p> : data.groups.map(group=><details className="cq-test" key={group.fingerprint}>
        <summary><strong>{group.title}</strong><span className="cq-pill">{group.evidence.length} linked failures</span></summary>
        <p className="cq-muted">Suggested classification: {group.classification}</p><p>{group.hypothesis}</p>
        <div className="cq-evidence-list">{group.evidence.slice(0,20).map(item=><div className="cq-row" key={item.runId+item.caseId+item.profile}>
          <div><strong>{item.name} · {item.profile||"API"}</strong><p className="cq-muted cq-wrap">{item.checks.join("; ")||"No failed assertion recorded"}</p></div>
          <button type="button" className="cq-link" onClick={()=>onRun(item.runId)}>Evidence <ArrowRight size={13}/></button></div>)}</div>
        {group.evidence.length>20 && <p className="cq-muted">Showing first 20 occurrences; defect links include all occurrences in this group.</p>}
        {rca[group.fingerprint] && <div className="cq-insight"><strong>AI hypothesis · {rca[group.fingerprint].classification}</strong>
          <p>{rca[group.fingerprint].hypothesis}</p><ul>{rca[group.fingerprint].nextChecks.map((check,i)=><li key={i}>{check}</li>)}</ul>
          <p className="cq-muted">Cited evidence: {rca[group.fingerprint].references.map(ref=>rca[group.fingerprint].evidence[ref-1]?.name).join(", ")} · {rca[group.fingerprint].provider} / {rca[group.fingerprint].model}. Verify before accepting.</p></div>}
        <div className="cq-toolbar">
          <button type="button" className="cq-button" disabled={Boolean(busy)} onClick={()=>void action(group,"correlated-defect")}>{group.defectId?"Update evidence links":"Draft grouped defect"}</button>
          <button type="button" className="cq-button secondary" disabled={Boolean(busy)} onClick={()=>void action(group,"failure-rca")}>Suggest RCA with AI</button>
        </div>
      </details>)}
    </Section>
    {data&&<MaintenancePanel project={project} failures={data.groups.flatMap(group=>group.evidence)} request={request}/>}
    <Section title="Flaky test candidates" icon={<Activity size={18}/>}>
      <p className="cq-muted">At least five comparable results with both passes and failures, matching environment, definition and profile. A candidate is not proof of flakiness.</p>
      {!data?.flaky.length && <p>No candidates with sufficient evidence.</p>}
      {data?.flaky.map((item,i)=><div className="cq-row" key={i}><div><strong>{item.name}</strong><p className="cq-muted">{item.profile} · {item.pass} passed / {item.fail} failed</p></div><span className="cq-pill">{item.failureRate}% fail</span></div>)}
    </Section>
  </>;
}

export function GatePanel({project,request,environments,suites,onRun}:{project:string;request:Request;environments:Entry[];suites:Entry[];onRun:(id:string)=>void}) {
  const [environment,setEnvironment]=useState("");
  const [buildRef,setBuildRef]=useState("");
  const [selected,setSelected]=useState<string[]>([]);
  const [result,setResult]=useState<ReturnType<typeof releaseGate>|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function evaluate() {
    setBusy(true);setError("");setResult(null);
    try {
      const params=new URLSearchParams({project,environment:environment||environments[0]?.id||"",buildRef:buildRef.trim()});
      selected.forEach(suite=>params.append("suite",suite));
      setResult(await request("quality-gate?"+params));
    } catch(err){setError((err as Error).message);}finally{setBusy(false);}
  }
  return <Section title="Release quality gate" icon={<ShieldCheck size={19}/>}>
    <p className="cq-muted">Evaluate the exact build and environment against the latest full execution of each required suite. Historical trend pass rate is not a release decision.</p>
    <form className="cq-form" onSubmit={event=>{event.preventDefault();void evaluate();}}>
      <div className="cq-fields"><label className="cq-field">Build reference<input required maxLength={128} placeholder="Commit SHA or build ID" value={buildRef} onChange={e=>{setBuildRef(e.target.value);setResult(null);}}/></label>
        <label className="cq-field">Gate environment<select value={environment||environments[0]?.id||""} onChange={e=>{setEnvironment(e.target.value);setResult(null);}}><option value="" disabled>Select environment</option>{environments.map(env=><option key={env.id} value={env.id}>{env.name}</option>)}</select></label></div>
      <fieldset className="cq-choices"><legend>Required suites</legend>{suites.map(suite=><label className="cq-check" key={suite.id}><input type="checkbox" checked={selected.includes(suite.id)} onChange={e=>{setSelected(old=>e.target.checked?[...old,suite.id]:old.filter(id=>id!==suite.id));setResult(null);}}/>{suite.name}</label>)}</fieldset>
      <button type="submit" className="cq-button" disabled={busy||!buildRef.trim()||!selected.length||!environments.length}>{busy?"Evaluating…":"Evaluate release"}</button>
    </form>
    {error && <p role="alert" className="cq-error">{error}</p>}
    {result && <div className="cq-insight">
      <div className="cq-row"><strong>{result.buildRef} · {result.environment}</strong><span className="cq-status" data-state={result.status}>{result.status}</span></div>
      {result.demo && <p className="cq-muted">Synthetic demo: never authorizes a real release.</p>}
      {result.checks.map(check=><div className="cq-row" key={check.label}><div><strong>{check.label}</strong><p className="cq-muted">{check.detail}</p>{check.runId&&<button className="cq-link" onClick={()=>onRun(check.runId!)}>View run</button>}</div><span className="cq-status" data-state={check.status}>{check.status}</span></div>)}
      <div className="cq-row"><span>Open approved high/critical defects</span><strong>{result.openHighSeverityDefects}</strong></div>
      <p className="cq-muted">{result.policy}</p>
    </div>}
  </Section>;
}
type Evaluation={id:string;provider:string;model:string;dataset_version:string;prompt_version:string;results:{id:string;name:string;passed:boolean;detail:string}[];duration_ms:number};
type Usage={id:string;provider:string;model:string;operation:string;duration_ms:number;outcome:string;input_tokens:number|null;output_tokens:number|null;total_tokens:number|null;estimated_usd:number|null};
type AIEvent={id:string;created:number;provider:string;model:string;prompt_version:string;outcome:string;drafts:number;grounded:number;gaps:number;duration_ms:number};
export function AIMetricsPanel({project,request}:{project:string;request:Request}) {
  const {data,error,refresh}=useProjectData<{events:AIEvent[];evaluations:Evaluation[];usage?:Usage[]}>(request,"ai-metrics",project);
  const [running,setRunning]=useState(false);
  const [feedback,setFeedback]=useState("");
  const live=data?.events.filter(event=>event.outcome!=="cache")??[];
  const valid=live.filter(event=>event.outcome==="validated");
  const usage=data?.usage??[];
  const measured=usage.filter(event=>event.total_tokens!==null);
  const priced=usage.filter(event=>event.estimated_usd!==null);
  return <Section title="AI quality & generation history" icon={<CheckCircle2 size={18}/>}>
    {error && <p role="alert" className="cq-error">{error}</p>}
    <div className="cq-metrics"><div><small>Validated live requests</small><strong>{valid.length}/{live.length}</strong></div><div><small>Source-linked drafts</small><strong>{valid.reduce((sum,e)=>sum+e.grounded,0)}</strong></div><div><small>Cache hits</small><strong>{data?.events.filter(e=>e.outcome==="cache").length??0}</strong></div></div>
    <p className="cq-muted">Validation telemetry from up to 100 recent requests. This does not measure model accuracy or semantic grounding; evaluate against reviewed golden cases before promoting models.</p>
    {!data?.events.length && <p>No AI generation events recorded yet.</p>}
    {data?.events.slice(0,12).map(event=><div className="cq-row" key={event.id}><div><strong>{event.provider} / {event.model}</strong><p className="cq-muted">{event.prompt_version} · {new Date(event.created).toLocaleString()} · {event.duration_ms} ms</p></div><span>{event.outcome} · {event.drafts} drafts · {event.gaps} gaps</span></div>)}
    <details className="cq-options"><summary>Provider usage &amp; estimated cost</summary>
      <div className="cq-metrics"><div><small>Reported tokens · {measured.length}/{usage.length} requests</small><strong>{measured.length?measured.reduce((sum,e)=>sum+(e.total_tokens??0),0).toLocaleString():"—"}</strong></div><div><small>Estimated USD · {priced.length}/{usage.length} requests</small><strong>{priced.length?"$"+priced.reduce((sum,e)=>sum+(e.estimated_usd??0),0).toFixed(4):"—"}</strong></div></div>
      <p className="cq-muted">Up to 100 requests from this project, including evaluation, RCA and repository answers. Missing token data stays unknown. Cost is an operator-configured estimate, not a billing statement.</p>
      {usage.slice(0,12).map(event=><div className="cq-row" key={event.id}><div><strong>{event.operation} · {event.model}</strong><p className="cq-muted">{event.provider} · {event.outcome} · {event.duration_ms} ms</p></div><span>{event.total_tokens===null?"Tokens unknown":event.total_tokens.toLocaleString()+" tokens"}</span></div>)}
    </details>
    <details className="cq-options" open><summary>Golden model smoke evaluation</summary>
      <p className="cq-muted">Four fixed synthetic cases: API, browser, abstention and adversarial instruction. Running uses four model requests and may incur provider cost. No project documents are sent.</p>
      {data?.evaluations?.map(evaluation=><details className="cq-test" key={evaluation.id}><summary><strong>{evaluation.model}</strong><span className="cq-status" data-state={evaluation.results.every(item=>item.passed)?"PASS":"FAIL"}>{evaluation.results.filter(item=>item.passed).length}/{evaluation.results.length}</span></summary>
        <p className="cq-muted">{evaluation.provider} · {evaluation.dataset_version} · {evaluation.prompt_version} · {evaluation.duration_ms} ms</p>
        {evaluation.results.map(item=><div className="cq-row" key={item.id}><div><strong>{item.name}</strong><p className="cq-muted">{item.detail}</p></div><span className="cq-status" data-state={item.passed?"PASS":"FAIL"}>{item.passed?"PASS":"FAIL"}</span></div>)}</details>)}
      {feedback&&<p role="status">{feedback}</p>}
      <button type="button" className="cq-button" disabled={running} onClick={async()=>{setRunning(true);setFeedback("");try{await request("ai-evaluation",{projectId:project});refresh();setFeedback("Evaluation recorded.");}catch(err){setFeedback((err as Error).message);}finally{setRunning(false);}}}>{running?"Evaluating model…":"Run synthetic evaluation"}</button>
    </details>
    <ReviewedEvaluation project={project} request={request}/>
    <button type="button" className="cq-button secondary" onClick={refresh}>Refresh evaluation history</button>
  </Section>;
}
