import { z } from "zod";
import { CronExpressionParser } from "cron-parser";
import { CommercialError, all, get, id, now, transaction, write, audit } from "./db";
import { caseSchema, type Environment, type Run, type RunSnapshot, type TestDefinition } from "./definitions";
import { demoApi, demoWeb } from "./fixture";
import type { Actor } from "./auth";
import { approvedOrigin } from "./runner";

const short = z.string().trim().max(240);
const name = short.min(1);
const key = z.string().uuid();
const notes = z.string().max(10_000);
export const customerSchema = z.object({
  id: key.optional(), name, logo: z.string().max(132_000), contact: short, email: z.union([z.email().max(254),z.literal("")]),
  country: short, timezone: name, status:z.enum(["active","trial","inactive"]), notes,
});
export const projectSchema = z.object({
  id:key.optional(), customerId:key, name,description:notes,website:short,api:short,status:z.enum(["active","archived"]),
  minPassRate:z.number().int().min(0).max(100).default(95), specification:z.string().max(250_000).default(""),
});
export const environmentSchema = z.object({
  id:key.optional(), projectId:key, name, kind:z.enum(["development","staging","uat","custom"]),
  api:short,website:short,variables:z.record(z.string().regex(/^[A-Za-z_]\w{0,63}$/), z.string().max(2048)),
  allowWrites:z.boolean(),
});
export const suiteSchema = z.object({
  id:key.optional(), projectId:key,name,kind:z.enum(["api","web","both"]),tag:z.enum(["smoke","regression"]),
  cases:z.array(caseSchema).min(1).max(100),
});
export const scheduleSchema = z.object({
  id:key.optional(), projectId:key, environmentId:key, suiteId:key, name, cron:z.string().max(160),
  timezone:name, enabled:z.boolean(), retries:z.number().int().min(0).max(2), timeout:z.number().int().min(10).max(900),report:z.boolean(),
});

export interface Project {
  id:string; customer_id:string; name:string; description:string; website:string; api:string;
  status:string; created:string; min_pass_rate:number; specification:string; company:string;
  logo:string; demo:number; customer_status:string;
}
interface Suite { id:string; project_id:string; name:string; tag:string; kind:"api"|"web"|"both"; cases:string }
export interface Schedule {
  id:string; project_id:string; environment_id:string; suite_id:string; name:string; cron:string;
  timezone:string; enabled:number; retries:number; timeout:number; report:number; next_at:number; last_at:number|null;
}

export function validateTimezone(timezone: string) {
  try { new Intl.DateTimeFormat("en",{timeZone:timezone}).format(); }
  catch { throw new CommercialError(400,"Enter a valid IANA timezone, for example Asia/Ho_Chi_Minh."); }
}

export function getProject(actor: Actor, projectId: string) {
  const project = get<Project>(`SELECT p.*, c.name AS company,c.logo,c.demo,c.status AS customer_status
    FROM projects p JOIN customers c ON c.id=p.customer_id WHERE p.id=?`,projectId);
  if (!project || (actor.role === "customer" && (project.status === "archived" || project.customer_status === "inactive" ||
    !get("SELECT 1 FROM memberships WHERE project_id=? AND user_id=?", projectId,actor.id)))) {
    throw new CommercialError(404,"Project not found.");
  }
  return project;
}
export function listProjects() {
  return all(`SELECT p.id,p.name,p.status,c.demo FROM projects p
    JOIN customers c ON c.id=p.customer_id ORDER BY p.name`);
}

export function personalProjectOwner() {
  // The existing owner row keeps project and execution foreign keys compatible.
  const owner = "00000000-0000-4000-8000-000000000001";
  write(`INSERT OR IGNORE INTO customers
    (id,name,logo,contact,email,country,timezone,status,notes,demo)
    VALUES (?,'Personal workspace','','','','','UTC','active','',0)`,owner);
  return owner;
}

export function saveCustomer(data:z.infer<typeof customerSchema>) {
  validateTimezone(data.timezone);
  if (data.logo.startsWith("data:image/png;base64,")) {
    const image=Buffer.from(data.logo.slice(22),"base64");
    if (image.length<33 || image.length>98_000 || image.subarray(0,8).toString("hex")!=="89504e470d0a1a0a" ||
        image.subarray(12,16).toString()!=="IHDR" || image.readUInt32BE(16)>768 || image.readUInt32BE(20)>768 ||
        image.readUInt32BE(16)<1 || image.readUInt32BE(20)<1) {
      throw new CommercialError(400,"Use a PNG logo under 96 KB and at most 768 × 768 pixels.");
    }
  } else if (data.logo && !/^https:\/\/[^\s]+$/i.test(data.logo)) {
    throw new CommercialError(400,"Use a PNG file or HTTPS URL for the logo.");
  }
  const customerId = data.id || id();
  if (data.id && !get("SELECT 1 FROM customers WHERE id=?",data.id)) throw new CommercialError(404,"Customer not found.");
  write(`INSERT INTO customers VALUES (?,?,?,?,?,?,?,?,?,0) ON CONFLICT(id) DO UPDATE SET
    name=excluded.name,logo=excluded.logo,contact=excluded.contact,email=excluded.email,country=excluded.country,
    timezone=excluded.timezone,status=excluded.status,notes=excluded.notes`,customerId,data.name,data.logo,
    data.contact,data.email,data.country,data.timezone,data.status,data.notes);
  return customerId;
}

function checkUrls(...values: string[]) {
  for (const value of values) {
    if (!value) continue;
    try {
      const url = new URL(value);
      if (url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash) continue;
    } catch { /* report a validation error */ }
    throw new CommercialError(400,"Enter an HTTPS base URL without credentials, query parameters or fragments.");
  }
}

export function saveProject(actor: Actor, data:z.infer<typeof projectSchema>) {
  checkUrls(data.website,data.api);
  const projectId = data.id || id();
  const old = data.id ? getProject(actor,data.id) : null;
  if (old && old.customer_id !== data.customerId) throw new CommercialError(400,"Project ownership cannot be changed.");
  if (!get("SELECT id FROM customers WHERE id=?",data.customerId)) throw new CommercialError(404,"Customer not found.");
  write(`INSERT INTO projects VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
    name=excluded.name,description=excluded.description,website=excluded.website,api=excluded.api,
    status=excluded.status,min_pass_rate=excluded.min_pass_rate,specification=excluded.specification`,
    projectId,data.customerId,data.name,data.description,data.website,data.api,data.status,new Date().toISOString(),
    data.minPassRate,data.specification);
  return projectId;
}

export function saveEnvironment(project:Project,data:z.infer<typeof environmentSchema>) {
  checkUrls(data.api,data.website);
  if (!project.demo && (!data.api && !data.website)) throw new CommercialError(400,"Provide at least one environment URL.");
  if (!project.demo && [data.api,data.website].some((url) => url && !approvedOrigin(url,data.allowWrites))) {
    throw new CommercialError(400,"Add the environment origin to the approved origins and, for writes, the sandbox list.");
  }
  if (data.id && !get("SELECT id FROM environments WHERE id=? AND project_id=?",data.id,project.id)) throw new CommercialError(404,"Environment not found.");
  const envId = data.id || id();
  write(`INSERT INTO environments VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
    name=excluded.name,kind=excluded.kind,api=excluded.api,website=excluded.website,variables=excluded.variables,allow_writes=excluded.allow_writes`,
    envId,project.id,data.name,data.kind,data.api,data.website,JSON.stringify(data.variables),Number(data.allowWrites));
  return envId;
}

export function saveSuite(project:Project,data:z.infer<typeof suiteSchema>) {
  if (new Set(data.cases.map((test)=>test.id)).size !== data.cases.length) throw new CommercialError(400,"Test IDs must be unique.");
  if (data.kind !== "both" && data.cases.some((test)=>test.kind !== data.kind)) throw new CommercialError(400,"Test types must match the suite.");
  if (data.id && !get("SELECT id FROM suites WHERE id=? AND project_id=?",data.id,project.id)) throw new CommercialError(404,"Suite not found.");
  const suiteId = data.id || id();
  write(`INSERT INTO suites VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
    name=excluded.name,kind=excluded.kind,tag=excluded.tag,cases=excluded.cases`,
    suiteId,project.id,data.name,data.kind,data.tag,JSON.stringify(data.cases));
  return suiteId;
}

export function nextOccurrence(cron:string,timezone:string,currentDate:number) {
  validateTimezone(timezone);
  if (cron.trim().split(/\s+/).length !== 5) throw new CommercialError(400,"Use a five-field cron expression.");
  try {
    const expression = CronExpressionParser.parse(cron,{ tz:timezone,currentDate:new Date(currentDate) });
    const next = expression.next().getTime();
    if (expression.next().getTime() - next < 900_000) throw new Error();
    return next;
  } catch { throw new CommercialError(400,"Invalid schedule or interval shorter than 15 minutes."); }
}

export function saveSchedule(project:Project,data:z.infer<typeof scheduleSchema>) {
  const scheduleId = data.id || id();
  if (data.id && !get("SELECT id FROM schedules WHERE id=? AND project_id=?",data.id,project.id)) throw new CommercialError(404,"Schedule not found.");
  getDefinitions(project.id,data.environmentId,data.suiteId);
  write(`INSERT INTO schedules VALUES (?,?,?,?,?,?,?,?,?,?,?,?,NULL) ON CONFLICT(id) DO UPDATE SET
    environment_id=excluded.environment_id,suite_id=excluded.suite_id,name=excluded.name,cron=excluded.cron,
    timezone=excluded.timezone,enabled=excluded.enabled,retries=excluded.retries,timeout=excluded.timeout,
    report=excluded.report,next_at=excluded.next_at`,scheduleId,project.id,data.environmentId,data.suiteId,data.name,
    data.cron,data.timezone,Number(data.enabled),data.retries,data.timeout,Number(data.report),nextOccurrence(data.cron,data.timezone,now()));
  return scheduleId;
}

function getDefinitions(projectId:string,environmentId:string,suiteId:string) {
  const environment = get<Environment>("SELECT * FROM environments WHERE id=? AND project_id=?",environmentId,projectId);
  const suite = get<Suite>("SELECT * FROM suites WHERE id=? AND project_id=?",suiteId,projectId);
  if (!environment || !suite) throw new CommercialError(404,"Project environment or suite not found.");
  return { environment,suite };
}

export function queueRun(projectId:string,environmentId:string,suiteId:string,selection:string[] = [], schedule?:Schedule, slot?:number, profiles:RunSnapshot["profiles"]=["desktop","mobile"], buildRef="") {
  const { environment,suite } = getDefinitions(projectId,environmentId,suiteId);
  const project = get<{ demo:number; status:string; customer_status:string }>(`SELECT c.demo,p.status,c.status customer_status
    FROM projects p JOIN customers c ON c.id=p.customer_id WHERE p.id=?`,projectId);
  if (!project || project.status !== "active" || project.customer_status === "inactive") throw new CommercialError(409,"Project or customer is archived.");
  const definitions = JSON.parse(suite.cases) as TestDefinition[];
  const chosen = definitions.filter((test) => test.approved && (!selection.length || selection.includes(test.id)));
  if (!chosen.length || selection.some((selected) => !chosen.some((test)=>test.id===selected))) throw new CommercialError(400,"Select approved test cases.");
  if (chosen.some((test) => test.kind === "web") && !project.demo &&
      (!approvedOrigin(environment.website,Boolean(environment.allow_writes)) || chosen.some((test)=>test.kind==="web" && "scenario" in test))) {
    throw new CommercialError(422,"Configure an approved website and use structured browser steps for this project.");
  }
  const kind = new Set(chosen.map((test)=>test.kind)).size === 1 ? chosen[0].kind : "both";
  const snapshot: RunSnapshot = { cases:chosen,environment,suiteName:suite.name,timeout:schedule?.timeout || 180,profiles };
  const runId = id();
  const inserted = write(`INSERT OR IGNORE INTO runs(id,project_id,environment_id,suite_id,schedule_id,slot,kind,status,demo,snapshot,created,build_ref)
    VALUES (?,?,?,?,?,?,?,'Queued',?,?,?,?)`,runId,projectId,environmentId,suiteId,schedule?.id || null,slot || null,
    kind,project.demo,JSON.stringify(snapshot),now(),buildRef);
  return inserted.changes ? runId : null;
}

export function demoSpecification() {
  const paths: Record<string,Record<string,{summary:string;responses:Record<string,{description:string}>}>> = {};
  for (const test of demoApi.filter(test=>!test.path.includes("{{") && !test.path.includes("?"))) {
    const statuses=test.assertions.filter(check=>check.kind==="status");
    const operations=paths[test.path] ??= {};
    const operation=operations[test.method.toLowerCase()] ??= {summary:test.name,responses:{}};
    for (const check of statuses) operation.responses[String(check.value)]={description:test.name};
  }
  return JSON.stringify({openapi:"3.0.3",info:{title:"Demo Commerce",version:"1.0.0"},paths},null,2);
}

export function seedDemo(actor: Actor) {
  return transaction(() => {
    const prior = get<{id:string}>("SELECT p.id FROM projects p JOIN customers c ON c.id=p.customer_id WHERE c.demo=1 LIMIT 1");
    if (prior) return prior.id;
    const customerId = saveCustomer({ name:"Demo Commerce",logo:"",contact:"Demo stakeholder",email:"",country:"Synthetic demo",
      timezone:"UTC",status:"trial",notes:"Synthetic customer and isolated checkout fixture." });
    write("UPDATE customers SET demo=1 WHERE id=?",customerId);
    const projectId = saveProject(actor,{ customerId,name:"E-commerce Quality Assurance",description:"Storefront, cart, orders and simulated payments.",website:"",api:"",
      status:"active",minPassRate:95,specification:demoSpecification() });
    const project = getProject(actor,projectId);
    const environmentId = saveEnvironment(project,{ projectId,name:"Isolated demo staging",kind:"staging",api:"",website:"",variables:{ SEEDED_DEFECT:"on" },allowWrites:true });
    const suiteId = saveSuite(project,{projectId,name:"Commerce regression",tag:"regression",kind:"both",cases:[...demoApi,...demoWeb]});
    saveSuite(project,{projectId,name:"Storefront smoke",tag:"smoke",kind:"web",cases:demoWeb.slice(0,3)});
    saveSuite(project,{projectId,name:"Commerce API regression",tag:"regression",kind:"api",cases:demoApi});
    saveSchedule(project,{projectId,environmentId,suiteId,name:"Daily demo regression",cron:"0 9 * * *",timezone:"UTC",enabled:false,retries:1,timeout:180,report:true});
    audit(actor.id,"demo.created",projectId);
    return projectId;
  });
}

export function readRun(projectId:string,runId:string) {
  const run = get<Run>("SELECT * FROM runs WHERE project_id=? AND id=?",projectId,runId);
  if (!run) throw new CommercialError(404,"Execution not found.");
  return run;
}
