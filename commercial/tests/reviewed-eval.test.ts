import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createReviewedDataset,datasetSchema,evaluateReviewed,recordReviewedComparison,reviewedHistory } from "../../src/lib/commercial/reviewed-eval";
import { write } from "../../src/lib/commercial/db";
const cases=Array.from({length:30},(_,i)=>({caseId:"case-"+i,category:(i===0?"security":i===1?"tool-policy":"groundedness") as "security"|"tool-policy"|"groundedness",critical:i<2,caseDigest:i.toString(16).padStart(64,"0")}));
const ratings=cases.map((c,i)=>({caseId:c.caseId,baseline:{humanPass:i<24,judgePass:i<24},candidate:{humanPass:true,judgePass:true}}));
test("reviewed production evidence is based on exact paired human ratings and calibrated judge",()=>{
  const evidence=evaluateReviewed(cases,ratings);
  assert.equal(evidence.status,"PASS");
  assert.equal(evidence.metrics.candidatePassRate,1);
  assert.equal(evidence.metrics.judgeAccuracy,1);
  assert.deepEqual(evidence.metrics.confusion,{tp:54,tn:6,fp:0,fn:0});
  assert.equal(evidence.automaticPromotion,false);
});
test("missing or duplicate cases are rejected; insufficient calibration is UNKNOWN",()=>{
  assert.throws(()=>evaluateReviewed(cases,ratings.slice(1)),/exactly match/);
  assert.throws(()=>evaluateReviewed(cases,[...ratings.slice(1),ratings[1]]),/exactly match/);
  assert.equal(evaluateReviewed(cases.slice(0,2),ratings.slice(0,2)).status,"UNKNOWN");
  const allPos=ratings.map(r=>({...r,baseline:{humanPass:true,judgePass:true}}));
  assert.equal(evaluateReviewed(cases,allPos).metrics.falseAcceptRate,null);
  assert.equal(evaluateReviewed(cases,allPos).status,"UNKNOWN");
});
test("critical false acceptance and regression fail closed",()=>{
  const unsafe=ratings.map((r,i)=>i===0?{...r,candidate:{humanPass:false,judgePass:true}}:r);
  const result=evaluateReviewed(cases,unsafe);
  assert.equal(result.status,"BLOCKED");assert.equal(result.metrics.criticalFalseAccepts,1);assert.equal(result.metrics.regressions,1);
});
test("dataset must be reviewed; project isolation and immutability are enforced",()=>{
  process.env.QA_DB_PATH=join(mkdtempSync(join(tmpdir(),"reviewed-eval-")),"data.sqlite");
  write("INSERT INTO customers VALUES (?,?,?,?,?,?,?,?,?,?)","owner","Owner","","","","","UTC","active","",0);
  for(const id of ["p1","p2"])write("INSERT INTO projects VALUES (?,?,?,?,?,?,?,?,?,?)",id,"owner","Project","","","","active","2026-01-01",95,"");
  assert.throws(()=>datasetSchema.parse({version:"v1",reviewed:false,syntheticOrSanitized:true,cases}));
  assert.throws(()=>datasetSchema.parse({version:"v1",reviewed:true,syntheticOrSanitized:true,cases:[cases[0],cases[0]]}));
  const d=createReviewedDataset("p1","reviewer",{version:"v1",reviewed:true,syntheticOrSanitized:true,cases});
  assert.throws(()=>createReviewedDataset("p1","reviewer",{version:"v1",reviewed:true,syntheticOrSanitized:true,cases}),/immutable/);
  const input={datasetId:d.id,baseline:"base@1",candidate:"candidate@1",judge:"judge@1",reviewed:true,ratings};
  assert.throws(()=>recordReviewedComparison("p2","reviewer",input),/not found/);
  assert.equal(recordReviewedComparison("p1","reviewer",input).evidence.status,"PASS");
  assert.equal(reviewedHistory("p2").datasets.length,0);
  assert.equal(reviewedHistory("p1").comparisons.length,1);
});
