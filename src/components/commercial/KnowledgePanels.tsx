"use client";
import { useEffect,useState } from "react";
import { BookOpen, FlaskConical } from "lucide-react";
import type { evaluateRetrieval } from "@/lib/commercial/hybrid-retrieval";
import type { SourceChunk } from "@/lib/commercial/knowledge";
import type { syntheticData } from "@/lib/commercial/contract-lab";
type Request=(path:string,body?:unknown)=>Promise<any>;
type Snapshot={revision:string;created:number;paths:string[]};
type Evidence={revision:string;chunks:SourceChunk[];findings?:{statement:string;refs:string[]}[];gaps?:string[];provider?:string;model?:string};
export function KnowledgePanel({project,request}:{project:string;request:Request}){
  return <KnowledgeWorkspace key={project} project={project} request={request}/>;
}
function KnowledgeWorkspace({project,request}:{project:string;request:Request}){
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
  const [manifest,setManifest]=useState("");
  const [consent,setConsent]=useState(false);
  const [providerConsent,setProviderConsent]=useState(false);
  const [query,setQuery]=useState("");
  const [results,setResults]=useState<Evidence|null>(null);
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  useEffect(()=>{
    let active=true;
    request("repository?"+new URLSearchParams({project})).then(data=>{if(active)setSnapshot(data.snapshot);}).catch(err=>{if(active)setError(err.message);});
    return ()=>{active=false;};
  },[request,project]);
  async function run(action:string,callback:()=>Promise<void>){
    setError("");setMessage("");setBusy(action);
    try{await callback();}catch(err){setError((err as Error).message);}finally{setBusy("");}
  }
  return <section className="cq-panel">
    <div className="cq-section-title"><BookOpen size={18}/><h2>Repository knowledge</h2></div>
    <p className="cq-muted">Search curated code and documentation locally. Source excerpts are linked to an exact supplied commit; upload only files you are authorized to store. Secret scanning is best effort, not a privacy guarantee.</p>
    {snapshot?<div className="cq-insight"><strong>{snapshot.paths.length} files indexed</strong><p className="cq-wrap"><code>{snapshot.revision}</code></p><details className="cq-options"><summary>Indexed paths</summary><ul>{snapshot.paths.map(path=><li className="cq-wrap" key={path}>{path}</li>)}</ul></details></div>:<p>No repository snapshot saved.</p>}
    <details className="cq-options">
      <summary>{snapshot?"Replace or delete snapshot":"Add repository snapshot"}</summary>
      <form className="cq-form" onSubmit={e=>{e.preventDefault();void run("upload",async()=>{
        let data:unknown;try{data=JSON.parse(manifest);}catch{throw new Error("Enter a valid JSON snapshot.");}
        if(!consent||!data||typeof data!=="object"||Array.isArray(data))throw new Error("Confirm source authorization.");
        const value=data as {revision?:unknown;files?:unknown};
        const response=await request("repository",{projectId:project,revision:value.revision,files:value.files,authorized:true});
        setSnapshot(response.snapshot);setManifest("");setConsent(false);setResults(null);setProviderConsent(false);setMessage("Snapshot saved.");
      });}}>
        <label className="cq-field">Snapshot manifest (JSON)<textarea className="cq-code" rows={7} maxLength={400000} value={manifest} onChange={e=>{setManifest(e.target.value);setConsent(false);}} placeholder={'{"revision":"<full git commit SHA>","files":[{"path":"src/example.ts","source":"export const example = true;"}]}'}/></label>
        <p className="cq-muted">Up to 100 text files / 240 KB. Snapshot is stored in this project and included in database backups. Saving replaces the previous indexed snapshot.</p>
        <label className="cq-check"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> I reviewed the source for credentials and sensitive data, and authorize saving it to this project.</label>
        <div className="cq-toolbar"><button className="cq-button" disabled={!!busy||!consent||!manifest.trim()} type="submit">{busy==="upload"?"Saving…":"Save snapshot"}</button>
          {snapshot&&<button type="button" className="cq-button secondary" disabled={!!busy} onClick={()=>{if(window.confirm("Remove the indexed snapshot? Existing backups are not changed."))void run("delete",async()=>{
            await request("repository-delete",{projectId:project});setSnapshot(null);setResults(null);setProviderConsent(false);setMessage("Snapshot removed.");
          });}}>Delete snapshot</button>}</div>
      </form>
    </details>
    {snapshot&&<form className="cq-form" onSubmit={e=>{e.preventDefault();void run("search",async()=>{
      setResults(null);setProviderConsent(false);setResults(await request("repository-search",{projectId:project,query}));
    });}}>
      <label className="cq-field">Search repository<input value={query} maxLength={400} onChange={e=>{setQuery(e.target.value);setResults(null);setProviderConsent(false);}} placeholder="e.g. inventory stock validation"/></label>
      <button className="cq-button" type="submit" disabled={!!busy||query.trim().length<2}>{busy==="search"?"Searching…":"Find source evidence"}</button>
    </form>}
    {results&&<div className="cq-insight">
      <p className="cq-muted cq-wrap">Hybrid retrieval · {results.chunks.length} excerpts · commit {results.revision.slice(0,12)}. BM25 + local term/character vectors; not neural embeddings.</p>
      {!results.chunks.length&&<p>No matching source. Refine your query or add relevant files.</p>}
      {results.chunks.map((chunk,i)=><details key={chunk.ref} className="cq-test"><summary><strong className="cq-wrap">[{i+1}] {chunk.path}:{chunk.startLine}–{chunk.endLine}</strong></summary><pre className="cq-code">{chunk.text}</pre></details>)}
      {results.chunks.length>0&&<div className="cq-form">
        <label className="cq-check"><input type="checkbox" checked={providerConsent} onChange={e=>setProviderConsent(e.target.checked)}/> I reviewed these excerpts and authorize sending them and my query to the configured AI provider.</label>
        <button className="cq-button secondary" type="button" disabled={!providerConsent||!!busy} onClick={()=>void run("answer",async()=>{
          setResults(await request("repository-answer",{projectId:project,query,revision:results.revision,refs:results.chunks.map(c=>c.ref),sendToProvider:true}));setProviderConsent(false);
        })}>{busy==="answer"?"Analyzing…":"Draft evidence-linked answer with AI"}</button>
      </div>}
      {results.findings&&<><h3>AI findings to review</h3><p className="cq-muted">{results.provider} / {results.model} · citations are validated, claims still require human verification.</p><ul>{results.findings.map((finding,i)=><li key={i}>{finding.statement} <strong>[{finding.refs.map(ref=>results.chunks.findIndex(c=>c.ref===ref)+1).join(", ")}]</strong></li>)}</ul>{results.gaps?.map((gap,i)=><p key={i} className="cq-wrap">Gap: {gap}</p>)}</>}
    </div>}
    {snapshot&&<RetrievalEval key={snapshot.revision+":"+snapshot.created} project={project} revision={snapshot.revision} request={request}/>}
    {message&&<p role="status">{message}</p>}{error&&<p role="alert" className="cq-error">{error}</p>}
  </section>;
}

function RetrievalEval({project,revision,request}:{project:string;revision:string;request:Request}){
  const [input,setInput]=useState("");
  const [result,setResult]=useState<ReturnType<typeof evaluateRetrieval>|null>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  async function run(){
    setBusy(true);setError("");setResult(null);
    try{const cases=JSON.parse(input);setResult(await request("repository-retrieval-eval",{projectId:project,revision,cases,k:6}));}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <details className="cq-options"><summary>Evaluate retrieval against reviewed source paths</summary>
    <p className="cq-muted">Enter up to 25 reviewed queries and relevant paths from this exact snapshot. Local rank comparison, no provider calls. This measures path retrieval, not answer truth or semantic grounding.</p>
    <label className="cq-field">Reviewed query set (JSON)<textarea className="cq-code" rows={5} maxLength={40000} placeholder={'[{"query":"inventory quantity","expectedPaths":["src/stock.ts"]}]'} value={input} onChange={e=>{setInput(e.target.value);setResult(null);}}/></label>
    <button type="button" className="cq-button" disabled={busy||!input.trim()} onClick={run}>Compare retrieval at k=6</button>
    {error&&<p role="alert" className="cq-error">{error}</p>}
    {result&&<div className="cq-insight"><p>{result.count} reviewed queries · {result.version}</p>
      <div className="cq-row"><span>Mean path recall@6 (lexical → hybrid)</span><strong>{(100*result.baseline.recall).toFixed(1)}% → {(100*result.hybrid.recall).toFixed(1)}%</strong></div>
      <div className="cq-row"><span>MRR (lexical → hybrid)</span><strong>{result.baseline.mrr.toFixed(3)} → {result.hybrid.mrr.toFixed(3)}</strong></div>
    </div>}
  </details>;
}

const sampleSchema=JSON.stringify({type:"object",properties:{quantity:{type:"integer",minimum:1,maximum:10},note:{type:"string",minLength:1,maxLength:8}},required:["quantity"],additionalProperties:false},null,2);
export function ContractLab({project,request}:{project:string;request:Request}){
  const [schema,setSchema]=useState(sampleSchema);
  const [data,setData]=useState<ReturnType<typeof syntheticData>|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function generate(){
    setData(null);setError("");setBusy(true);
    try{let value;try{value=JSON.parse(schema);}catch{throw new Error("Enter valid JSON Schema.");}
      setData(await request("synthetic-data",{projectId:project,schema:value}));
    }catch(err){setError((err as Error).message);}finally{setBusy(false);}
  }
  return <section className="cq-panel">
    <div className="cq-section-title"><FlaskConical size={18}/><h2>Synthetic data &amp; contract lab</h2></div>
    <details className="cq-options"><summary>Generate boundary examples</summary>
      <p className="cq-muted">Use a small JSON Schema with artificial constraints only. The local validator produces valid and invalid payload examples; no AI, HTTP requests, or real customer records are used.</p>
      <form className="cq-form" onSubmit={e=>{e.preventDefault();void generate();}}>
        <label className="cq-field">JSON Schema<textarea className="cq-code" rows={10} maxLength={40000} value={schema} onChange={e=>{setSchema(e.target.value);setData(null);}}/></label>
        <button type="submit" className="cq-button" disabled={busy}>{busy?"Validating…":"Generate validated examples"}</button>
      </form>
      {error&&<p role="alert" className="cq-error">{error}</p>}
      {data&&<div className="cq-insight"><p className="cq-muted">{data.notice}</p>{data.rows.map((row,i)=><details key={i} className="cq-test"><summary><strong>{row.label}</strong><span className="cq-status" data-state={row.expected==="valid"?"PASS":"UNKNOWN"}>{row.expected}</span></summary><pre className="cq-code">{JSON.stringify(row.data,null,2)}</pre></details>)}</div>}
    </details>
  </section>;
}
