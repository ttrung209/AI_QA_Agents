"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Activity, CalendarClock, ClipboardList, FileText, Gauge, Layers3, LogOut, Menu, Plus, Settings2, Sparkles, Users } from "lucide-react";
import type { Result, TestDefinition } from "@/lib/commercial/definitions";
import { ApiRequestBuilder } from "./ApiRequestBuilder";
import type { ReportData } from "@/lib/commercial/report";

type RecordData = Record<string, string | number | boolean | undefined>;
type Session = { actor: { email:string; role:"admin"|"customer" }; projects:RecordData[]; customers:RecordData[] };
type Overview = {
  project:RecordData; environments:RecordData[]; suites:RecordData[]; schedules:RecordData[];
  reports:RecordData[]; defects:RecordData[]; data:ReportData;
  counts?:{activeCustomers:number;activeProjects:number};
  history?: { action:string;actor:string;recorded:number }[];
};
type RunDetail = { id:string; status:string; results:Result[]; error?:string };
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
async function logoData(form:FormData) {
  const file=form.get("logoFile");
  if (!(file instanceof File) || !file.size) return form.get("logo");
  if (file.type!=="image/png" || file.size>98_000) throw new Error("Use a PNG logo under 96 KB.");
  return new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result));
    reader.onerror=()=>reject(new Error("The logo could not be read."));
    reader.readAsDataURL(file);
  });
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
  const [invite,setInvite]=useState("");
  const [error,setError]=useState("");
  useEffect(()=>setInvite(new URLSearchParams(location.hash.slice(1)).get("invite") || ""),[]);
  return <main className="cq-login"><div className="cq-brand">QA<span>.AI</span></div><Panel title={invite ? "Accept your project invitation" : "Sign in"}>
    <p>{invite ? "Set a password to activate your account." : "Access your QA workspace and test results."}</p>
    {error && <p className="cq-error" role="alert">{error}</p>}
    <Form label={invite ? "Accept invitation" : "Sign in"} onSubmit={async (form)=>{
      try {
        await request(invite ? "accept" : "login",invite ? {token:invite,password:form.get("password")} : Object.fromEntries(form));
        history.replaceState(null,"",location.pathname);
        await onSession();
      } catch (failure) { setError((failure as Error).message); }
    }}>
      {!invite && <Field name="email" label="Email" type="email" required/>}
      <Field name="password" label="Password" type="password" required/>
    </Form>
    {invite && <Button secondary onClick={()=>setInvite("")}>Sign in with an existing account</Button>}
  </Panel></main>;
}

const NAV = [
  ["Dashboard",Gauge],["Customers",Users],["Projects",Layers3],["Environments",Settings2],
  ["Requirements & AI",Sparkles],
  ["API Testing",ClipboardList],["Web Automation",Activity],["Test Results",Activity],
  ["Schedules",CalendarClock],["Bugs",ClipboardList],["Reports",FileText],
] as const;
type Tab = typeof NAV[number][0];
const customerTabs = ["Dashboard","Test Results","Bugs","Reports"];
const defaultFilters={from:day(-30),to:day(),environment:"",suite:"",kind:""};
const emptyRequest: TestDefinition={
  id:"api-request",name:"Check endpoint",kind:"api",approved:false,method:"GET",path:"/health",
  assertions:[{kind:"status",value:200}],
};

function RequirementsEditor({project,onReview}:{project:string;onReview:(kind:"api"|"web",cases:TestDefinition[])=>void}) {
  const [source,setSource]=useState<string|null>(null);
  const [kind,setKind]=useState<"api"|"web">("api");
  const [provider,setProvider]=useState("");
  const [apiKey,setApiKey]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const mounted=useRef(false);

  useEffect(()=>{
    mounted.current=true;
    let active=true;
    request("requirements?"+new URLSearchParams({project})).then(value=>{
      if (active) setSource(value.source);
    }).catch(failure=>{ if (active) setError(failure.message); });
    return ()=>{ active=false; mounted.current=false; };
  },[project]);

  async function save(generate:boolean) {
    if (source===null || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request("requirements",{projectId:project,source});
      if (!mounted.current) return;
      if (generate) {
        const credentials:Record<string,string>=provider ? {"x-ai-provider":provider,"x-ai-api-key":apiKey.trim()} : {};
        const result=await request("ai-drafts",{projectId:project,source,kind},credentials);
        if (mounted.current) onReview(kind,result.cases);
      } else setMessage("Requirement saved to this project.");
    } catch (failure) {
      if (mounted.current) setError((failure as Error).message);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  return <Panel title="Draft tests from a project requirement">
    <p>Save the requirement to this project, draft functional checks, then review and approve the cases before execution. Omit credentials and sensitive data.</p>
    {error && <p role="alert" className="cq-error">{error}</p>}
    {message && <p role="status" className="cq-muted">{message}</p>}
    {source===null ? (!error && <p>Loading requirement…</p>) : <div className="cq-form">
      <label className="cq-field">Requirement<textarea rows={7} maxLength={24000} value={source} disabled={busy} onChange={event=>setSource(event.target.value)}/></label>
      <label className="cq-field">Draft type<select aria-label="Draft type" value={kind} disabled={busy} onChange={event=>setKind(event.target.value==="web" ? "web" : "api")}>
        <option value="api">API checks</option><option value="web">Playwright browser checks</option>
      </select></label>
      <details>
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
    </div>}
  </Panel>;
}

export function CommercialWorkspace() {
  const [session,setSession]=useState<Session|null>();
  const [pendingInvite,setPendingInvite]=useState(false);
  const [tab,setTab]=useState<Tab>("Dashboard");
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
  const [invite,setInvite]=useState("");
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

  useEffect(()=>{setPendingInvite(Boolean(new URLSearchParams(location.hash.slice(1)).get("invite")));void loadSession();},[loadSession]);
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
      const sessionActions=["customer","project","demo"];
      if (sessionActions.includes(action)) await loadSession();
      if (project && !sessionActions.includes(action)) setOverview(await request("overview?"+query()));
      setMessage("Saved.");
      return result;
    } catch (failure) { setError((failure as Error).message); throw failure; }
  };
  function select(next:Tab) {
    setTab(next);setMenu(false);setEditor(null);setDraft("");setSelectedCases([]);setError("");setMessage("");setInvite("");setReportPreview(null);
  }
  function changeProject(value:string) {
    setOverview(null);setProject(value);setOpened("");setRun(null);setFilter(defaultFilters);
    select("Dashboard");
  }
  function openRun(id:string) { setOpened(id);setRun(null);select("Test Results"); }
  const idOf=(form:FormData,name:string)=>string(form.get(name));
  const runForm=async (form:FormData,selection:string[] = [])=>{
    const result=await act("run",{environmentId:form.get("environment"),suiteId:form.get("suite"),selection,
      profiles:form.get("profiles")==="both" ? ["desktop","mobile"] : [form.get("profiles") || "desktop"]});
    openRun(result.id);
  };

  if (session===undefined) return <main className="cq-login">Loading workspace…</main>;
  if (!session || pendingInvite) return <Login onSession={async ()=>{setPendingInvite(false);await loadSession();}}/>;
  const data=overview?.data;
  const projectName=overview?.project.name;
  const adminTabs=admin ? NAV : NAV.filter(([label])=>customerTabs.includes(label));
  const metrics=data ? [
    ["Cases with results",data.cases],["Tests executed",data.passed+data.failed],["Passed",data.passed],["Failed",data.failed],
    ["Skipped",data.skipped],["Pass rate",data.passRate===null ? "—" : `${data.passRate}%`],["Open critical defects",data.critical],
    ["Last execution",date(data.runs[0]?.created)],["Next execution",date(overview?.schedules.find((item)=>item.enabled===1)?.next_at)],
  ] : [];
  const beginRun=()=>{
    if (!overview?.suites.length || !overview.environments.length) return <p className="cq-muted">Add an environment and an approved test suite to start a run.</p>;
    return <Form label={selectedCases.length ? "Run selected cases" : "Run suite"} onSubmit={(form)=>runForm(form,selectedCases)}>
      <div className="cq-fields">
        <label className="cq-field">Environment<select name="environment">{overview.environments.map((item)=><option key={string(item.id)} value={string(item.id)}>{item.name}</option>)}</select></label>
        <label className="cq-field">Test suite<select aria-label="Test suite" key={string(editor?.id)} name="suite" defaultValue={string(editor?.id)} onChange={()=>setSelectedCases([])}>{overview.suites.map((item)=><option key={string(item.id)} value={string(item.id)}>{item.name}</option>)}</select></label>
        <Field label="Browser profiles" name="profiles" options={["both","desktop","mobile"]} value="both"/>
      </div>
      {selectedCases.length>0 && <p>{selectedCases.length} cases selected <button type="button" className="cq-link" onClick={()=>setSelectedCases([])}>Clear selection</button></p>}
    </Form>;
  };

  return <div className="cq-shell">
    <aside className={menu ? "cq-sidebar opened" : "cq-sidebar"}>
      <div className="cq-brand">QA<span>.AI</span></div>
      <nav aria-label="QA Workspace">
        {adminTabs.map(([label,Icon])=><button type="button" key={label} aria-current={tab===label ? "page" : undefined}
          onClick={()=>select(label)}><Icon size={17}/>{label}</button>)}
      </nav>
      <a className="cq-link" href="/qa-guide.html">Product guide</a>
      {admin && <a className="cq-link" href="/assistant">Legacy assistant &amp; roadmap</a>}
    </aside>
    <main className="cq-main">
      <header className="cq-top">
        <button type="button" className="cq-menu cq-button secondary" aria-label="Toggle menu" aria-expanded={menu} onClick={()=>setMenu(!menu)}><Menu size={18}/></button>
        <label className="cq-field cq-switch">Project
          <select aria-label="Project" value={project} onChange={(event)=>changeProject(event.target.value)}>
            {!session.projects.length && <option value="">No projects</option>}
            {session.projects.map((item)=><option key={string(item.id)} value={string(item.id)}>{item.company} / {item.name}</option>)}
          </select>
        </label>
        <div className="cq-account"><span>{session.actor.email}</span><Button secondary onClick={()=>void request("logout",{}).then(()=>{setSession(null);changeProject("");})}><LogOut size={16}/> Sign out</Button></div>
      </header>
      <div className="cq-content">
        <div className="cq-heading"><h1>{tab}</h1>{Boolean(overview?.project.demo) && <span className="cq-pill">Synthetic demo</span>}</div>
        {error && <p role="alert" className="cq-error">{error}</p>}
        {message && <p role="status" className="cq-muted">{message}</p>}
        {admin && tab==="Dashboard" && <div className="cq-toolbar">
          <Button onClick={()=>void act("demo").then((result)=>changeProject(result.id)).catch(()=>{})}><Plus size={16}/> Open Demo Commerce</Button>
          {overview?.counts && <span className="cq-muted">{overview.counts.activeCustomers} active customers · {overview.counts.activeProjects} active projects</span>}
        </div>}

        {tab==="Dashboard" && !data && <Panel title="Project overview"><p className="cq-muted">{project ? "Loading project…" : "Select a project to view quality results."}</p></Panel>}
        {tab==="Dashboard" && overview && data && <>
          <form className="cq-panel cq-filter" onSubmit={(event)=>{
            event.preventDefault();const form=new FormData(event.currentTarget);
            const range=idOf(form,"range");
            setFilter({from:range==="custom" ? idOf(form,"from") : day(-Number(range)),to:range==="custom" ? idOf(form,"to") : day(),
              environment:idOf(form,"environment"),suite:idOf(form,"suite"),kind:idOf(form,"kind")});
          }}>
            <Field label="Period" name="range" options={["7","30","90","custom"]} value="30"/>
            <Field label="From" name="from" type="date" value={filter.from} required/>
            <Field label="Through" name="to" type="date" value={filter.to} required/>
            <label className="cq-field">Environment<select name="environment" defaultValue={filter.environment}><option value="">All environments</option>{overview.environments.map((item)=><option key={string(item.id)} value={string(item.id)}>{item.name}</option>)}</select></label>
            <label className="cq-field">Suite<select name="suite" defaultValue={filter.suite}><option value="">All suites</option>{overview.suites.map((item)=><option key={string(item.id)} value={string(item.id)}>{item.name}</option>)}</select></label>
            <label className="cq-field">Type<select name="kind" defaultValue={filter.kind}><option value="">API and web</option><option value="api">API</option><option value="web">Web</option></select></label>
            <Button secondary>Apply filters</Button>
          </form>
          <section className="cq-readiness"><p className="cq-eyebrow">{projectName}</p><h2>{data.readiness}</h2><p>{data.explanation}</p></section>
          <div className="cq-metrics">{metrics.map(([title,number])=><button type="button" onClick={()=>select(title==="Open critical defects" ? "Bugs" : "Test Results")} key={title}><span>{title}</span><strong>{number}</strong></button>)}</div>
          <div className="cq-columns">
            <Panel title="Execution trends">
              {data.runs.length ? [...data.runs].reverse().slice(-8).map((item)=>{
                const total=item.counts.passed+item.counts.failed;
                return <button type="button" className="cq-trend" key={item.id} onClick={()=>openRun(item.id)}>
                  <span>{date(item.created)}</span><meter min={0} max={1} value={total ? item.counts.passed/total : 0}/><span>{total ? `${Math.round(item.counts.passed/total*100)}%` : "—"}</span></button>;
              }):<p className="cq-muted">No real executions match this date range.</p>}
            </Panel>
            <Panel title="API and web results">
              {(["api","web"] as const).map((kind)=>{
                const group=data.results.filter((item)=>item.kind===kind);
                return <div key={kind} className="cq-row"><strong>{kind.toUpperCase()}</strong><span>{group.filter((item)=>item.status==="passed").length} passed · {group.filter((item)=>item.status==="failed").length} failed</span></div>;
              })}
            </Panel>
          </div>
          <div className="cq-columns">
            <Panel title="Recent failures">{data.results.filter((item)=>item.status==="failed").slice(0,6).map((item)=><button className="cq-link cq-block" type="button" key={item.runId+item.id+item.profile} onClick={()=>openRun(item.runId)}>{item.name}</button>)}
              {!data.failed && <p className="cq-muted">No failed cases in scope.</p>}</Panel>
            <Panel title="Upcoming schedules">{overview.schedules.filter((item)=>item.enabled===1).slice(0,5).map((item)=><div className="cq-row" key={string(item.id)}><span>{item.name}</span><span>{date(item.next_at)}</span></div>)}
              {!overview.schedules.some((item)=>item.enabled===1) && <p className="cq-muted">No enabled schedule.</p>}</Panel>
          </div>
          <div className="cq-columns">
            <Panel title="Execution duration">
              {data.runs.filter((item)=>item.started && item.finished).slice(0,6).map((item)=><button key={item.id} type="button" className="cq-row cq-record" onClick={()=>openRun(item.id)}>
                <span>{date(item.created)}</span><strong>{(((item.finished || 0)-(item.started || 0))/1000).toFixed(1)} s</strong>
              </button>)}
              {!data.runs.some((item)=>item.started && item.finished) && <p className="cq-muted">No completed durations.</p>}
            </Panel>
            <Panel title="Open defects by severity">
              {["critical","high","medium","low"].map((level)=><button className="cq-row cq-record" type="button" key={level} onClick={()=>select("Bugs")}>
                <span className="capitalize">{level}</span><strong>{data.defects.filter((item)=>item.severity===level&&item.status==="open").length}</strong>
              </button>)}
            </Panel>
          </div>
          <Panel title="Published reports">
            {overview.reports.filter((item)=>item.status==="published").slice(0,5).map(item=><a key={string(item.id)} className="cq-link cq-block" href={reportLink(project,item.id)} target="_blank" rel="noreferrer">{item.title}</a>)}
            {!overview.reports.some((item)=>item.status==="published") && <p className="cq-muted">No published reports.</p>}
          </Panel>
        </>}

        {admin && tab==="Customers" && <div className="cq-columns">
          <Panel title="Customers" control={<Button secondary onClick={()=>setEditor({})}>New customer</Button>}>
            {session.customers.map((item)=><button type="button" className="cq-row cq-record" key={string(item.id)} onClick={()=>setEditor(item)}><strong>{item.name}</strong><span>{item.status}</span></button>)}
            {!session.customers.length && <p className="cq-muted">No customers yet.</p>}
          </Panel>
          <Panel title={editor?.id ? "Edit customer" : "Create customer"}>
            <Form key={string(editor?.id)} onSubmit={async (form)=>{const input=Object.fromEntries(form);
              try { input.logo=String(await logoData(form) || ""); } catch (failure) { setError((failure as Error).message);return; }
              delete input.logoFile;
              await act("customer",{...input,id:editor?.id});setEditor(null);}}>
              <div className="cq-fields">
                <Field label="Company name" name="name" value={editor?.name} required/>
                <Field label="Company logo URL or stored PNG" name="logo" value={editor?.logo}/>
                <label className="cq-field">Upload PNG logo<input name="logoFile" type="file" accept="image/png"/></label>
                <Field label="Contact person" name="contact" value={editor?.contact}/>
                <Field label="Contact email" name="email" type="email" value={editor?.email}/>
                <Field label="Country" name="country" value={editor?.country}/>
                <Field label="Timezone" name="timezone" value={editor?.timezone || "UTC"} required/>
                <Field label="Status" name="status" value={editor?.status || "trial"} options={["active","trial","inactive"]}/>
              </div>
              <Field label="Internal notes" name="notes" type="textarea" value={editor?.notes}/>
            </Form>
          </Panel>
        </div>}

        {admin && tab==="Projects" && <>
          <Panel title="Projects" control={<Button secondary onClick={()=>setEditor({})}>New project</Button>}>
            {session.projects.map((item)=><button type="button" className="cq-row cq-record" key={string(item.id)}
              onClick={()=>void request(`overview?project=${item.id}`).then((res)=>setEditor(res.project)).catch((err)=>setError(err.message))}><strong>{item.name}</strong><span>{item.company} · {item.status}</span></button>)}
          </Panel>
          <Panel title={editor?.id ? "Edit project" : "Create project"}>
            <Form key={string(editor?.id)} onSubmit={async(form)=>{
              const result=await act("project",{...Object.fromEntries(form),id:editor?.id,minPassRate:Number(form.get("minPassRate"))});
              changeProject(result.id);
            }}>
              <div className="cq-fields">
                <label className="cq-field">Customer<select name="customerId" required defaultValue={string(editor?.customer_id)}>{session.customers.map((item)=><option key={string(item.id)} value={string(item.id)}>{item.name}</option>)}</select></label>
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
          {project && <Panel title="Invite a customer to the selected project">
            {invite && <label className="cq-field">One-time invite link<input readOnly value={invite} onFocus={(event)=>event.target.select()}/></label>}
            <Form label="Create invite link" onSubmit={async(form)=>{
              const result=await act("invite",{email:form.get("email")});
              setInvite(`${location.origin}/#invite=${result.token}`);
            }}><Field label="Customer email" name="email" type="email" required/></Form>
          </Panel>}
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

        {admin && tab==="Requirements & AI" && (project
          ? <RequirementsEditor key={project} project={project} onReview={(kind,cases)=>{
            select(kind==="api" ? "API Testing" : "Web Automation");
            setDraft(JSON.stringify(cases,null,2));
            setMessage("Review the draft and approve each case you want to run.");
          }}/>
          : <Panel title="Select a project"><p>Create or select a project to save requirements and generate drafts.</p></Panel>)}

        {admin && (tab==="API Testing" || tab==="Web Automation") && project && <>
          <Panel title="Test suites" control={<Button secondary onClick={()=>{setEditor(null);setSelectedCases([]);setDraft(JSON.stringify(tab==="API Testing" ? [emptyRequest] : [{id:"web-home",name:"Show home heading",kind:"web",approved:false,steps:[{action:"goto",path:"/"},{action:"visible",target:{role:"heading",name:"Welcome"}}]}],null,2));}}>New suite</Button>}>
            {overview?.suites.filter((item)=>["both",tab==="API Testing" ? "api" : "web"].includes(string(item.kind))).map((item)=><button className="cq-row cq-record" key={string(item.id)} type="button"
              onClick={()=>{setEditor(item);setSelectedCases([]);setDraft(JSON.stringify(decode(item.cases),null,2));}}><strong>{item.name}</strong><span>{item.tag} · {item.kind}</span></button>)}
          </Panel>
          {tab==="API Testing" && <Panel title="Import API requests">
            <Form label="Load drafts" onSubmit={async(form)=>{
              const input=Object.fromEntries(form);
              const result=await act("import",input);
              setEditor(null);setDraft(JSON.stringify(result.cases,null,2));
              setMessage(result.warnings?.join(" ") || "Review the drafts before approving them.");
            }}>
              <Field name="format" label="Source format" options={["openapi","postman","curl"]} value="openapi"/>
              <Field name="source" label="Document or requirements" type="textarea" value={overview?.project.specification} required/>
            </Form>
          </Panel>}
          {draft && <Panel title="Review and edit test definitions">
            {tab==="API Testing" && <ApiRequestBuilder cases={draftCases} onChange={(cases)=>setDraft(JSON.stringify(cases,null,2))}/>}
            {draftCases.length > 0 && <fieldset className="cq-choices">
              <legend>Approve cases for execution</legend>
              {draftCases.map((test,index)=><label className="cq-check" key={index}>
                <input type="checkbox" checked={test?.approved===true} disabled={!test || typeof test!=="object"} onChange={event=>{
                  const checked=event.target.checked;
                  setDraft(JSON.stringify(draftCases.map((item,position)=>position===index ? {...item,approved:checked} : item),null,2));
                }}/>
                <span>Approve {typeof test?.name==="string" && test.name ? test.name : `case ${index+1}`}</span>
              </label>)}
            </fieldset>}
            <Form key={string(editor?.id)} label="Save suite" onSubmit={async(form)=>{
              let cases:TestDefinition[];
              try { cases=JSON.parse(draft); }
              catch { setError("Test definitions must be valid JSON.");return; }
              const result=await act("suite",{...Object.fromEntries(form),id:editor?.id,cases});
              setEditor({id:result.id,cases:JSON.stringify(cases),name:idOf(form,"name"),tag:idOf(form,"tag"),kind:idOf(form,"kind")});
            }}>
              <div className="cq-fields">
                <Field name="name" label="Suite name" required value={editor?.name}/>
                <Field name="kind" label="Type" options={["api","web","both"]} value={editor?.kind || (tab==="API Testing"?"api":"web")}/>
                <Field name="tag" label="Tag" options={["smoke","regression"]} value={editor?.tag || "smoke"}/>
              </div>
              <label className="cq-field">Structured test cases<textarea rows={11} spellCheck={false} className="cq-code" value={draft} onChange={(event)=>setDraft(event.target.value)}/></label>
              <p className="cq-muted">Review the assertions before approving a case. Use workspace variables with <code>{"{{var:name}}"}</code> and credential references with <code>{"{{secret:name}}"}</code>.</p>
            </Form>
            {editor?.cases && <details><summary>Select approved cases for this run</summary><div className="cq-choices">
              {decode<TestDefinition[]>(editor.cases).filter((test)=>test.approved).map(test=><label className="cq-check" key={test.id}><input type="checkbox" checked={selectedCases.includes(test.id)}
                onChange={(event)=>setSelectedCases(current=>event.target.checked?[...current,test.id]:current.filter((item)=>item!==test.id))}/>{test.name}</label>)}
            </div></details>}
          </Panel>}
          <Panel title="Execute against the selected environment">{beginRun()}</Panel>
        </>}

        {tab==="Test Results" && <div className="cq-columns cq-results">
          <Panel title="Execution history">
            {!data?.runs.length && <p className="cq-muted">No execution history.</p>}
            {data?.runs.map((item)=><button type="button" className="cq-row cq-record" key={item.id} onClick={()=>openRun(item.id)}><span>{date(item.created)} · {item.kind.toUpperCase()}</span><strong>{item.status}</strong></button>)}
          </Panel>
          <Panel title={opened ? run?.status || "Loading execution…" : "Individual test results"}>
            {run?.error && <p className="cq-error">{run.error}</p>}
            {run && admin && <div className="cq-toolbar">
              {["Queued","Running"].includes(run.status) && <Button secondary onClick={()=>void act("cancel",{id:run.id}).catch(()=>{})}>Cancel execution</Button>}
              {run.results.some((item)=>item.status==="failed") && <Button secondary onClick={()=>void act("rerun",{id:run.id}).then((item)=>openRun(item.id)).catch(()=>{})}>Rerun failures</Button>}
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
            {opened && !run?.results.length && <p className="cq-muted">No case results have arrived yet.</p>}
          </Panel>
        </div>}

        {admin && tab==="Schedules" && project && <>
          <Panel title="Regression schedules" control={<Button secondary onClick={()=>setEditor({})}>New schedule</Button>}>
            {!overview?.schedules.length && <p className="cq-muted">No schedules yet.</p>}
            {overview?.schedules.map((item)=><div className="cq-row" key={string(item.id)}>
              <button className="cq-link" type="button" onClick={()=>setEditor(item)}>{item.name}</button>
              <span>{item.enabled===1 ? "Enabled" : "Paused"} · Next {date(item.next_at)} · Last {date(item.last_at)}{item.last_result ? ` (${item.last_result})` : ""}</span>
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

        {tab==="Bugs" && <Panel title={admin ? "Bug review" : "Approved defects"}>
          {!overview?.defects.length && <p className="cq-muted">No defects to review.</p>}
          {overview?.defects.map((item)=><details className="cq-test" key={string(item.id)}>
            <summary><strong>{item.title}</strong><span>{item.severity} · {item.status}</span></summary>
            <button type="button" className="cq-link" onClick={()=>openRun(string(item.run_id))}>View execution evidence</button>
            {admin && <Form label="Save bug review" onSubmit={async(form)=>{await act("defect-update",{...Object.fromEntries(form),id:item.id,approved:form.get("approved")==="on"});}}>
              <div className="cq-fields">
                <Field label="Severity" name="severity" options={["critical","high","medium","low"]} value={item.severity}/>
                <Field label="Classification" name="classification" options={["application defect","automation defect","environment issue","test data issue","network issue","unknown"]} value={item.classification}/>
                <Field label="Status" name="status" options={["open","closed"]} value={item.status}/>
              </div>
              <label className="cq-check"><input type="checkbox" name="approved" defaultChecked={Boolean(item.approved)}/> Approve for customer visibility</label>
            </Form>}
          </details>)}
        </Panel>}

        {tab==="Reports" && <>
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
                <Field label="From" name="from" type="date" value={filter.from} required/>
                <Field label="Through" name="to" type="date" value={filter.to} required/>
                <label className="cq-field">Test suite<select aria-label="Test suite" name="suite" defaultValue={filter.suite}><option value="">All suites</option>
                  {overview?.suites.map(item=><option key={string(item.id)} value={string(item.id)}>{item.name}</option>)}
                </select></label>
                <label className="cq-field">Scope<select name="kind"><option value="">API and browser</option><option value="api">API automation</option><option value="web">Web regression</option></select></label>
              </div>
            </Form>
          </Panel>}
          {reportPreview && <Panel title="Report preview" control={<Button secondary onClick={()=>setReportPreview(null)}>Close preview</Button>}>
            <h3>{reportPreview.title}</h3><p>{reportPreview.data.readiness} · {reportPreview.data.explanation}</p>
            <p>{reportPreview.data.passed} passed · {reportPreview.data.failed} failed · {reportPreview.data.skipped} skipped</p>
          </Panel>}
          <Panel title="Report history">
            {!overview?.reports.length && <p className="cq-muted">No available reports.</p>}
            {overview?.reports.map((item)=><div className="cq-row" key={string(item.id)}>
              <div><strong>{item.title}</strong><p className="cq-muted">{date(item.created)} · {item.status}</p></div>
              <div className="cq-toolbar">
                <button className="cq-link" type="button" onClick={()=>void request(`report/${item.id}?project=${project}&preview=1`).then(setReportPreview).catch(err=>setError(err.message))}>Preview</button>
                <a className="cq-link" href={reportLink(project,item.id)} target="_blank" rel="noreferrer" download>Download PDF</a>
                {admin && <Button secondary onClick={()=>void act("regenerate",{id:item.id}).catch(()=>{})}>Regenerate</Button>}
                {admin && item.status==="draft" && <Button secondary onClick={()=>{if (window.confirm("Publish this report to assigned customers?")) void act("publish",{id:item.id}).catch(()=>{});}}>Publish</Button>}
              </div>
            </div>)}
          </Panel>
        </>}

        {admin && project && tab==="Projects" && <Panel title="Import this browser's legacy workspace">
          <p className="cq-muted">Store an administrator-only copy in the selected project. Existing local data stays available in the QA assistant.</p>
          <div className="cq-toolbar">
            <Button secondary onClick={()=>{
              const value=localStorage.getItem("qa_ai_portal_workspace_v1");
              if (!value) { setError("No legacy workspace was found in this browser.");return; }
              try { void act("workspace",{snapshot:JSON.parse(value)}).catch(()=>{}); }
              catch { setError("The browser workspace could not be read."); }
            }}>Import current draft</Button>
            <a className="cq-link" href={`${endpoint}workspace-export?project=${project}`}>Export stored copy</a>
          </div>
        </Panel>}
        {admin && overview?.history?.length && tab==="Projects" ? <Panel title="Project audit">
          {overview.history.map((item,index)=><div className="cq-row" key={index}><strong>{item.action.replaceAll("_"," ")}</strong><span>{date(item.recorded)}</span></div>)}
        </Panel> : null}
        {admin && !project && !["Dashboard","Customers","Projects"].includes(tab) && <Panel title="Select a project"><p>Create a customer and project to continue.</p></Panel>}
      </div>
    </main>
  </div>;
}
