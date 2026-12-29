/** HTTP integration tests with an isolated local database, worker and mock AI provider. */
import assert from "node:assert/strict";
import { setTimeout as pause } from "node:timers/promises";
const origin=process.env.QA_PUBLIC_ORIGIN!;
const root=origin+"/api/commercial/";
let cookie="";
async function post(path:string,data:unknown,expected=200) {
  const response=await fetch(root+path,{method:"POST",headers:{origin,"content-type":"application/json",cookie},body:JSON.stringify(data)});
  const result=await response.json();
  assert.equal(response.status,expected,JSON.stringify(result));
  if(path==="login")cookie=response.headers.get("set-cookie")!.split(";")[0];
  return result;
}
async function read(path:string,expected=200) {
  const response=await fetch(root+path,{headers:{cookie}});
  const result=await response.json();assert.equal(response.status,expected,JSON.stringify(result));return result;
}
await read("session",401);
await post("login",{email:process.env.QA_ADMIN_EMAIL,password:process.env.QA_ADMIN_PASSWORD});
const demo=(await post("demo",{})).id;
const scope="project="+demo;
const overview=await read("overview?"+scope);
const environment=overview.environments[0].id;
const suite=overview.suites.find((item:{kind:string})=>item.kind==="api").id;
const source="Unified browser requirement: Open / and verify the heading Demo Commerce.";
await post("requirements",{projectId:demo,source});
await post("skills",{projectId:demo,skill:"document-grounded"});
const draft=await post("ai-drafts",{projectId:demo,source,kind:"web"});
assert.equal(draft.cases.length,1);
assert.equal(draft.cases[0].approved,false);
await post("suite",{projectId:demo,name:"Source-backed UI draft",kind:"web",tag:"smoke",cases:draft.cases.map((item:object)=>({...item,approved:true}))});
const trace=await read("traceability?"+scope);
assert.equal(trace.approvedLinked,1);
assert.equal(trace.requirements.length,1);
const events=await read("ai-metrics?"+scope);
assert.equal(events.events[0].outcome,"validated");
assert.equal(events.events[0].grounded,1);
const evaluation=await post("ai-evaluation",{projectId:demo});
assert.equal(evaluation.results.length,4);
assert.equal(evaluation.results.filter((item:{passed:boolean})=>item.passed).length,4);
assert.equal((await read("ai-metrics?"+scope)).evaluations[0].id,evaluation.id);
const gatePath="quality-gate?"+scope+"&environment="+environment+"&buildRef=integration-build&suite="+suite;
assert.equal((await read(gatePath)).status,"UNKNOWN");
const {id}=await post("run",{projectId:demo,environmentId:environment,suiteId:suite,buildRef:"integration-build"});
let detail;
for(let i=0;i<60;i++){
  detail=await read("run/"+id+"?"+scope);
  if(detail.status==="Failed"||detail.status==="Passed")break;
  await pause(500);
}
assert.equal(detail.status,"Failed");
assert.equal(detail.results.length,16);
assert.equal(detail.expected,16);
assert.equal(detail.buildRef,"integration-build");
const gate=await read(gatePath);
assert.equal(gate.status,"FAIL");
assert.equal(gate.releaseAllowed,false);
const {groups}=await read("failure-intelligence?"+scope);
const inventory=groups.find((item:{title:string})=>item.title==="Invalid inventory data");
assert.equal(inventory.evidence.length,1);
const defect=await post("correlated-defect",{projectId:demo,fingerprint:inventory.fingerprint});
assert.equal((await post("correlated-defect",{projectId:demo,fingerprint:inventory.fingerprint})).id,defect.id);
const updated=await read("overview?"+scope);
assert.equal(updated.defects.find((item:{id:string})=>item.id===defect.id).approved,0);
const impact=await post("impact-selection",{projectId:demo,suiteId:suite,paths:["unmapped.js"]});
assert.equal(impact.mode,"full");
assert.equal((await fetch(origin+"/api/quality-ci",{method:"POST",body:"{}"})).status,503);
assert.equal((await fetch(origin+"/api/agents/playwright/trigger",{method:"POST",headers:{cookie},body:"{}"})).status,410);
console.log("V2 HTTP verification passed: source-backed AI draft, traceability, generation history, 16 real API checks, failure grouping, idempotent defect, release gate, impact fallback, CI disabled and retired simulation.");
