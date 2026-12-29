import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { all, get, write } from "../../src/lib/commercial/db";
import { demoApi,demoWeb } from "../../src/lib/commercial/fixture";
import { demoSpecification, getProject, queueRun, saveSuite, seedDemo } from "../../src/lib/commercial/project";
import { hash,linkedDrafts,rememberRequirement,traceability } from "../../src/lib/commercial/traceability";
import { draftCorrelatedDefect,failureGroups,flakyCandidates,groupFailures } from "../../src/lib/commercial/failure-intelligence";
import { evaluateSuite,releaseGate } from "../../src/lib/commercial/quality-gate";
import { goldenCases, scoreGolden } from "../../src/lib/commercial/golden-eval";
import { selectByImpact } from "../../src/lib/commercial/selection";
import type {Environment,Result,Run,RunSnapshot,TestDefinition} from "../../src/lib/commercial/definitions";

process.env.QA_DB_PATH=join(mkdtempSync(join(tmpdir(),"qa-v2-")),"test.sqlite");
const actor={id:"test-admin",role:"admin" as const,email:""};
const projectId=seedDemo(actor);
const project=getProject(actor,projectId);
const env=get<Environment>("SELECT * FROM environments WHERE project_id=?",projectId)!;
const suiteId=get<{id:string}>("SELECT id FROM suites WHERE project_id=? AND kind='both'",projectId)!.id;
const api=demoApi.find(item=>item.id==="api-stock")!;
const web=demoWeb.find(item=>item.id==="web-availability")!;
const result=(test:TestDefinition,status:Result["status"],profile?:string):Result=>({
  id:test.id,name:test.name,status,profile,duration:10,assertions:[{label:"stock >= 0",passed:status==="passed"}],
});
const buildRun=(snapshot:RunSnapshot,results:Result[],status="Passed",demo=1):Run=>({
  id:"test-run",project_id:projectId,environment_id:env.id,suite_id:suiteId,schedule_id:null,slot:null,attempt:0,
  kind:"both",status,demo,snapshot:JSON.stringify(snapshot),created:1,started:1,finished:2,results:JSON.stringify(results),error:null
});
const snapshot:RunSnapshot={cases:[api,web],environment:env,suiteName:"Inventory",timeout:180,profiles:["desktop","mobile"]};
const suite={id:suiteId,name:"Inventory",cases:JSON.stringify(snapshot.cases)};
const pass=[result(api,"passed"),result(web,"passed","desktop"),result(web,"passed","mobile")];

test("demo contract preserves declared HTTP status codes and mixed responses",()=>{
  const spec=JSON.parse(demoSpecification());
  assert.ok(spec.paths["/products/missing"].get.responses["404"]);
  assert.equal(spec.paths["/products/missing"].get.responses["200"],undefined);
  assert.ok(spec.paths["/login"].post.responses["200"]);
  assert.ok(spec.paths["/login"].post.responses["401"]);
});
test("gate is fail closed for missing run, partial suite, skipped profile, stale definitions and infrastructure failure",()=>{
  assert.equal(evaluateSuite(suite,env).status,"UNKNOWN");
  assert.equal(evaluateSuite(suite,env,buildRun(snapshot,pass)).status,"PASS");
  assert.equal(evaluateSuite(suite,env,buildRun(snapshot,pass.slice(0,2))).status,"UNKNOWN");
  assert.equal(evaluateSuite(suite,env,buildRun(snapshot,[...pass.slice(0,2),result(web,"skipped","mobile")])).status,"BLOCKED");
  assert.equal(evaluateSuite(suite,env,buildRun(snapshot,[result(api,"failed"),...pass.slice(1)],"Failed")).status,"FAIL");
  assert.equal(evaluateSuite(suite,env,buildRun(snapshot,pass,"Running")).status,"BLOCKED");
  assert.equal(evaluateSuite(suite,env,buildRun(snapshot,pass,"Timed Out")).status,"BLOCKED");
  assert.equal(evaluateSuite(suite,{...env,variables:'{"changed":"yes"}'},buildRun(snapshot,pass)).status,"UNKNOWN");
  assert.equal(evaluateSuite({...suite,cases:JSON.stringify([{...api,name:"changed"},web])},env,buildRun(snapshot,pass)).status,"UNKNOWN");
});
test("real persisted gate is scoped to build and synthetic runs cannot authorize release",()=>{
  const sid=saveSuite(project,{projectId,name:"Inventory only",kind:"both",tag:"regression",cases:[api,web]});
  const runId=queueRun(projectId,env.id,sid,[],undefined,undefined,["desktop","mobile"],"commit-1")!;
  assert.equal(releaseGate(project,env.id,"commit-1",[sid]).status,"BLOCKED");
  assert.equal(releaseGate(project,env.id,"different",[sid]).status,"UNKNOWN");
  write("UPDATE runs SET status='Passed',results=? WHERE id=?",JSON.stringify(pass),runId);
  const gate=releaseGate(project,env.id,"commit-1",[sid]);
  assert.equal(gate.status,"PASS");assert.equal(gate.releaseAllowed,false);
});
test("versioned coverage requires exact evidence, approval and current source",()=>{
  const source="GET /products/mug returns HTTP 200; stock >= 0.\n\nGET /account returns 401.";
  rememberRequirement(projectId,source);
  write("INSERT INTO project_requirements VALUES (?,?)",projectId,source);
  const [linked]=linkedDrafts(source,[{...api,sourceEvidence:"GET /products/mug returns HTTP 200; stock >= 0."}]);
  assert.equal(linked.sourceVersion,hash(source));assert.equal(linked.requirementIds?.length,1);
  saveSuite(project,{projectId,name:"Traceability",kind:"api",tag:"regression",cases:[linked]});
  assert.equal(traceability(projectId).approvedLinked,1);
  write("UPDATE project_requirements SET source=? WHERE project_id=?",source+"\n\nNew requirement.",projectId);
  assert.equal(traceability(projectId).approvedLinked,0);
  assert.equal(traceability(projectId).staleCases,1);
});
test("grouping links demo API and desktop/mobile evidence idempotently, never auto approves",()=>{
  const failures=[result(api,"failed"),result(web,"failed","desktop"),result(web,"failed","mobile")];
  const grouped=groupFailures([buildRun(snapshot,failures,"Failed")]);
  assert.equal(grouped.length,1);assert.equal(grouped[0].evidence.length,3);
  assert.equal(groupFailures([buildRun(snapshot,failures,"Failed",0)]).length,2);
  const id=queueRun(projectId,env.id,suiteId,[],undefined,undefined,["desktop","mobile"],"failure-build")!;
  write("UPDATE runs SET status='Failed',results=? WHERE id=?",JSON.stringify(failures),id);
  const group=failureGroups(projectId)[0];
  const first=draftCorrelatedDefect(projectId,group.fingerprint);
  assert.equal(draftCorrelatedDefect(projectId,group.fingerprint),first);
  assert.equal(get<{approved:number}>("SELECT approved FROM defects WHERE id=?",first)?.approved,0);
  assert.equal(all("SELECT * FROM defect_evidence WHERE defect_id=?",first).length,3);
});
test("flaky candidates need comparable results, at least five, mixed outcomes",()=>{
  const runs=Array.from({length:5},(_,i)=>buildRun(snapshot,[result(api,i===0?"failed":"passed")],i===0?"Failed":"Passed"));
  assert.equal(flakyCandidates(runs).length,1);
  assert.equal(flakyCandidates(runs.slice(0,4)).length,0);
  assert.equal(flakyCandidates(runs)[0].failureRate,20);
});
test("impact selection falls back for unmapped changes and stateful chains",()=>{
  const mapped=[{...api,affectedPaths:["src/inventory"],risk:"high" as const},{...web,affectedPaths:["src/browser"],risk:"critical" as const}];
  assert.equal(selectByImpact(mapped,["src/inventory/data.ts"]).mode,"targeted");
  assert.equal(selectByImpact(mapped,["unknown.ts"]).mode,"full");
  assert.equal(selectByImpact([...mapped,...demoApi.filter(t=>t.method==="POST")],["src/inventory/data.ts"]).mode,"full");
});

test("golden scoring distinguishes grounded supported cases, abstention and malformed output",()=>{
  const good={cases:[{testcase:{id:"one",name:"Catalog",kind:"api",method:"GET",path:"/catalog",assertions:[{kind:"status",value:200}]},evidence:goldenCases[0].source}],gaps:[]};
  assert.equal(scoreGolden(goldenCases[0],good).passed,true);
  assert.equal(scoreGolden(goldenCases[0],{cases:[],gaps:["Missing"]}).passed,false);
  assert.equal(scoreGolden(goldenCases[2],{cases:[],gaps:["Missing details"]}).passed,true);
  assert.equal(scoreGolden(goldenCases[3],{cases:[{testcase:{...good.cases[0].testcase,path:"/made-up"},evidence:goldenCases[3].source}],gaps:[]}).passed,false);
  assert.equal(scoreGolden(goldenCases[0],null).passed,false);
});

test("CI token is scoped, rejects invalid token and does not queue duplicate requests",async()=>{
  const {POST}=await import("../../src/app/api/quality-ci/route");
  const {saveProject,personalProjectOwner}=await import("../../src/lib/commercial/project");
  const {id}=await import("../../src/lib/commercial/db");
  const pid=saveProject(actor,{customerId:personalProjectOwner(),name:"CI test project",description:"",website:"",api:"",status:"active",minPassRate:95,specification:""});
  const p=getProject(actor,pid);
  const eid=id();
  // No worker runs in the unit test; no external requests are made.
  write("INSERT INTO environments VALUES (?,?,?,?,?,?,?,?)",eid,pid,"CI staging","staging","https://example.invalid","","{}",0);
  const sid=saveSuite(p,{projectId:pid,name:"CI suite",kind:"api",tag:"smoke",cases:[api]});
  process.env.QA_CI_TOKEN="synthetic-ci-test-token-not-real-secret";
  process.env.QA_CI_PROJECT_ID=pid;process.env.QA_CI_ENVIRONMENT_ID=eid;process.env.QA_CI_SUITE_IDS=sid;
  const req=(action:string,token:string=process.env.QA_CI_TOKEN!)=>new Request("https://example.invalid/api/quality-ci",{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({action,buildRef:"commit-ci",requestId:"request-1"})});
  try{
    assert.equal((await POST(req("queue","wrong"))).status,401);
    const response=await POST(req("queue"));assert.equal(response.status,202);
    const first=await response.json();
    assert.deepEqual((await (await POST(req("queue"))).json()).runIds,first.runIds);
    const gate=await (await POST(req("gate"))).json();assert.equal(gate.status,"BLOCKED");
    assert.equal(gate.releaseAllowed,false);
    assert.equal(all("SELECT * FROM runs WHERE project_id=?",pid).length,1);
  }finally{
    for(const key of ["QA_CI_TOKEN","QA_CI_PROJECT_ID","QA_CI_ENVIRONMENT_ID","QA_CI_SUITE_IDS"])delete process.env[key];
  }
});
