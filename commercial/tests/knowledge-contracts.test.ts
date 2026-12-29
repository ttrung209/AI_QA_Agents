import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Ajv from "ajv";
import { seedDemo, saveProject, personalProjectOwner, projectSchema } from "../../src/lib/commercial/project";
import { answerSchema, importImpact, rankChunks, recommendWithSnapshot, removeSnapshot, replaceSnapshot, retrieve, snapshotInfo, snapshotSchema } from "../../src/lib/commercial/knowledge";
import { syntheticData, normalizeContract } from "../../src/lib/commercial/contract-lab";
import { importApi } from "../../src/lib/commercial/imports";
import type { TestDefinition } from "../../src/lib/commercial/definitions";

process.env.QA_DB_PATH=join(mkdtempSync(join(tmpdir(),"qa-v3-")),"test.sqlite");
const actor={id:"test-admin",role:"admin" as const,email:""};
const project=seedDemo(actor);
const other=saveProject(actor,projectSchema.parse({customerId:personalProjectOwner(),name:"Other project",status:"active",description:"",website:"",api:""}));
const revision="a".repeat(40);
const files=[
  {path:"src/data.ts",source:"export const stock = 10;\nexport const quantity = stock;"},
  {path:"src/service.ts",source:"import { stock } from './data';\nexport const inventory = stock;"},
  {path:"src/controller.ts",source:"export { inventory } from './service';"},
];
const snapshot={revision,files};
test("snapshot replacement is project scoped and rejects sensitive, duplicate and traversal paths",()=>{
  assert.equal(snapshotSchema.safeParse(snapshot).success,true);
  for(const path of ["../secret.ts","/root/secret.ts",".env.local","src/credentials.json","src/key.pem","src/.git/config.json"])assert.equal(snapshotSchema.safeParse({revision,files:[{path,source:"example"}]}).success,false,path);
  assert.equal(snapshotSchema.safeParse({revision,files:[{path:"src/config.ts",source:'const api_key = "example-only-test-secret";'}]}).success,false);
  assert.equal(snapshotSchema.safeParse({revision,files:[files[0],files[0]]}).success,false);
  replaceSnapshot(project,snapshot);
  assert.equal(snapshotInfo(project)?.paths.length,3);
  assert.equal(snapshotInfo(other),null);
  assert.throws(()=>retrieve(other,"stock"));
  assert.throws(()=>replaceSnapshot(project,{revision:"invalid",files}));
  assert.equal(snapshotInfo(project)?.revision,revision);
  replaceSnapshot(other,{revision,files:[{path:"other.md",source:"different project"}]});
  assert.equal(retrieve(other,"stock").chunks.length,0);
});
test("search returns versioned exact lines and rejects fabricated citations",()=>{
  const result=retrieve(project,"stock quantity");
  assert.equal(result.revision,revision);
  assert.equal(result.chunks[0].path,"src/data.ts");
  assert.equal(result.chunks[0].startLine,1);
  assert.equal(result.chunks[0].endLine,2);
  assert.equal(result.chunks[0].text,files[0].source);
  assert.equal(rankChunks(files,"unknownxyz").length,0);
  assert.equal(answerSchema(result.chunks).safeParse({findings:[{statement:"Stock is ten",refs:[result.chunks[0].ref]}],gaps:[]}).success,true);
  assert.equal(answerSchema(result.chunks).safeParse({findings:[{statement:"Invented",refs:["fake"]}],gaps:[]}).success,false);
});
test("dependency impact is transitive and full fallback handles stale or unresolved snapshots",()=>{
  assert.deepEqual(importImpact(files,["src/data.ts"]).affected,["src/controller.ts","src/data.ts","src/service.ts"]);
  assert.equal(importImpact([...files,{path:"src/other.ts",source:"import x from './missing';"}],["src/data.ts"]).unresolved.length,1);
  const cases:TestDefinition[]=files.map((f,i)=>({kind:"api",id:"case-"+i,name:f.path,method:"GET",path:"/",approved:true,affectedPaths:[f.path],assertions:[{kind:"status",value:200}]}));
  const result=recommendWithSnapshot(project,cases,["src/data.ts"],revision);
  assert.equal(result.mode,"targeted");assert.equal(result.caseIds.length,3);
  assert.equal(recommendWithSnapshot(project,cases,["src/data.ts"],"b".repeat(40)).mode,"full");
  assert.equal(recommendWithSnapshot(project,cases,["unknown.ts"],revision).mode,"full");
  removeSnapshot(project);assert.equal(snapshotInfo(project),null);assert.equal(snapshotInfo(other)?.paths.length,1);
});
test("synthetic boundary data independently validates and is deterministic",()=>{
  const schema={type:"object",properties:{quantity:{type:"integer",minimum:1,maximum:10},name:{type:"string",minLength:2,maxLength:8}},required:["quantity","name"],additionalProperties:false};
  const result=syntheticData(schema),validate=new Ajv().compile(schema);
  assert.deepEqual(result,syntheticData(schema));
  assert.ok(result.rows.some(row=>row.expected==="invalid"));
  assert.deepEqual({...result.rows[0].data as object},{quantity:1,name:"AA"});
  for(const row of result.rows)assert.equal(validate(row.data),row.expected==="valid");
  assert.throws(()=>syntheticData({type:"integer",minimum:10,maximum:1}));
  assert.throws(()=>syntheticData({type:"string",pattern:"evil.*"}));
  assert.throws(()=>syntheticData({type:"array",maxItems:999999,items:{type:"integer"}}));
  assert.throws(()=>normalizeContract({$ref:"https://example.invalid/schema"}));
});
test("OpenAPI imports declared inline schemas only, never invents an assertion",()=>{
  const spec={openapi:"3.0.0",paths:{"/items":{get:{responses:{"200":{content:{"application/json":{schema:{type:"object",properties:{quantity:{type:"integer",minimum:0}},required:["quantity"]}}}}}}},"/unknown":{get:{responses:{"200":{content:{"application/json":{schema:{$ref:"#/components/schemas/Unknown"}}}}}}}}};
  const imported=importApi("openapi",JSON.stringify(spec));
  assert.equal(imported.cases[0].assertions[1].kind,"schema");
  assert.equal(imported.cases[0].approved,false);
  assert.equal(imported.cases[1].assertions.length,1);
  assert.ok(imported.warnings.some(w=>w.includes("manual contract assertion")));
});

test("usage counts are provider-reported and pricing stays unknown when metadata is incomplete",async()=>{
  const {parseUsage}=await import("../../src/lib/ai");
  const {estimateCost}=await import("../../src/lib/commercial/ai-usage");
  const usage=parseUsage({prompt_tokens:1000,completion_tokens:500,total_tokens:1500},"openai");
  assert.deepEqual(usage,{inputTokens:1000,outputTokens:500,totalTokens:1500});
  assert.deepEqual(parseUsage({promptTokenCount:100,candidatesTokenCount:20,totalTokenCount:150},"gemini"),{inputTokens:100,outputTokens:20,totalTokens:150});
  assert.deepEqual(parseUsage({prompt_tokens:-1},"custom"),{inputTokens:null,outputTokens:null,totalTokens:null});
  const prices=JSON.stringify({"openai/test":{input:2,output:4}});
  assert.equal(estimateCost("openai","test",usage,prices),0.004);
  assert.equal(estimateCost("openai","test",{...usage,totalTokens:1600},prices),null);
  assert.equal(estimateCost("openai","unknown",usage,prices),null);
});
