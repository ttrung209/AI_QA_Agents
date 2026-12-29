import assert from "node:assert/strict";
import test from "node:test";
import { comparePerformance,percentile } from "../../src/lib/commercial/performance-evidence";
import type {Environment,Run,TestDefinition} from "../../src/lib/commercial/definitions";
const caseDef:TestDefinition={id:"api",name:"API",approved:true,kind:"api",method:"GET",path:"/health",assertions:[{kind:"status",value:200}]};
const env:Environment={id:"env",project_id:"p",name:"Staging",kind:"api",api:"",website:"",variables:"{}",allow_writes:0};
const suite={id:"suite",name:"Suite",cases:JSON.stringify([caseDef])};
const run=(duration:number,status:"passed"|"failed"="passed",i=0)=>({id:"run-"+i,status:status==="passed"?"Passed":"Failed",
 snapshot:JSON.stringify({cases:[caseDef],environment:env}),results:JSON.stringify([{id:"api",name:"API",status,duration}])} as Run);
const batch=(ms:number,count=20)=>Array.from({length:count},(_,i)=>run(ms,"passed",i));
test("nearest rank and low-sample percentiles",()=>{
 assert.equal(percentile([3,1,2],.95),3);assert.equal(percentile([],1),null);assert.equal(percentile([NaN],.5),null);
 const low=comparePerformance(batch(100,3),batch(100,3),suite,env);
 assert.equal(low.status,"UNKNOWN");assert.equal(low.rows[0].candidate.p95,null);
});
test("exact comparable samples detect p95 regression without granting release",()=>{
 const result=comparePerformance(batch(100),batch(180),suite,env);
 assert.equal(result.status,"FAIL");assert.equal(result.rows[0].candidate.p95,180);assert.equal(result.releaseAllowed,false);
 assert.equal(comparePerformance(batch(100),batch(110),suite,env).status,"PASS");
 assert.equal(comparePerformance(batch(100),batch(110),suite,env,true).status,"UNKNOWN");
});
test("failures and stale or incomplete snapshots cannot be presented as healthy timing evidence",()=>{
 assert.equal(comparePerformance(batch(100),[...batch(100),run(100,"failed",21)],suite,env).status,"FAIL");
 const stale={...run(100),snapshot:JSON.stringify({cases:[caseDef],environment:{...env,name:"Changed"}})};
 assert.equal(comparePerformance(batch(100),[...batch(100),stale],suite,env).status,"UNKNOWN");
});
