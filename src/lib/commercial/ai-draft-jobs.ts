import { createCipheriv,createDecipheriv,randomBytes } from 'node:crypto';
import { z } from 'zod';
import { AIProviderError } from '../ai-provider-error';
import { resolveAIConfig,type AIRequest } from '../ai';
import { all,CommercialError,get,id,now,transaction,write } from './db';
import { digest,throttle } from './auth';
import { measuredAIJSON } from './ai-usage';
import { designPrompt,promptVersion } from './golden-eval';
import { designSkillSchema,readDesignDraft } from './design-skills';
import { linkedDrafts,rememberRequirement } from './traceability';

const providers=z.enum(['gemini','openai','openrouter']);
export const draftCacheKey=(kind:string,skill:string,provider:string,model:string,source:string)=>digest(JSON.stringify([promptVersion,kind,skill,provider,model,source]));
function masterKey(){
 const value=process.env.QA_AI_VAULT_KEY;
 if(!value || !/^[a-f0-9]{64}$/i.test(value))throw new CommercialError(503,'AI key storage is not configured on this server.');
 return Buffer.from(value,'hex');
}
export function seal(value:string,scope:string){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',masterKey(),iv);
 cipher.setAAD(Buffer.from(scope));
 const encrypted=Buffer.concat([cipher.update(value,'utf8'),cipher.final()]);
 return [iv.toString('base64'),cipher.getAuthTag().toString('base64'),encrypted.toString('base64')].join('.');
}
export function unseal(value:string,scope:string){
 const [iv,tag,data]=value.split('.');
 const cipher=createDecipheriv('aes-256-gcm',masterKey(),Buffer.from(iv,'base64'));
 cipher.setAAD(Buffer.from(scope));cipher.setAuthTag(Buffer.from(tag,'base64'));
 return Buffer.concat([cipher.update(Buffer.from(data,'base64')),cipher.final()]).toString('utf8');
}
export function credentialStatus(actor:string){
 return {providers:all<{provider:string,updated:number}>('SELECT provider,updated FROM ai_credentials WHERE actor_id=?',actor),available:Boolean(process.env.QA_AI_VAULT_KEY?.match(/^[a-f0-9]{64}$/i))};
}
export function saveCredential(actor:string,provider:unknown,key:unknown){
 const p=providers.parse(provider),value=z.string().trim().min(1).max(4096).parse(key);
 write('INSERT INTO ai_credentials VALUES (?,?,?,?) ON CONFLICT(actor_id,provider) DO UPDATE SET encrypted=excluded.encrypted,updated=excluded.updated',actor,p,seal(value,actor+':'+p),now());
 return credentialStatus(actor);
}
export function removeCredential(actor:string,provider:unknown){
 write('DELETE FROM ai_credentials WHERE actor_id=? AND provider=?',actor,providers.parse(provider));
 return credentialStatus(actor);
}
type Job={id:string;actor_id:string;project_id:string;source:string;kind:'api'|'web';skill:'functional'|'document-grounded';provider:AIRequest['provider'];model:string;encrypted_key:string|null;status:string;result:string|null;error:string|null;created:number;started:number|null;finished:number|null};
export function draftJobStatus(actor:string,project:string){
 // Polling is read-only unless the latest job really has expired.
 let job=get<Job>('SELECT * FROM ai_draft_jobs WHERE actor_id=? AND project_id=? ORDER BY created DESC,rowid DESC LIMIT 1',actor,project);
 if(job&&['generating','validating'].includes(job.status)&&job.started!==null&&job.started<now()-300_000){
  write("UPDATE ai_draft_jobs SET status='failed',encrypted_key=NULL,error='Generation was interrupted or exceeded its time limit. Review and generate again.',finished=? WHERE id=? AND status IN ('generating','validating')",now(),job.id);
  job=get<Job>('SELECT * FROM ai_draft_jobs WHERE id=?',job.id);
 }
 return job ? {id:job.id,source:job.source,kind:job.kind,skill:job.skill,provider:job.provider,status:job.status,result:job.result?JSON.parse(job.result):null,error:job.error,created:job.created,started:job.started,finished:job.finished} : null;
}
export function enqueueDraft(actor:string,project:string,input:unknown,headers:Headers){
 const parsed=z.object({source:z.string().trim().min(1).max(24_000),kind:z.enum(['api','web']),skill:designSkillSchema}).parse(input);
 const active=draftJobStatus(actor,project);
 if(active && ['queued','generating','validating'].includes(active.status))return active;
 const selected=headers.get('x-ai-provider');
 const configHeaders=new Headers({'x-ai-provider':selected?providers.parse(selected):process.env.QA_COMMERCIAL_AI_PROVIDER||'gemini'});
 if(selected){
  const supplied=headers.get('x-ai-api-key')?.trim();
  const saved=get<{encrypted:string}>('SELECT encrypted FROM ai_credentials WHERE actor_id=? AND provider=?',actor,selected);
  const value=supplied || (saved?unseal(saved.encrypted,actor+':'+selected):'');
  if(!value)throw new CommercialError(503,'Enter an API key or save one for the selected provider.');
  configHeaders.set('x-ai-api-key',value);
 }
 const config=resolveAIConfig(configHeaders);
 if(!config.apiKey)throw new CommercialError(503,'Choose an AI provider and enter an API key, or configure one on the server.');
 throttle('generation:'+actor,5,60_000);
 transaction(()=>{
  if(get("SELECT id FROM ai_draft_jobs WHERE actor_id=? AND project_id=? AND status IN ('queued','generating','validating')",actor,project))return;
  const jobId=id();
  const cached=get<{cases:string}>('SELECT cases FROM ai_cache WHERE project_id=? AND digest=?',project,draftCacheKey(parsed.kind,parsed.skill,config.provider,config.model,parsed.source));
  if(cached){
   const draft=JSON.parse(cached.cases),timestamp=now(),sourceDigest=rememberRequirement(project,parsed.source);
   write('INSERT INTO ai_draft_jobs(id,actor_id,project_id,source,kind,skill,provider,model,status,result,created,started,finished) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',jobId,actor,project,parsed.source,parsed.kind,parsed.skill,config.provider,config.model,'completed',cached.cases,timestamp,timestamp,timestamp);
   write('INSERT INTO ai_generation_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',id(),project,timestamp,config.provider,config.model,promptVersion,sourceDigest,parsed.kind,parsed.skill,'cache',0,draft.cases.length,parsed.skill==='document-grounded'?draft.cases.length:0,draft.gaps.length);
  }else write('INSERT INTO ai_draft_jobs(id,actor_id,project_id,source,kind,skill,provider,model,encrypted_key,status,created) VALUES(?,?,?,?,?,?,?,?,?,?,?)',jobId,actor,project,parsed.source,parsed.kind,parsed.skill,config.provider,config.model,seal(config.apiKey!,jobId),'queued',now());
 });
 return draftJobStatus(actor,project);
}
export async function processDraftJob(generate:typeof measuredAIJSON=measuredAIJSON){
 const job=transaction(()=>{
  // Serialized provider calls also prevent a restart from doubling an in-flight call.
  write("UPDATE ai_draft_jobs SET status='failed',encrypted_key=NULL,error='Generation was interrupted. Generate again when ready.',finished=? WHERE status IN ('generating','validating') AND started<?",now(),now()-300_000);
  if(get("SELECT id FROM ai_draft_jobs WHERE status IN ('generating','validating')"))return;
  const row=get<Job>("SELECT * FROM ai_draft_jobs WHERE status='queued' ORDER BY created,rowid LIMIT 1");
  if(row)write("UPDATE ai_draft_jobs SET status='generating',started=? WHERE id=?",now(),row.id);
  return row;
 });
 if(!job)return;
 const started=now(),sourceDigest=rememberRequirement(job.project_id,job.source);
 const cacheKey=draftCacheKey(job.kind,job.skill,job.provider,job.model,job.source);
 const record=(outcome:string,draft?:{cases:unknown[],gaps:string[]})=>write('INSERT INTO ai_generation_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',id(),job.project_id,started,job.provider,job.model,promptVersion,sourceDigest,job.kind,job.skill,outcome,now()-started,draft?.cases.length??0,job.skill==='document-grounded'?(draft?.cases.length??0):0,draft?.gaps.length??0);
 let phase='provider-error';
 try{
  const cached=get<{cases:string}>('SELECT cases FROM ai_cache WHERE project_id=? AND digest=?',job.project_id,cacheKey);
  let draft;
  if(cached){draft=JSON.parse(cached.cases);record('cache',draft)}else{
   const raw=await generate(job.project_id,'test-design',{provider:job.provider,model:job.model,apiKey:unseal(job.encrypted_key!,job.id),systemInstruction:designPrompt(job.kind,job.skill),prompt:job.source});
   phase='invalid-output';
   const changed=write("UPDATE ai_draft_jobs SET status='validating' WHERE id=? AND status='generating'",job.id);
   if(!changed.changes)return;
   const parsed=readDesignDraft(raw,job.source,job.kind,job.skill);
   draft={...parsed,cases:linkedDrafts(job.source,parsed.cases)};
   record('validated',draft);
   write('INSERT OR IGNORE INTO ai_cache VALUES(?,?,?)',job.project_id,cacheKey,JSON.stringify(draft));
  }
  write("UPDATE ai_draft_jobs SET status='completed',result=?,finished=?,encrypted_key=NULL WHERE id=? AND status IN ('generating','validating')",JSON.stringify(draft),now(),job.id);
 }catch(error){
  const message=error instanceof AIProviderError||error instanceof CommercialError ? error.message : 'AI generation failed. Check the selected provider and retry.';
  record(phase);
  write("UPDATE ai_draft_jobs SET status='failed',error=?,finished=?,encrypted_key=NULL WHERE id=? AND status IN ('generating','validating')",message,now(),job.id);
 }
}
