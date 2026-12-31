"use client";
import {useEffect,useRef,useState} from 'react';
import {mergeDraftJob} from '@/lib/commercial/draft-progress';
import type {TestDefinition} from '@/lib/commercial/definitions';
type Kind='api'|'web';
type Skill='document-grounded'|'functional';
type Form={source:string;kind:Kind;skill:Skill;provider:string};
type Job={id:string;source:string;kind:Kind;skill:Skill;provider:string;status:string;created:number;started:number|null;finished:number|null;error:string|null;result:{cases:TestDefinition[];gaps:string[]}|null};
async function api(path:string,body?:unknown,headers:Record<string,string>={}){
 const res=await fetch('/api/commercial/'+path,body===undefined?{cache:'no-store',signal:AbortSignal.timeout(10_000)}:{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body),signal:AbortSignal.timeout(15_000)});
 const data=await res.json().catch(()=>({}));if(!res.ok)throw Error(data.error==='Commercial workspace request failed. Verify the local setup.'?'The workspace could not complete this request. Try again.':data.error||'Request failed.');return data;
}
export function RequirementsEditor({project,actor,onReview,quick=false}:{project:string;actor:string;quick?:boolean;onReview:(kind:Kind,cases:TestDefinition[],gaps:string[])=>void}){
 const key='qaai.requirement-form.v1:'+actor+':'+project;
 const [form,setForm]=useState<Form>({source:'',kind:'web',skill:'document-grounded',provider:''});
 const [ready,setReady]=useState(false),[keyValue,setKeyValue]=useState(''),[pending,setPending]=useState(false);
 const [saved,setSaved]=useState<string[]>([]),[vault,setVault]=useState(false),[job,setJob]=useState<Job|null>(null);
 const [error,setError]=useState(''),[message,setMessage]=useState(''),[clock,setClock]=useState(Date.now());
 const alive=useRef(false),edited=useRef(false),refreshRef=useRef<()=>void>(()=>{});
 const [connection,setConnection]=useState(''),[lastChecked,setLastChecked]=useState(0);
 function acceptJob(incoming:Job|null){setJob(previous=>mergeDraftJob(previous,incoming))}
 const working=job && ['queued','generating','validating'].includes(job.status);
 const locked=pending||Boolean(working);
 const update=(patch:Partial<Form>)=>{edited.current=true;if(patch.provider!==undefined)try{localStorage.setItem('qaai.ai-provider:'+actor,patch.provider)}catch{};setForm(previous=>{const next={...previous,...patch};try{sessionStorage.setItem(key,JSON.stringify(next))}catch{}return next})};
 useEffect(()=>{
  alive.current=true;let active=true,inFlight=false,timer:ReturnType<typeof setTimeout>|undefined;
  const clockTimer=setInterval(()=>setClock(Date.now()),1000);
  let local:Partial<Form>={};try{local=JSON.parse(sessionStorage.getItem(key)||'{}');if(local.provider===undefined)local.provider=localStorage.getItem('qaai.ai-provider:'+actor)||''}catch{}
  void Promise.allSettled([api('requirements?project='+project),api('skills?project='+project),api('ai-credentials')]).then(([req,skill,credentials])=>{
   if(!active)return;
   const stored=credentials.status==='fulfilled'?credentials.value:{providers:[],available:false};
   if(!edited.current)setForm({source:typeof local.source==='string'?local.source:req.status==='fulfilled'?req.value.source:'',kind:quick?'web':local.kind==='api'?'api':'web',skill:local.skill==='functional'?'functional':local.skill==='document-grounded'?'document-grounded':skill.status==='fulfilled'?skill.value.skill:'document-grounded',provider:['gemini','openai','openrouter'].includes(local.provider||'')?local.provider!:quick&&stored.providers.length===1?stored.providers[0].provider:''});
   setSaved(stored.providers.map((p:{provider:string})=>p.provider));setVault(stored.available);setReady(true);
   if([req,skill,credentials].some(r=>r.status==='rejected'))setError('Some settings could not be loaded. Your generation continues independently. Refresh this page to reload the settings.');
  });
  async function refresh(){
   if(!active||inFlight)return;
   if(timer)clearTimeout(timer);inFlight=true;
   try{const data=await api('ai-draft-job?project='+project);if(active){acceptJob(data.job);setConnection('');setLastChecked(Date.now())}}
   catch{if(active)setConnection('Status connection interrupted. This does not mean generation failed. Your job may still be running or already complete; reconnecting…')}
   finally{inFlight=false;if(active)timer=setTimeout(()=>void refresh(),2000)}
  }
  const resume=()=>{if(document.visibilityState==='visible')void refresh()};
  refreshRef.current=()=>void refresh();void refresh();
  window.addEventListener('focus',resume);document.addEventListener('visibilitychange',resume);
  return()=>{active=false;alive.current=false;if(timer)clearTimeout(timer);clearInterval(clockTimer);window.removeEventListener('focus',resume);document.removeEventListener('visibilitychange',resume)};
 },[project,key]);
 async function save(generate:boolean){
  if(locked)return;setPending(true);setError('');setMessage('');
  try{
   await api('requirements',{projectId:project,source:form.source});
   await api('skills',{projectId:project,skill:form.skill});
   if(generate){
    const headers:Record<string,string>={};if(form.provider){headers['x-ai-provider']=form.provider;if(keyValue.trim())headers['x-ai-api-key']=keyValue.trim()}
    const data=await api('ai-draft-job',{projectId:project,...form},headers);
    if(alive.current){acceptJob(data.job);setConnection('');setLastChecked(Date.now());setMessage('');refreshRef.current()}
   }else if(alive.current)setMessage('Requirement saved to this project.');
  }catch(e){if(alive.current)setError((e as Error).message)}finally{if(alive.current)setPending(false)}
 }
 async function credential(remove=false){
  setPending(true);setError('');setMessage('');
  try{
   const data=await api(remove?'ai-credentials-remove':'ai-credentials',{provider:form.provider},remove?{}:{'x-ai-api-key':keyValue.trim()});
   if(alive.current){setSaved(data.providers.map((p:{provider:string})=>p.provider));setKeyValue('');setMessage(remove?'Saved API key removed.':'API key encrypted and saved for your account. You do not need to enter it next time.')}
  }catch(e){if(alive.current)setError((e as Error).message)}finally{if(alive.current)setPending(false)}
 }
 const stage=job?.status==='queued'?1:job?.status==='generating'?2:job?.status==='validating'?3:4;
 const elapsed=job?Math.max(0,Math.round(((job.finished||clock)-(job.started||job.created))/1000)):0;
 const btn=(label:string,onClick:()=>void,disabled=false)=><button type="button" className="cq-button" disabled={disabled} onClick={onClick}>{label}</button>;
 return <section className="cq-panel"><div className="cq-panel-header"><h2>{quick?"Describe your requirement":"Draft tests"}</h2></div>
  {!ready?<p>Loading requirement…</p>:<div className="cq-form">
   <details className="cq-options" open={quick?undefined:true}><summary>{quick?'Design preferences':'Test design options'}</summary><div className="cq-form">
   <label className="cq-field">Test design skill<select aria-label="Test design skill" value={form.skill} disabled={locked} onChange={e=>update({skill:e.target.value as Skill})}><option value="document-grounded">Document-backed test design</option><option value="functional">Functional draft</option></select></label>
   <p className="cq-muted">{form.skill==='document-grounded'?'Recommended for acceptance criteria: each draft must cite the document. Unsupported details become gaps.':'Functional draft suggests cases from the requirement. Review the details and source before approving.'}</p>
   </div></details>
   <label className="cq-field">Requirement<textarea aria-label="Requirement" rows={9} value={form.source} maxLength={24000} disabled={locked} onChange={e=>update({source:e.target.value})}/></label>
   <p className="cq-muted">Unsaved text and choices stay in this browser tab for this project. Generated results are saved on the server.</p>
   <details className="cq-options"><summary>Upload a document</summary><label className="cq-field">Load a text document<input type="file" accept=".txt,.md,text/plain,text/markdown" disabled={locked} onChange={async e=>{
    const file=e.target.files?.[0];e.target.value='';if(!file)return;
    if(file.size>96000||!(/\.(txt|md)$/i.test(file.name))){setError('Choose a .txt or .md document under 96 KB.');return}
    try{const source=await file.text();if(source.length>24000)throw Error('Use 24,000 characters or fewer.');update({source})}catch(e){setError((e as Error).message)}
   }}/></label></details>
   {!quick&&<label className="cq-field">Draft type<select aria-label="Draft type" value={form.kind} disabled={locked} onChange={e=>update({kind:e.target.value as Kind})}><option value="api">API checks</option><option value="web">Playwright browser checks</option></select></label>}
   <details className="cq-options"><summary>AI provider settings</summary>
    <label className="cq-field">AI provider<select aria-label="AI provider" value={form.provider} disabled={locked} onChange={e=>{update({provider:e.target.value});setKeyValue('')}}><option value="">Server configuration</option><option value="gemini">Google Gemini</option><option value="openai">OpenAI</option><option value="openrouter">OpenRouter</option></select></label>
    {form.provider&&<><p>{saved.includes(form.provider)?'✓ An encrypted API key is saved for this provider.':'No saved key for this provider.'}</p>
     <label className="cq-field">AI API key<input type="password" autoComplete="off" spellCheck={false} value={keyValue} disabled={locked} placeholder={saved.includes(form.provider)?'Leave empty to use saved key':'Enter API key'} onChange={e=>setKeyValue(e.target.value)}/></label>
     <div className="cq-toolbar">{btn(saved.includes(form.provider)?'Replace saved API key':'Save API key',()=>void credential(),locked||!keyValue.trim()||!vault)}{saved.includes(form.provider)&&btn('Remove saved API key',()=>void credential(true),locked)}</div>
     <p className="cq-muted">Save is optional. Saved keys are encrypted on this server for your account and provider. They are used for generation and never shown again. Without Save, the key is kept only until the queued request finishes. {vault?'':'Key storage is currently unavailable.'}</p>
    </>}
   </details>
   <div className="cq-toolbar">{btn('Save requirement',()=>void save(false),locked||!form.source.trim())}{btn(pending?'Saving…':working?'Generation in progress…':'Generate AI draft',()=>void save(true),locked||!form.source.trim()||Boolean(form.provider&&!keyValue.trim()&&!saved.includes(form.provider)))}</div>
  </div>}
  {error&&<p role="alert" className="cq-error">{error}</p>}{message&&<p role="status">{message}</p>}
  {job&&<div className="cq-test" aria-label="AI generation progress">
   <h3>{working?'Generating AI draft':job.status==='completed'?'AI draft ready':'AI generation failed'}</h3>
   <p role="status">{connection?'Last known status: ':''}{job.status} · {elapsed}s · {job.provider} · {job.kind}</p>
   {connection&&<div className="cq-connection" role="status"><p>{connection}</p><button className="cq-button secondary" type="button" onClick={()=>refreshRef.current()}>Check status now</button></div>}
   {lastChecked>0&&<p className="cq-muted">Last checked {Math.max(0,Math.floor((clock-lastChecked)/1000))}s ago.</p>}
   {job.status==='generating'&&elapsed>=30&&!connection&&<p className="cq-muted">The AI provider is taking longer than expected. The current request has a 75-second limit; QA.AI does not send automatic paid retries.</p>}
   {working?<><progress aria-label="AI generation activity" style={{width:'100%'}}/><ol className="cq-generation-stages">{['Queued','Waiting for AI provider','Validating output','Ready for review'].map((label,i)=><li key={label} aria-current={stage===i+1?'step':undefined}>{i+1<stage?'✓ ':stage===i+1?'→ ':''}{label}</li>)}</ol><p>You can switch pages or refresh. Return here to check this job. The provider does not report a reliable percentage.</p></>:null}
   {job.error&&<p role="alert" className="cq-error">{job.error}</p>}
   {job.result&&<><p>{job.result.cases.length} draft cases · {job.result.gaps.length} requirement gaps</p>{job.source!==form.source&&<p className="cq-muted">This result belongs to a previous requirement revision. Review the source before using it.</p>}
    <details><summary>Source used for this draft</summary><pre className="cq-code">{job.source}</pre></details>
    {job.result.gaps.length>0&&<ul>{job.result.gaps.map((gap,i)=><li key={i}>{gap}</li>)}</ul>}
    {job.result.cases.length>0&&btn('Open generated draft',()=>onReview(job.kind,job.result!.cases,job.result!.gaps))}</>}
  </div>}
 </section>;
}
