import assert from "node:assert/strict";
import test from "node:test";
import {randomUUID} from "node:crypto";
import {proposeLocator} from "../../src/lib/commercial/maintenance";
import type {Run} from "../../src/lib/commercial/definitions";
const id=randomUUID(),caseId="web-1",step={action:"text",target:{role:"heading",name:"Catalog"},value:"Catalog"};
const run={id,status:"Failed",snapshot:JSON.stringify({cases:[{id:caseId,kind:"web",steps:[{action:"goto",path:"/"},step]}]}),
  results:JSON.stringify([{id:caseId,profile:"mobile",status:"failed"}])} as Run;
const element={role:"heading",name:"CATALOG!",visible:true};
const input={runId:id,caseId,profile:"mobile",step:2,snapshotDigest:"a".repeat(64),elements:[element],reviewed:true};
test("review-only maintenance preserves assertion value and never approves or executes",()=>{
 const proposal=proposeLocator(run,input);
 assert.equal(proposal.status,"REVIEW_REQUIRED");assert.equal(proposal.autoApply,false);
 assert.deepEqual(proposal.proposal?.after,{...step,target:{role:"heading",name:"CATALOG!"}});
 assert.equal(proposal.proposal?.approved,false);
});
test("no healing for missing evidence, ambiguity, different meaning, exact original, mutation or wrong profile",()=>{
 for(const elements of [[element,element],[{...element,name:"Checkout"}],[{...element,name:"Catalog"}],[{...element,role:"button"}],[{...element,visible:false}]])
  assert.equal(proposeLocator(run,{...input,elements}).status,"ABSTAIN");
 assert.equal(proposeLocator(run,{...input,step:1}).status,"ABSTAIN");
 assert.throws(()=>proposeLocator(run,{...input,profile:"desktop"}));
 assert.throws(()=>proposeLocator(run,{...input,reviewed:false}));
 const actionRun={...run,snapshot:JSON.stringify({cases:[{id:caseId,kind:"web",steps:[{action:"goto",path:"/"},{action:"click",target:step.target}]}]})};
 assert.equal(proposeLocator(actionRun,input).status,"ABSTAIN");
});
