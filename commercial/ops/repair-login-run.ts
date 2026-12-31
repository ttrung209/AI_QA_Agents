/** Explicit operator repair of the user's public training run; preserves its failed evidence. */
import {z} from 'zod';
import {audit,get,transaction} from '../../src/lib/commercial/db';
import {getProject,queueRun,readRun,saveSuite,suiteSchema} from '../../src/lib/commercial/project';
import {quickEnvironment} from '../../src/lib/commercial/quick-test';
import type {Actor} from '../../src/lib/commercial/auth';
import type {RunSnapshot,TestDefinition} from '../../src/lib/commercial/definitions';
const runId=z.string().uuid().parse(process.argv[2]);
const row=get<{project_id:string}>('SELECT project_id FROM runs WHERE id=?',runId);if(!row)throw Error('Run not found.');
const actor=get<Actor>("SELECT u.id,u.email,u.role FROM users u JOIN ai_draft_jobs j ON j.actor_id=u.id WHERE j.project_id=? AND u.role='admin' ORDER BY j.created DESC LIMIT 1",row.project_id);if(!actor)throw Error('No authorized practice owner.');
const project=getProject(actor,row.project_id),old=readRun(project.id,runId),snapshot=JSON.parse(old.snapshot) as RunSnapshot;
const source=get<{source:string}>('SELECT source FROM project_requirements WHERE project_id=?',project.id)?.source||'';
if(project.demo||snapshot.environment.website!=='https://the-internet.herokuapp.com'||!source.includes('AC-07')||!source.includes('SuperSecretPassword!'))throw Error('Not the documented public login exercise.');
const suite=get<{id:string;name:string;tag:string;cases:string}>('SELECT * FROM suites WHERE project_id=? AND id=?',project.id,old.suite_id)!;
const cases=JSON.parse(suite.cases) as TestDefinition[];
if(JSON.stringify(cases)!==JSON.stringify(snapshot.cases))throw Error('Suite changed since this run; review those edits before repair.');
let repairedMessages=0;
const repaired=cases.map(test=>{
 if(test.kind!=='web'||!('steps'in test))throw Error('Expected browser steps.');
 return {...test,steps:test.steps.map(step=>{
  if(step.action==='fill'&&!['tomsmith','SuperSecretPassword!','nonexistent-user','WrongPassword!',''].includes(step.value))throw Error('Unexpected training input.');
  if(step.action==='text'&&step.target.role==='status'&&step.target.name==='flash'){
   if(!source.includes(step.value))throw Error('Expected message not in source.');
   repairedMessages++;return {action:'pageText' as const,value:step.value};
  }
  return step;
 })};
});
const nextRun=transaction(()=>{
quickEnvironment(actor,project.id,{environmentId:old.environment_id,allowWrites:true,captureEvidence:true});
saveSuite(project,suiteSchema.parse({id:suite.id,projectId:project.id,name:suite.name,kind:'web',tag:suite.tag,cases:repaired}));
audit(actor.id,'practice.login_run_repaired',project.id);
return queueRun(project.id,old.environment_id,suite.id,[],undefined,undefined,snapshot.profiles||['desktop']);
});
console.log(JSON.stringify({project:project.name,projectId:project.id,suiteId:suite.id,repairedMessages,writesEnabled:true,runId:nextRun}));
