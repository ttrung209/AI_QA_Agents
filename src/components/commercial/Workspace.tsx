"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Activity, BookOpen, CalendarClock, ClipboardList, FileText, FlaskConical, Gauge, Layers3, LogOut, Menu, Network, Plug, Plus, Settings2 } from "lucide-react";
import type { Result, TestDefinition } from "@/lib/commercial/definitions";
import { SecurityPosture } from "./SecurityPosture";
import { PerformancePanel } from "./PerformancePanel";
import { CoveragePanel, FailurePanel, GatePanel, AIMetricsPanel } from "./IntelligencePanels";
import { KnowledgePanel, ContractLab } from "./KnowledgePanels";
import { BrowserStepBuilder } from "./BrowserStepBuilder";
import { ApiRequestBuilder } from "./ApiRequestBuilder";
import type { ReportData } from "@/lib/commercial/report";

type RecordData = Record<string, string | number | boolean | undefined>;
type Session = { actor: { email:string; role:"admin" }; projects:RecordData[] };
type Overview = {
  project:RecordData; environments:RecordData[]; suites:RecordData[]; schedules:RecordData[];
  reports:RecordData[]; defects:(RecordData & {evidence?:{run_id:string;case_id:string;profile:string}[]})[]; data:ReportData;
  history?: { action:string;actor:string;recorded:number }[];
};
type RunDetail = { id:string; status:string; results:Result[]; error?:string; expected:number; buildRef?:string };
type Action = (action:string,data?:unknown)=>Promise<any>;
const endpoint="/api/commercial/";
const date=(value:unknown)=>value ? new Date(Number(value)).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"}) : "—";
const day=(offset=0)=>new Date(Date.now()+offset*86_400_000).toISOString().slice(0,10);
const decode=<T,>(value:unknown):T=>JSON.parse(String(value)) as T;
const reportLink=(project:string,id:unknown)=>`${endpoint}report/${id}?project=${project}`;
const string=(value:unknown)=>value == null ? "" : String(value);

async function request(path:string,body?:unknown,headers:Record<string,string>={}) {
  const response=await fetch(endpoint+path,body===undefined ? {cache:"no-store"} : {
    method:"POST",headers:{"Content-Type":"application/json",...headers},body:JSON.stringify(body),
  });
  const data=await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

function Panel({title,children,control}:{title:string;children:ReactNode;control?:ReactNode}) {
  return <section className="cq-panel"><div className="cq-panel-header"><h2>{title}</h2>{control}</div>{children}</section>;
}
function Button({children,onClick,secondary=false,disabled=false}:{children:ReactNode;onClick?:()=>void;secondary?:boolean;disabled?:boolean}) {
  return <button type={onClick ? "button" : "submit"} className={secondary ? "cq-button secondary" : "cq-button"} onClick={onClick} disabled={disabled}>{children}</button>;
}
function Field({name,label,value="",type="text",options,required=false}:{name:string;label:string;value?:unknown;type?:string;options?:string[];required?:boolean}) {
  return <label className="cq-field">{label}{options ? <select name={name} defaultValue={string(value)} required={required}>
    {options.map(option=><option key={option} value={option}>{option}</option>)}
  </select> : type==="textarea" ? <textarea name={name} defaultValue={string(value)} required={required} rows={3}/> :
    <input name={name} type={type} defaultValue={string(value)} required={required}/>}</label>;
}
function Form({children,onSubmit,label="Save"}:{children:ReactNode;onSubmit:(data:FormData)=>Promise<void>;label?:string}) {
  const [busy,setBusy]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try { await onSubmit(new FormData(event.currentTarget)); } catch { /* the parent displays the operation error */ }
    finally { setBusy(false); }
  }
  return <form className="cq-form" onSubmit={submit}>{children}<div><Button disabled={busy}>{busy ? "Working…" : label}</Button></div></form>;
}

function Login({onSession}:{onSession:()=>Promise<void>}) {
  const [error,setError]=useState("");
  return <main className="cq-login"><div className="cq-brand">QA<span>.AI</span></div><Panel title="Sign in">
    {error && <p className="cq-error" role="alert">{error}</p>}
    <Form label="Sign in" onSubmit={async form=>{
      try {
        await request("login",Object.fromEntries(form));
        await onSession();
      } catch (failure) { setError((failure as Error).message); }
    }}>
      <Field name="email" label="Email" type="email" required/>
      <Field name="password" label="Password" type="password" required/>
    </Form>
  </Panel></main>;
}

const NAV = [
  ["Overview","Overview",Gauge],["Requirements","Requirements & AI",ClipboardList],
  ["Tests","Web Automation",FlaskConical],["Results","Test Results",Activity],["Reports","Reports",FileText],
] as const;
const TOOLS = [
  ["Projects",Layers3],["Environments",Settings2],["Skills",BookOpen],["Schedules",CalendarClock],
  ["Bugs",ClipboardList],["Architecture",Network],["MCP setup",Plug],
] as const;
type Tab = typeof NAV[number][1] | typeof TOOLS[number][0] | "API Testing";
const isTests = (tab:Tab) => tab==="API Testing" || tab==="Web Automation";
type DesignSkill = "document-grounded" | "functional";
const defaultFilters={from:day(-30),to:day(),environment:"",suite:"",kind:""};
const emptyRequest: TestDefinition={
  id:"api-request",name:"Check endpoint",kind:"api",approved:false,method:"GET",path:"/health",
  assertions:[{kind:"status",value:200}],
};

function RequirementsEditor({project,onReview}:{project:string;onReview:(kind:"api"|"web",cases:TestDefinition[],gaps:string[])=>void}) {
  const [source,setSource]=useState<string|null>(null);
  const [kind,setKind]=useState<"api"|"web">("api");
  const [skill,setSkill]=useState<DesignSkill>("document-grounded");
  const [gaps,setGaps]=useState<string[]>([]);
  const [provider,setProvider]=useState("");
  const [apiKey,setApiKey]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const mounted=useRef(false);

  useEffect(()=>{
    mounted.current=true;
    let active=true;
    const query=new URLSearchParams({project});
    Promise.all([request("requirements?"+query),request("skills?"+query)]).then(([requirement,config])=>{
      if (active) {setSource(requirement.source);setSkill(config.skill);}
    }).catch(failure=>{ if (active) setError(failure.message); });
    return ()=>{ active=false; mounted.current=false; };
  },[project]);

  async function save(generate:boolean) {
    if (source===null || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    setGaps([]);
    try {
      await request("requirements",{projectId:project,source});
      await request("skills",{projectId:project,skill});
      if (!mounted.current) return;
      if (generate) {
        const credentials:Record<string,string>=provider ? {"x-ai-provider":provider,"x-ai-api-key":apiKey.trim()} : {};
        const result=await request("ai-drafts",{projectId:project,source,kind},credentials);
        if (mounted.current) {
          if (result.cases.length) onReview(kind,result.cases,result.gaps ?? []);
          else {setGaps(result.gaps ?? []);setMessage("No executable cases were generated. Review the requirement gaps below and try again.");}
        }
      } else setMessage("Requirement saved to this project.");
    } catch (failure) {
      if (mounted.current) setError((failure as Error).message);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  return <Panel title="Draft tests">
    {error && <p role="alert" className="cq-error">{error}</p>}
    {message && <p role="status" className="cq-muted">{message}</p>}
    <label className="cq-field">Test design skill<select value={skill} disabled={busy} onChange={event=>setSkill(event.target.value as DesignSkill)}>
      <option value="document-grounded">Document-backed test design</option><option value="functional">Functional draft</option>
    </select></label>
    {gaps.length>0 && <ul>{gaps.map((gap,index)=><li key={index}>{gap}</li>)}</ul>}
    {source===null ? (!error && <p>Loading requirement…</p>) : <div className="cq-form">
      <label className="cq-field">Requirement<textarea rows={7} placeholder="Paste the requirement or acceptance criteria…" maxLength={24000} value={source} disabled={busy} onChange={event=>setSource(event.target.value)}/></label>
      <details className="cq-options"><summary>Upload a document</summary><label className="cq-field">Load a text document<input type="file" accept=".txt,.md,text/plain,text/markdown" disabled={busy}
        onChange={async event=>{
          const input=event.currentTarget;
          const file=input.files?.[0];
          input.value="";
          if (!file) return;
          if (file.size>96_000 || !/\.(txt|md)$/i.test(file.name)) { setError("Choose a .txt or .md document under 96 KB."); return; }
          try {
            const content=await file.text();
            if (content.length>24_000) {setError("Use an excerpt of 24,000 characters or fewer.");return;}
            if (mounted.current) {setSource(content);setError("");setGaps([]);}
          } catch {if (mounted.current) setError("The document could not be read.");}
        }}/></label></details>
      <label className="cq-field">Draft type<select aria-label="Draft type" value={kind} disabled={busy} onChange={event=>setKind(event.target.value==="web" ? "web" : "api")}>
        <option value="api">API checks</option><option value="web">Playwright browser checks</option>
      </select></label>
      <details className="cq-options">
        <summary>AI provider settings</summary>
        <div className="cq-fields">
          <label className="cq-field">AI provider<select aria-label="AI provider" value={provider} disabled={busy} onChange={event=>{setProvider(event.target.value);setApiKey("");}}>
            <option value="">Server configuration</option><option value="gemini">Google Gemini</option>
            <option value="openai">OpenAI</option><option value="openrouter">OpenRouter</option>
          </select></label>
          {provider && <label className="cq-field">AI API key<input type="password" value={apiKey} disabled={busy}
            autoComplete="off" spellCheck={false} onChange={event=>setApiKey(event.target.value)}/></label>}
        </div>
        {provider && <p className="cq-muted">The key stays in this form until you leave it and is sent only when generating a draft.</p>}
      </details>
      <div className="cq-toolbar">
        <Button secondary disabled={busy} onClick={()=>void save(false)}>Save requirement</Button>
        <Button disabled={busy || !source.trim() || Boolean(provider && !apiKey.trim())} onClick={()=>void save(true)}>{busy ? "Working…" : "Generate AI draft"}</Button>
      </div>
      {error && <p role="alert" className="cq-error">{error}</p>}
      {message && <p role="status">{message}</p>}
      {busy && <p role="status">Generating draft… This can take up to two minutes.</p>}
    </div>}
  </Panel>;
}

function SkillsPanel({project}:{project:string}) {
  const [skill,setSkill]=useState<DesignSkill|null>(null);
  const [status,setStatus]=useState("");
  useEffect(()=>{
    let active=true;
    request("skills?"+new URLSearchParams({project})).then(result=>{if(active) setSkill(result.skill);})
      .catch(error=>{if(active) setStatus(error.message);});
    return ()=>{active=false;};
  },[project]);
  return <Panel title="Project test design skills">
    <p>Choose how AI designs cases for this project. Review each draft before approving a run.</p>
    {status && <p role="status">{status}</p>}
    {skill && <Form label="Save skill" onSubmit={async form=>{
      setStatus("");
      try {await request("skills",{projectId:project,skill:form.get("skill")});setStatus("Project skill saved.");}
      catch (error) {setStatus((error as Error).message);}
    }}>
      <label className="cq-field">Test design skill<select aria-label="Test design skill" name="skill" defaultValue={skill}>
        <option value="document-grounded">Document-backed test design</option>
        <option value="functional">Functional draft</option>
      </select></label>
      <p><strong>Document-backed.</strong> Each case requires a verbatim source excerpt. Missing details appear separately instead of becoming cases.</p>
      <p><strong>Functional draft.</strong> Drafts based on the requirement, with room for QA to refine the details.</p>
    </Form>}
  </Panel>;
}

export function CommercialWorkspace() {
  const [session,setSession]=useState<Session|null>();
  const [tab,setTab]=useState<Tab>("Overview");
  const [menu,setMenu]=useState(false);
  const [project,setProject]=useState("");
  const [overview,setOverview]=useState<Overview|null>(null);
  const [filter,setFilter]=useState(defaultFilters);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [opened,setOpened]=useState("");
  const [run,setRun]=useState<RunDetail|null>(null);
  const [editor,setEditor]=useState<RecordData|null>(null);
  const [draft,setDraft]=useState<string>("");
  const [selectedCases,setSelectedCases]=useState<string[]>([]);
  const [reviewGaps,setReviewGaps]=useState<string[]>([]);
  const [runSuite,setRunSuite]=useState("");
  const [impactPaths,setImpactPaths]=useState("");
  const [impactRevision,setImpactRevision]=useState("");
  const [impactNote,setImpactNote]=useState("");
  const [reportPreview,setReportPreview]=useState<{title:string;data:ReportData}|null>(null);
  const admin=session?.actor.role==="admin";
  let draftCases:TestDefinition[]=[];
  try { const parsed=JSON.parse(draft || "[]"); if (Array.isArray(parsed)) draftCases=parsed; } catch { /* keep builder available during edits */ }


  const loadSession=useCallback(async ()=>{
    try {
      const data:Session=await request("session");
      setSession(data);
      setProject(current=>data.projects.some((item)=>item.id===current) ? current : string(data.projects[0]?.id));
    } catch { setSession(null); }
  },[]);
  const query=useCallback(()=>{
    const result=new URLSearchParams({project,from:String(Date.parse(filter.from)),to:String(Date.parse(filter.to)+86_400_000-1)});
    for (const key of ["environment","suite","kind"] as const) if (filter[key]) result.set(key,filter[key]);
    return result;
  },[filter,project]);

  useEffect(()=>{void loadSession();},[loadSession]);
  useEffect(()=>{
    if (!project || !session) return;
    let alive=true;
    async function refresh() {
      try {
        const data=await request("overview?"+query());
        if (alive) { setOverview(data); }
      } catch (failure) { if (alive) setError((failure as Error).message); }
    }
    void refresh();
    const interval=setInterval(refresh,3500);
    return ()=>{alive=false;clearInterval(interval);};
  },[project,query,session]);
  useEffect(()=>{
    if (!opened || !project) return;
    let alive=true;
    async function refresh() {
      try {
        const data=await request(`run/${opened}?project=${project}`);
        if (alive) setRun(data);
      } catch (failure) { if (alive) setError((failure as Error).message); }
    }
    void refresh();
    const interval=setInterval(refresh,3000);
    return ()=>{alive=false;clearInterval(interval);};
  },[opened,project]);

  const act:Action=async (action,data={})=>{
    setError("");
    setMessage("");
    try {
      const result=await request(action,{projectId:project,...(data as object)});
      const sessionActions=["project","demo"];
      if (sessionActions.includes(action)) await loadSession();
      if (project && !sessionActions.includes(action)) setOverview(await request("overview?"+query()));
      setMessage("Saved.");
      return result;
    } catch (failure) { setError((failure as Error).message); throw failure; }
  };
  function select(next:Tab) {
    setTab(next);setMenu(false);setEditor(null);setRunSuite("");setImpactPaths("");setImpactRevision("");setImpactNote("");setDraft("");setSelectedCases([]);setError("");setMessage("");setReviewGaps([]);setReportPreview(null);
  }
  function changeProject(value:string) {
    setOverview(null);setProject(value);setOpened("");setRun(null);setFilter(defaultFilters);
    select("Overview");
  }
  function openRun(id:string) { setOpened(id);setRun(null);select("Test Results"); }
  const idOf=(form:FormData,name:string)=>string(form.get(name));
  const runForm=async (form:FormData,selection:string[] = [])=>{
    const result=await act("run",{environmentId:form.get("environment"),suiteId:form.get("suite"),selection,
      profiles:form.get("profiles")==="both" || !form.get("profiles") ? ["desktop","mobile"] : [form.get("profiles")],buildRef:form.get("buildRef") || ""});
    openRun(result.id);
  };

  if (session===undefined) return <main className="cq-login">Loading workspace…</main>;
  if (!session) return <Login onSession={loadSession}/>;
  const data=overview?.data;
  const suiteKind=tab==="API Testing" ? "api" : "web";
  const suites=overview?.suites.filter(item=>item.kind===suiteKind || item.kind==="both") ?? [];
  const activeNav=isTests(tab) ? "Web Automation" : ["Bugs","Schedules"].includes(tab) ? "Test Results" : tab;
  const heading=isTests(tab) ? "Tests" : NAV.find(([,key])=>key===tab)?.[0] ?? tab;
  const beginRun=()=>{
    if (!overview?.environments.length) return <Button secondary onClick={()=>select("Environments")}>Set up an environment</Button>;
    if (!suites.length) return <p className="cq-muted">Add a test suite below to start a run.</p>;
    const selectedSuite=suites.find(item=>item.id===(runSuite||editor?.id))??suites[0];
    const browser=selectedSuite.kind!=="api";
    return <Form label={selectedCases.length ? "Run selected cases" : "Run suite"} onSubmit={(form)=>runForm(form,selectedCases)}>
      <div className="cq-fields">
        <label className="cq-field">Environment<select name="environment">{overview.environments.map((item)=><option key={string(item.id)} value={string(item.id)}>{item.name}</option>)}</select></label>
        <label className="cq-field">Test suite<select aria-label="Test suite" key={string(editor?.id)} name="suite" value={string(selectedSuite.id)} onChange={event=>{setRunSuite(event.target.value);setSelectedCases([]);}}>{suites.map((item)=><option key={string(item.id)} value={string(item.id)}>{item.name}</option>)}</select></label>
      </div>
      <Field label="Build reference (optional)" name="buildRef" value=""/>
      {browser && <details className="cq-options"><summary>Browser profiles</summary>
        <Field label="Profiles" name="profiles" options={["both","desktop","mobile"]} value="both"/>
      </details>}
      {selectedCases.length>0 && <p>{selectedCases.length} cases selected <button type="button" className="cq-link" onClick={()=>setSelectedCases([])}>Clear selection</button></p>}
    </Form>;
  };

  return <div className="cq-shell">
    <aside id="qa-navigation" className={menu ? "cq-sidebar opened" : "cq-sidebar"}>
      <div className="cq-brand">QA<span>.AI</span></div>
      <nav aria-label="QA Workspace">
        {NAV.map(([label,key,Icon])=><button type="button" key={key} aria-current={activeNav===key ? "page" : undefined}
          onClick={()=>{if (tab===key) setMenu(false); else select(key);}}><Icon size={17}/>{label}</button>)}
      </nav>
      <details className="cq-sidebar-tools">
        <summary>Settings & tools</summary>
        <nav aria-label="Settings & tools">
          {TOOLS.map(([label,Icon])=><button type="button" key={label} aria-current={tab===label ? "page" : undefined}
            onClick={()=>select(label)}><Icon size={16}/>{label}</button>)}
          <a className="cq-link" href="/qa-guide.html">Product guide</a>
        </nav>
      </details>
    </aside>
    <main className="cq-main">
      <header className="cq-top">
        <button type="button" className="cq-menu cq-button secondary" aria-label="Toggle menu" aria-expanded={menu} aria-controls="qa-navigation" onClick={()=>setMenu(!menu)}><Menu size={18}/></button>
        <label className="cq-field cq-switch">Project
          <select aria-label="Project" value={project} onChange={(event)=>changeProject(event.target.value)}>
            {!session.projects.length && <option value="">No projects</option>}
            {session.projects.map((item)=><option key={string(item.id)} value={string(item.id)}>{item.name}</option>)}
          </select>
        </label>
        <div className="cq-account"><Button secondary onClick={()=>void request("logout",{}).then(()=>{setSession(null);changeProject("");})}><LogOut size={16}/> Sign out</Button></div>
      </header>
      <div className="cq-content">
        <div className="cq-heading"><h1>{heading}</h1>{Boolean(overview?.project.demo) && <span className="cq-pill">Demo data</span>}</div>
        {error && <p role="alert" className="cq-error">{error}</p>}
        {message && <p role="status" className="cq-muted">{message}</p>}
        {["Test Results","Bugs","Schedules"].includes(tab) && <div className="cq-switcher" role="group" aria-label="Run management">
          {([["Test Results","Executions"],["Bugs","Defects"],["Schedules","Schedules"]] as const).map(([target,label])=><button key={target} type="button" aria-pressed={tab===target} onClick={()=>select(target)}>{label}</button>)}
        </div>}
        {tab==="Overview" && <>
          <Panel title={string(overview?.project.name) || "QA Workspace"}>
            <div className="cq-toolbar">
              {project
                ? <Button onClick={()=>select("Requirements & AI")}>Open requirements</Button>
                : <Button onClick={()=>select("Projects")}><Plus size={16}/> Create project</Button>}
              {!overview?.project.demo && <Button secondary={Boolean(project)} onClick={()=>void act("demo").then(result=>changeProject(result.id)).catch(()=>{})}>Open Demo Commerce</Button>}
            </div>
          </Panel>
          {data && <>
            <section className="cq-readiness cq-panel" data-state={data.readiness==="Not Ready"?"FAIL":data.readiness==="Ready"?"PASS":"UNKNOWN"}>
              <span className="cq-muted">Historical quality · last 30 days</span><h2>{data.readiness}</h2><p>{data.explanation}</p>
              <div className="cq-metrics"><div><small>Pass rate</small><strong>{data.passRate===null?"—":data.passRate+"%"}</strong></div><div><small>Unique cases</small><strong>{data.cases}</strong></div><div><small>Failed checks</small><strong>{data.failed}</strong></div><div><small>Critical defects</small><strong>{data.critical}</strong></div></div>
              {data.passRate!==null && <div className="cq-split-progress" aria-label="Historical pass rate"><span style={{width:data.passRate+"%"}}/></div>}
              <p className="cq-muted">{data.passed} passed · {data.failed} failed · {data.skipped} skipped</p>
              <div className="cq-toolbar"><Button onClick={()=>select("Reports")}>Evaluate release</Button><Button secondary onClick={()=>select("Bugs")}>Investigate failures</Button></div>
            </section>
            <Panel title="Recent runs" control={<button className="cq-link" type="button" onClick={()=>select("Test Results")}>View results</button>}>
              {!data.runs.length && <p className="cq-muted">No runs yet.</p>}
              {data.runs.slice(0,5).map(item=><button className="cq-row cq-record" type="button" key={item.id} onClick={()=>openRun(item.id)}>
                <span>{date(item.created)} · {item.kind.toUpperCase()}</span><strong>{item.status}</strong>
              </button>)}
            </Panel>
          </>}
        </>}

        {admin && tab==="Projects" && <>
          <Panel title="Projects" control={<Button secondary onClick={()=>setEditor({})}>New project</Button>}>
            {session.projects.map((item)=><button type="button" className="cq-row cq-record" key={string(item.id)}
              onClick={()=>void request(`overview?project=${item.id}`).then((res)=>setEditor(res.project)).catch((err)=>setError(err.message))}><strong>{item.name}</strong><span>{item.status}</span></button>)}
          </Panel>
          <Panel title={editor?.id ? "Edit project" : "Create project"}>
            <Form key={string(editor?.id)} onSubmit={async(form)=>{
              const result=await act("project",{...Object.fromEntries(form),id:editor?.id,minPassRate:Number(form.get("minPassRate"))});
              changeProject(result.id);
            }}>
              <div className="cq-fields">
                <Field label="Project name" name="name" value={editor?.name} required/>
                <Field label="Website URL" name="website" value={editor?.website}/>
                <Field label="API base URL" name="api" value={editor?.api}/>
                <Field label="Status" name="status" options={["active","archived"]} value={editor?.status || "active"}/>
                <Field label="Minimum pass rate (%)" name="minPassRate" type="number" value={editor?.min_pass_rate ?? 95} required/>
              </div>
              <Field label="Description" name="description" type="textarea" value={editor?.description}/>
              <Field label="OpenAPI or Swagger specification" name="specification" type="textarea" value={editor?.specification}/>
            </Form>
          </Panel>
        </>}

        {admin && tab==="Environments" && project && <div className="cq-columns">
          <Panel title="Environments" control={<Button secondary onClick={()=>setEditor({})}>New environment</Button>}>
            {overview?.environments.map(item=><button className="cq-row cq-record" key={string(item.id)} type="button" onClick={()=>setEditor(item)}>{item.name}<span>{item.kind}</span></button>)}
          </Panel>
          <Panel title={editor?.id ? "Edit environment" : "Create environment"}>
            <Form key={string(editor?.id)} onSubmit={async(form)=>{
              const values=Object.fromEntries(form);
              let variables;
              try { variables=JSON.parse(idOf(form,"variables")); }
              catch { setError("Variables must be a JSON object."); return; }
              await act("environment",{...values,id:editor?.id,variables,allowWrites:form.get("allowWrites")==="on"});
              setEditor(null);
            }}>
              <Field label="Environment name" name="name" value={editor?.name} required/>
              <Field label="Type" name="kind" value={editor?.kind || "staging"} options={["development","staging","uat","custom"]}/>
              <Field label="API base URL" name="api" value={editor?.api || overview?.project.api}/>
              <Field label="Website URL" name="website" value={editor?.website || overview?.project.website}/>
              <Field label="Non-secret variables (JSON)" name="variables" value={editor?.variables || "{}"} type="textarea"/>
              <label className="cq-check"><input type="checkbox" name="allowWrites" defaultChecked={Boolean(editor?.allow_writes)}/> Permit reviewed sandbox writes</label>
            </Form>
          </Panel>
        </div>}

        {tab==="Architecture" && <Panel title="How QA.AI works">
          <p>Requirement or document → AI draft → QA review → Playwright or API → report.</p>
          <p>Local development runs the web app, worker, SQLite and evidence storage on your Mac. The hosted demo uses a separate Docker stack with Caddy for HTTPS.</p>
          <p>The diagram shows the hosted demo deployment.</p>
          <a href="/qa-guide/system-architecture.png"><img className="cq-architecture" src="/qa-guide/system-architecture.png"
            alt="Hosted demo architecture, test execution and configuration diagram"/></a>
        </Panel>}
        {tab==="MCP setup" && <><Panel title="Playwright MCP in Codex">
          <p>Open the repository as a trusted Codex project and start a new session. <code>.codex/config.toml</code> registers Playwright MCP with an isolated Chrome session.</p>
          <p>Use <code>$qa-document-test-design</code> for source-backed cases in Codex. MCP inspects browser pages, and the workspace worker runs approved suites.</p>
          <div className="cq-toolbar">
            <a className="cq-link" href="https://learn.chatgpt.com/docs/extend/mcp">Codex MCP documentation</a>
            <a className="cq-link" href="https://github.com/microsoft/playwright-mcp">Playwright MCP documentation</a>
          </div>
        </Panel><Panel title="Read-only QA evidence MCP">
          <p>Connect an authorized local MCP host to a sanitized, read-only SQLite copy and one reviewed project. Tools return aggregate quality, repository index and AI usage evidence; they cannot run tests, edit data or change release settings.</p>
          <p className="cq-muted">Local stdio, pinned MCP protocol 2025-11-25. Operator setup required; no remote MCP server is exposed.</p>
          <pre className="cq-code">node commercial/ops/mcp-readonly.cjs</pre>
          <p className="cq-muted">Configuration: QA_MCP_DB_PATH and QA_MCP_PROJECT_ID. See commercial/ops/MCP-READONLY.md in the repository.</p>
        </Panel></>}
        {tab==="Skills" && (project ? <SkillsPanel key={project} project={project}/> :
          <Panel title="Select a project"><p>Select a project to manage its test design skill.</p></Panel>)}

        {admin && tab==="Requirements & AI" && (project
          ? <><RequirementsEditor key={project} project={project} onReview={(kind,cases,gaps)=>{
            select(kind==="api" ? "API Testing" : "Web Automation");
            setDraft(JSON.stringify(cases,null,2));
            setReviewGaps(gaps);
            setMessage("Review the draft and approve each case you want to run.");
          }}/><CoveragePanel key={project} project={project} request={request}/><KnowledgePanel key={project} project={project} request={request}/></>
          : <Panel title="Choose a project"><Button onClick={()=>select("Projects")}>Open projects</Button></Panel>)}

        {isTests(tab) && <div className="cq-switcher" role="group" aria-label="Test type">
          <button type="button" aria-pressed={tab==="Web Automation"} onClick={()=>{if (tab!=="Web Automation") select("Web Automation");}}>Browser</button>
          <button type="button" aria-pressed={tab==="API Testing"} onClick={()=>{if (tab!=="API Testing") select("API Testing");}}>API</button>
        </div>}
        {admin && isTests(tab) && project && <>
          {!draft && <Panel title="Run tests">{beginRun()}</Panel>}
          {!draft && <Panel title="Test suites" control={<Button secondary onClick={()=>{setEditor(null);setSelectedCases([]);setDraft(JSON.stringify(tab==="API Testing" ? [emptyRequest] : [{id:"web-home",name:"Show home heading",kind:"web",approved:false,steps:[{action:"goto",path:"/"},{action:"visible",target:{role:"heading",name:"Welcome"}}]}],null,2));}}>New suite</Button>}>
            {suites.map((item)=><button className="cq-row cq-record" key={string(item.id)} type="button"
              onClick={()=>{setEditor(item);setSelectedCases([]);setRunSuite(string(item.id));setDraft(JSON.stringify(decode(item.cases),null,2));}}><strong>{item.name}</strong><span>{item.tag} · {item.kind}</span></button>)}
            {!suites.length && <p className="cq-muted">No suites yet. Start with a requirement or create a suite here.</p>}
          </Panel>}
          {!draft && tab==="API Testing" && <ContractLab key={project} project={project} request={request}/>}
          {!draft && tab==="API Testing" && <details className="cq-panel cq-options"><summary>Import API requests</summary>
            <Form label="Load drafts" onSubmit={async(form)=>{
              const input=Object.fromEntries(form);
              const result=await act("import",input);
              setEditor(null);setDraft(JSON.stringify(result.cases,null,2));
              setMessage(result.warnings?.join(" ") || "Review the drafts before approving them.");
            }}>
              <Field name="format" label="Source format" options={["openapi","postman","curl"]} value="openapi"/>
              <Field name="source" label="Document or requirements" type="textarea" value={overview?.project.specification} required/>
            </Form>
          </details>}
          {draft && <Panel title="Review suite" control={<Button secondary onClick={()=>select(tab)}>Back to suites</Button>}>
            {reviewGaps.length>0 && <details open><summary>Missing details in the source</summary><ul>
              {reviewGaps.map((gap,index)=><li key={index}>{gap}</li>)}
            </ul></details>}
            {draftCases.length > 0 && <details className="cq-options"><summary>Risk &amp; file links</summary>
              {draftCases.map((test,index)=><div className="cq-row" key={index}><strong>{test.name}</strong><div className="cq-fields"><label className="cq-field">Risk<select value={test.risk||"normal"} onChange={event=>setDraft(JSON.stringify(draftCases.map((item,i)=>i===index?{...item,risk:event.target.value}:item),null,2))}><option>normal</option><option>high</option><option>critical</option></select></label><label className="cq-field">Affected paths (comma-separated)<input defaultValue={test.affectedPaths?.join(",")||""} onBlur={event=>setDraft(JSON.stringify(draftCases.map((item,i)=>i===index?{...item,affectedPaths:event.target.value.split(",").map(path=>path.trim()).filter(Boolean)}:item),null,2))}/></label></div></div>)}
            </details>}
            {draftCases.length > 0 && <fieldset className="cq-choices">
              <legend>Approve cases for execution</legend>
              {draftCases.map((test,index)=><div key={index}>
                <label className="cq-check">
                  <input type="checkbox" checked={test?.approved===true} disabled={!test || typeof test!=="object"} onChange={event=>{
                    const checked=event.target.checked;
                    setDraft(JSON.stringify(draftCases.map((item,position)=>position===index ? {...item,approved:checked} : item),null,2));
                  }}/>
                  <span>Approve {typeof test?.name==="string" && test.name ? test.name : `case ${index+1}`}</span>
                </label>
                {typeof test?.sourceEvidence==="string" && <small className="cq-muted">Source: {test.sourceEvidence}</small>}
              </div>)}
            </fieldset>}
            <div className="cq-form cq-insight">
              {(tab==="API Testing" || draftCases.some(test=>test.kind==="api")) && <ApiRequestBuilder cases={draftCases} onChange={cases=>setDraft(JSON.stringify(cases,null,2))}/>}
              {(tab==="Web Automation" || draftCases.some(test=>test.kind==="web")) && <BrowserStepBuilder cases={draftCases} onChange={cases=>setDraft(JSON.stringify(cases,null,2))}/>}
            </div>
            <details className="cq-options">
              <summary>Advanced JSON editor</summary>
              <label className="cq-field">Structured test cases<textarea rows={11} spellCheck={false} className="cq-code" value={draft} onChange={event=>setDraft(event.target.value)}/></label>
              <p className="cq-muted">Use <code>{"{{var:name}}"}</code> for variables and <code>{"{{secret:name}}"}</code> for credential references.</p>
            </details>
            <Form key={string(editor?.id)} label="Save suite" onSubmit={async(form)=>{
              let cases:TestDefinition[];
              try { cases=JSON.parse(draft); }
              catch { setError("Test definitions must be valid JSON.");return; }
              const result=await act("suite",{...Object.fromEntries(form),id:editor?.id,cases});
              setSelectedCases([]);setRunSuite(result.id);
              setEditor({id:result.id,cases:JSON.stringify(cases),name:idOf(form,"name"),tag:idOf(form,"tag"),kind:idOf(form,"kind")});
            }}>
              <div className="cq-fields">
                <Field name="name" label="Suite name" required value={editor?.name}/>
                <Field name="kind" label="Type" options={["api","web","both"]} value={editor?.kind || (tab==="API Testing"?"api":"web")}/>
                <Field name="tag" label="Tag" options={["smoke","regression"]} value={editor?.tag || "smoke"}/>
              </div>
            </Form>
            {editor?.cases && <details className="cq-options"><summary>Intelligent regression selection</summary>
              <p className="cq-muted">Paste changed repository paths, one per line. An approved case may specify risk and affectedPaths in the advanced editor. Unknown changes and stateful workflows select the full approved suite.</p>
              <label className="cq-field">Changed paths<textarea rows={4} value={impactPaths} onChange={event=>setImpactPaths(event.target.value)} placeholder="src/inventory/service.ts"/></label>
              <label className="cq-field">Indexed commit (optional)<input value={impactRevision} onChange={event=>setImpactRevision(event.target.value)} placeholder="Full snapshot commit SHA for import analysis"/></label>
              <Button secondary onClick={()=>void act("impact-selection",{suiteId:editor.id,paths:impactPaths.split("\n").map(path=>path.trim()).filter(Boolean),revision:impactRevision.trim()||undefined}).then(result=>{setSelectedCases(result.caseIds);setRunSuite(string(editor.id));setImpactNote(result.reason);}).catch(()=>{})}>Recommend affected tests</Button>
              {impactNote && <p>{impactNote}</p>}
            </details>}
            {editor?.cases && <details><summary>Select approved cases for this run</summary><div className="cq-choices">
              {decode<TestDefinition[]>(editor.cases).filter((test)=>test.approved).map(test=><label className="cq-check" key={test.id}><input type="checkbox" checked={selectedCases.includes(test.id)}
                onChange={(event)=>setSelectedCases(current=>event.target.checked?[...current,test.id]:current.filter((item)=>item!==test.id))}/>{test.name}</label>)}
            </div></details>}
          </Panel>}
          {draft && editor?.id && <Panel title="Run tests">{beginRun()}</Panel>}
        </>}

        {tab==="Test Results" && <>
          {overview && <details className="cq-panel cq-options">
            <summary>Filter runs</summary>
            <form className="cq-filter" onSubmit={event=>{
              event.preventDefault();
              const form=new FormData(event.currentTarget);
              setFilter({from:idOf(form,"from"),to:idOf(form,"to"),environment:idOf(form,"environment"),suite:idOf(form,"suite"),kind:idOf(form,"kind")});
            }}>
              <Field label="From" name="from" type="date" value={filter.from} required/>
              <Field label="Through" name="to" type="date" value={filter.to} required/>
              <label className="cq-field">Environment<select name="environment" defaultValue={filter.environment}><option value="">All environments</option>{overview.environments.map(item=><option key={string(item.id)} value={string(item.id)}>{item.name}</option>)}</select></label>
              <label className="cq-field">Suite<select name="suite" defaultValue={filter.suite}><option value="">All suites</option>{overview.suites.map(item=><option key={string(item.id)} value={string(item.id)}>{item.name}</option>)}</select></label>
              <label className="cq-field">Type<select name="kind" defaultValue={filter.kind}><option value="">API and web</option><option value="api">API</option><option value="web">Web</option></select></label>
              <Button secondary>Apply filters</Button>
            </form>
          </details>}
          <div className="cq-columns cq-results">
          <Panel title="Execution history">
            {!data?.runs.length && <p className="cq-muted">No execution history.</p>}
            {data?.runs.map((item)=><button type="button" className="cq-row cq-record" key={item.id} onClick={()=>openRun(item.id)}><span>{date(item.created)} · {item.kind.toUpperCase()}</span><strong>{item.status}</strong></button>)}
          </Panel>
          <Panel title={opened ? run?.status || "Loading execution…" : "Individual test results"}>
            {run && <><p className="cq-muted">{run.buildRef ? "Build: "+run.buildRef : "No build reference"} · {run.results.length}/{run.expected} checks recorded</p><progress className="cq-progress" max={Math.max(1,run.expected||0)} value={Math.min(run.results.length,run.expected||0)} aria-label="Execution progress"/></>}
            {run?.error && <p className="cq-error">{run.error}</p>}
            {run && admin && <div className="cq-toolbar">
              {["Queued","Running"].includes(run.status) && <Button secondary onClick={()=>void act("cancel",{id:run.id}).catch(()=>{})}>Cancel execution</Button>}
              {["Passed","Failed"].includes(run.status) && run.results.some((item)=>item.status==="failed") && <Button secondary onClick={()=>void act("rerun",{id:run.id}).then((item)=>openRun(item.id)).catch(()=>{})}>Rerun failures</Button>}
            </div>}
            {run?.results.map((item)=><details className="cq-test" key={item.id+item.profile}>
              <summary><span>{item.name}{item.profile && ` · ${item.profile}`}</span><span data-outcome={item.status}>{item.status}</span></summary>
              <p className="cq-muted">{item.duration} ms {item.statusCode ? ` · HTTP ${item.statusCode} · ${item.size || 0} bytes` : ""}</p>
              {item.message && <p>{item.message}</p>}
              {item.assertions.map((check,index)=><div className="cq-row" key={index}><span>{check.label}</span><span>{check.passed?"Pass":"Fail"}</span></div>)}
              {item.headers && <pre className="cq-code">{JSON.stringify(item.headers,null,2)}</pre>}
              {item.preview !== undefined && <pre className="cq-code">{JSON.stringify(item.preview,null,2)}</pre>}
              <div className="cq-toolbar">
                {[item.artifact,item.trace].filter(Boolean).map((name)=><a key={name} className="cq-link" href={`${endpoint}evidence/${run.id}/${name}?project=${project}`}>{name?.endsWith(".png")?"Download screenshot":"Download trace"}</a>)}
                {admin && item.status==="failed" && <Button secondary onClick={()=>void act("defect",{runId:run.id,caseId:item.id}).catch(()=>{})}>Draft bug</Button>}
              </div>
            </details>)}
            {opened && !run?.results.length && <p className="cq-muted">No case results yet.</p>}
          </Panel>
          </div>
        </>}

        {admin && tab==="Schedules" && project && <>
          <Panel title="Regression schedules" control={<Button secondary onClick={()=>setEditor({})}>New schedule</Button>}>
            {!overview?.schedules.length && <p className="cq-muted">No schedules yet.</p>}
            {overview?.schedules.map((item)=><div className="cq-row" key={string(item.id)}>
              <button className="cq-link" type="button" onClick={()=>setEditor(item)}>{item.name}</button>
              <span>{item.enabled===1 ? "Enabled" : "Paused"} {item.enabled===1 ? " · Next "+date(item.next_at) : ""} · Last {date(item.last_at)}{item.last_result ? ` (${item.last_result})` : ""}</span>
              <Button secondary onClick={()=>void act("schedule-run",{id:item.id}).then((result)=>openRun(result.id)).catch(()=>{})}>Run now</Button>
              <Button secondary onClick={()=>{if (window.confirm("Delete this schedule? Execution history is kept.")) void act("schedule-delete",{id:item.id}).catch(()=>{});}}>Delete</Button>
            </div>)}
          </Panel>
          <Panel title={editor?.id ? "Edit regression schedule" : "Create regression schedule"}>
            <Form key={string(editor?.id)} onSubmit={async(form)=>{
              const values=Object.fromEntries(form);
              const [hour,minute]=idOf(form,"time").split(":").map(Number);
              const times:Record<string,string>={Daily:`${minute} ${hour} * * *`,Weekly:`${minute} ${hour} * * 1`,Monthly:`${minute} ${hour} 1 * *`};
              await act("schedule",{...values,id:editor?.id,cron:times[idOf(form,"frequency")] || form.get("cron"),
                retries:Number(form.get("retries")),timeout:Number(form.get("timeout")),enabled:form.get("enabled")==="on",report:form.get("report")==="on"});
              setEditor(null);
            }}>
              <div className="cq-fields">
                <Field label="Schedule name" name="name" value={editor?.name} required/>
                <Field label="Frequency" name="frequency" options={["Daily","Weekly","Monthly","Custom"]} value={editor ? "Custom" : "Daily"}/>
                <Field label="Execution time for preset" name="time" type="time" value="09:00" required/>
                <Field label="Custom cron expression" name="cron" value={editor?.cron || "0 9 * * *"}/>
                <Field label="Timezone" name="timezone" value={editor?.timezone || "UTC"} required/>
                <label className="cq-field">Environment<select name="environmentId" defaultValue={string(editor?.environment_id)}>{overview?.environments.map((item)=><option value={string(item.id)} key={string(item.id)}>{item.name}</option>)}</select></label>
                <label className="cq-field">Test suite<select name="suiteId" defaultValue={string(editor?.suite_id)}>{overview?.suites.map((item)=><option value={string(item.id)} key={string(item.id)}>{item.name}</option>)}</select></label>
                <Field label="Infrastructure retries (0–2)" name="retries" type="number" value={editor?.retries ?? 1} required/>
                <Field label="Timeout in seconds" name="timeout" type="number" value={editor?.timeout ?? 180} required/>
              </div>
              <label className="cq-check"><input type="checkbox" name="enabled" defaultChecked={editor?.enabled!==0}/> Enable schedule</label>
              <label className="cq-check"><input type="checkbox" name="report" defaultChecked={Boolean(editor?.report)}/> Generate an internal PDF draft</label>
            </Form>
          </Panel>
        </>}

        {tab==="Bugs" && <>{project && <FailurePanel key={project} project={project} request={request} onRun={openRun} onDefect={()=>void request("overview?"+query()).then(setOverview).catch(err=>setError(err.message))}/>}<Panel title={admin ? "Bug review" : "Approved defects"}>
          {!overview?.defects.length && <p className="cq-muted">No defects to review.</p>}
          {overview?.defects.map((item)=><details className="cq-test" key={string(item.id)}>
            <summary><strong>{item.title}</strong><span>{item.severity} · {item.status}</span></summary>
            <button type="button" className="cq-link" onClick={()=>openRun(string(item.run_id))}>View execution evidence</button>
            {item.evidence?.map(evidence=><div className="cq-row" key={evidence.run_id+evidence.case_id+evidence.profile}><span>{evidence.case_id} · {evidence.profile||"API"}</span><button className="cq-link" onClick={()=>openRun(evidence.run_id)}>View linked run</button></div>)}
            {admin && <Form label="Save bug review" onSubmit={async(form)=>{await act("defect-update",{...Object.fromEntries(form),id:item.id,approved:form.get("approved")==="on"});}}>
              <div className="cq-fields">
                <Field label="Severity" name="severity" options={["critical","high","medium","low"]} value={item.severity}/>
                <Field label="Classification" name="classification" options={["application defect","automation defect","environment issue","test data issue","network issue","unknown"]} value={item.classification}/>
                <Field label="Status" name="status" options={["open","closed"]} value={item.status}/>
              </div>
              <label className="cq-check"><input type="checkbox" name="approved" defaultChecked={Boolean(item.approved)}/> Confirm defect</label>
            </Form>}
          </details>)}
        </Panel></>}

        {tab==="Reports" && <>
          {project && overview && <><GatePanel key={project} project={project} request={request} environments={overview.environments.map(item=>({id:string(item.id),name:string(item.name)}))} suites={overview.suites.map(item=>({id:string(item.id),name:string(item.name)}))} onRun={openRun}/><PerformancePanel key={"perf:"+project} project={project} request={request} environments={overview.environments.map(item=>({id:string(item.id),name:string(item.name)}))} suites={overview.suites.map(item=>({id:string(item.id),name:string(item.name)}))}/><AIMetricsPanel key={project} project={project} request={request}/><SecurityPosture key={"security:"+project} project={project} request={request}/></>}
          {admin && project && <Panel title="Generate a quality report">
            <Form label="Generate draft PDF" onSubmit={async(form)=>{
              const kind=idOf(form,"kind");
              const result=await act("report",{title:form.get("title"),filters:{
                from:Date.parse(idOf(form,"from")),to:Date.parse(idOf(form,"to"))+86_400_000-1,
                ...(kind ? {kind} : {}),...(filter.environment ? {environment:filter.environment} : {}),
                ...(form.get("suite") ? {suite:form.get("suite")} : {}),
              }});
              setReportPreview(await request(`report/${result.id}?project=${project}&preview=1`));
            }}>
              <div className="cq-fields">
                <Field label="Report title" name="title" value="Weekly Quality Report" required/>
                <label className="cq-field">Test suite<select aria-label="Test suite" name="suite" defaultValue={filter.suite}><option value="">All suites</option>
                  {overview?.suites.map(item=><option key={string(item.id)} value={string(item.id)}>{item.name}</option>)}
                </select></label>
              </div>
              <details className="cq-options">
                <summary>Report filters</summary>
                <div className="cq-fields">
                  <Field label="From" name="from" type="date" value={filter.from} required/>
                  <Field label="Through" name="to" type="date" value={filter.to} required/>
                  <label className="cq-field">Scope<select name="kind" defaultValue={filter.kind}><option value="">API and browser</option><option value="api">API automation</option><option value="web">Web regression</option></select></label>
                </div>
              </details>
            </Form>
          </Panel>}
          {reportPreview && <Panel title="Report preview" control={<Button secondary onClick={()=>setReportPreview(null)}>Close preview</Button>}>
            <h3>{reportPreview.title}</h3><p>{reportPreview.data.readiness} · {reportPreview.data.explanation}</p>
            <p>{reportPreview.data.passed} passed · {reportPreview.data.failed} failed · {reportPreview.data.skipped} skipped</p>
          </Panel>}
          <Panel title="Report history">
            {!overview?.reports.length && <p className="cq-muted">No available reports.</p>}
            {overview?.reports.map((item)=><div className="cq-row" key={string(item.id)}>
              <div><strong>{item.title}</strong><p className="cq-muted">{date(item.created)}</p></div>
              <div className="cq-toolbar">
                <button className="cq-link" type="button" onClick={()=>void request(`report/${item.id}?project=${project}&preview=1`).then(setReportPreview).catch(err=>setError(err.message))}>Preview</button>
                <a className="cq-link" href={reportLink(project,item.id)} target="_blank" rel="noreferrer" download>Download PDF</a>
                {admin && <Button secondary onClick={()=>void act("regenerate",{id:item.id}).catch(()=>{})}>Regenerate</Button>}
              </div>
            </div>)}
          </Panel>
        </>}

        {admin && overview?.history?.length && tab==="Projects" ? <Panel title="Project audit">
          {overview.history.map((item,index)=><div className="cq-row" key={index}><strong>{item.action.replaceAll("_"," ")}</strong><span>{date(item.recorded)}</span></div>)}
        </Panel> : null}
        {admin && !project && !["Overview","Projects","Architecture","MCP setup","Skills","Requirements & AI"].includes(tab) && <Panel title="Choose a project"><Button onClick={()=>select("Projects")}>Open projects</Button></Panel>}
      </div>
    </main>
  </div>;
}
