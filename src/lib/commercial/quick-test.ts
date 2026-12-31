import {z} from 'zod';
import type {Actor} from './auth';
import {requireAdmin} from './auth';
import {all,audit,CommercialError,get,transaction} from './db';
import {environmentSchema,getProject,personalProjectOwner,projectSchema,queueRun,saveEnvironment,saveProject,saveSuite,suiteSchema} from './project';
import {approvedOrigin} from './runner';
import {buildPattern} from './quality-gate';

const url=z.string().trim().min(1).max(500).transform((value,ctx)=>{
 try {
  const u=new URL(value.includes('://')?value:'https://'+value);
  if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.port)throw Error();
  return u.href.replace(/\/$/,'');
 } catch {ctx.addIssue({code:'custom',message:'Enter an HTTPS website URL without credentials, query parameters or a custom port.'});return z.NEVER}
});
const setupSchema=z.object({website:url,name:z.string().trim().max(100).default(''),allowWrites:z.boolean().default(false),captureEvidence:z.boolean().default(true)});

/** One explicit setup action; repeat submissions reuse the same live project and environment. */
export function quickSetup(actor:Actor,input:unknown){
 requireAdmin(actor);const data=setupSchema.parse(input);
 if(!approvedOrigin(data.website,data.allowWrites))throw new CommercialError(422,data.allowWrites?'This website needs operator approval for sandbox writes before login or form submission tests can run.':'This website needs operator approval before it can be tested. Your existing projects are still available below.');
 return transaction(()=>{
  const existing=get<{id:string}>(`SELECT p.id FROM projects p JOIN customers c ON c.id=p.customer_id WHERE p.website=? AND p.status='active' AND c.demo=0 AND c.status='active' ORDER BY p.created LIMIT 1`,data.website);
  const projectId=existing?.id||saveProject(actor,projectSchema.parse({customerId:personalProjectOwner(),name:data.name||new URL(data.website).hostname,description:'Created with Quick test',website:data.website,api:'',status:'active',minPassRate:95,specification:''}));
  const project=getProject(actor,projectId);
  const previous=get<{id:string;allow_writes:number;variables:string}>('SELECT id,allow_writes,variables FROM environments WHERE project_id=? AND website=? ORDER BY rowid LIMIT 1',projectId,data.website);
  // Never change a previously reviewed environment when the same URL is entered again.
  const environmentId=previous?.id||saveEnvironment(project,environmentSchema.parse({projectId,name:'Website',kind:'custom',website:data.website,api:'',variables:data.captureEvidence?{CAPTURE_BROWSER_EVIDENCE:'true'}:{},allowWrites:data.allowWrites}));
  audit(actor.id,'quick-test.setup',projectId);
  return {projectId,environmentId,reused:Boolean(existing),name:project.name};
 });
}

export function quickTargets(actor:Actor){
 requireAdmin(actor);
 return all<{id:string;name:string;website:string;lastRun:string|null;lastStatus:string|null}>(`SELECT p.id,p.name,p.website,
 (SELECT id FROM runs WHERE project_id=p.id AND kind='web' ORDER BY created DESC LIMIT 1) lastRun,
 (SELECT status FROM runs WHERE project_id=p.id AND kind='web' ORDER BY created DESC LIMIT 1) lastStatus
 FROM projects p JOIN customers c ON c.id=p.customer_id WHERE c.demo=0 AND p.status='active' AND c.status='active' AND p.website!=''
 ORDER BY COALESCE((SELECT MAX(created) FROM runs WHERE project_id=p.id),0) DESC,p.created DESC LIMIT 12`);
}

export function quickRun(actor:Actor,projectId:string,input:unknown){
 requireAdmin(actor);const project=getProject(actor,projectId);
 if(project.demo)throw new CommercialError(422,'Quick test uses live websites. Choose a live project or set up a website first.');
 const data=z.object({environmentId:z.string().uuid(),suiteId:z.string().uuid().optional(),name:z.string().trim().min(1).max(100),
  cases:suiteSchema.shape.cases,profiles:z.array(z.enum(['desktop','mobile'])).min(1).max(2).default(['desktop']),buildRef:z.union([z.literal(''),z.string().regex(buildPattern)]).default('')}).parse(input);
 if(data.cases.some(test=>test.kind!=='web'||!('steps' in test)))throw new CommercialError(422,'Quick test requires structured browser steps.');
 if(!data.cases.some(test=>test.approved))throw new CommercialError(400,'Review and approve at least one case before running.');
 return transaction(()=>{
  const prior=data.suiteId?get<{tag:string}>('SELECT tag FROM suites WHERE id=? AND project_id=?',data.suiteId,projectId):undefined;
  const suiteId=saveSuite(project,suiteSchema.parse({id:data.suiteId,projectId,name:data.name,kind:'web',tag:prior?.tag||'smoke',cases:data.cases}));
  const runId=queueRun(projectId,data.environmentId,suiteId,[],undefined,undefined,[...new Set(data.profiles)],data.buildRef);
  audit(actor.id,'quick-test.run',projectId);
  return {id:runId,suiteId};
 });
}

export function quickEnvironment(actor:Actor,projectId:string,input:unknown){
 requireAdmin(actor);const project=getProject(actor,projectId);
 const data=z.object({environmentId:z.string().uuid(),allowWrites:z.boolean(),captureEvidence:z.boolean()}).parse(input);
 const previous=get<{id:string;name:string;kind:string;website:string;api:string;variables:string}>('SELECT * FROM environments WHERE project_id=? AND id=?',projectId,data.environmentId);
 if(!previous)throw new CommercialError(404,'Environment not found.');
 const variables=JSON.parse(previous.variables);
 if(data.captureEvidence)variables.CAPTURE_BROWSER_EVIDENCE='true';else delete variables.CAPTURE_BROWSER_EVIDENCE;
 saveEnvironment(project,environmentSchema.parse({...previous,projectId,variables,allowWrites:data.allowWrites}));
 audit(actor.id,'quick-test.environment',projectId);
 return {allowWrites:data.allowWrites,captureEvidence:data.captureEvidence};
}
