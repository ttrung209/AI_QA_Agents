import assert from "node:assert/strict";
import test from "node:test";
import { hybridRankChunks,evaluateRetrieval } from "../../src/lib/commercial/hybrid-retrieval";
import { rankChunks } from "../../src/lib/commercial/knowledge";
const files=[
  {path:"src/catalog.ts",source:"export const inventory = 10;\nexport function reserveQuantity() {}"},
  {path:"src/auth.ts",source:"export function verifyAuthentication() {}"},
  {path:"docs/notes.md",source:"Engineering guideline: keep changes small."},
];
test("hybrid retrieval expands bounded software domain concepts and preserves exact source refs",()=>{
  assert.equal(rankChunks(files,"stock").length,0);
  const result=hybridRankChunks(files,"stock");
  assert.equal(result[0].path,"src/catalog.ts");
  assert.equal(result[0].text,files[0].source);
  assert.equal(result[0].startLine,1);assert.equal(result[0].endLine,2);
  assert.equal(hybridRankChunks(files,"login")[0].path,"src/auth.ts");
  assert.equal(hybridRankChunks(files,"unknownxyz").length,0);
  assert.deepEqual(hybridRankChunks(files,"stock"),result);
});
test("paired retrieval evaluation uses exact snapshot reviewed paths",()=>{
  const result=evaluateRetrieval(files,{cases:[{query:"stock",expectedPaths:["src/catalog.ts"]},{query:"login",expectedPaths:["src/auth.ts"]}],k:3},rankChunks);
  assert.equal(result.baseline.recall,0);assert.equal(result.hybrid.recall,1);assert.equal(result.hybrid.mrr,1);
  assert.throws(()=>evaluateRetrieval(files,{cases:[{query:"stock",expectedPaths:["../outside"]}]},rankChunks));
});
