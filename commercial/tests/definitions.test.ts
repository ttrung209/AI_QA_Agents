import { readDesignDraft } from "../../src/lib/commercial/design-skills";
import assert from "node:assert/strict";
import test from "node:test";
import { runApi, redact, resolveTarget } from "../../src/lib/commercial/runner";
import { demoApi, startFixture } from "../../src/lib/commercial/fixture";
import { importApi } from "../../src/lib/commercial/imports";
import { nextOccurrence } from "../../src/lib/commercial/project";
import type { Environment } from "../../src/lib/commercial/definitions";

const environment:Environment={id:"dev",project_id:"demo",name:"Demo",kind:"staging",api:"https://127.0.0.1",website:"",variables:"{}",allow_writes:0};

test("imports JSON/YAML OpenAPI, Postman, and literal cURL as unapproved drafts",()=>{
  const yaml="openapi: 3.0.3\npaths:\n  /products:\n    get:\n      summary: Products\n      responses:\n        '200': {description: OK}";
  assert.equal(importApi("openapi",yaml).cases[0].name,"Products");
  assert.equal(importApi("openapi",JSON.stringify({swagger:"2.0",paths:{"/ping":{get:{responses:{"200":{}}}}}})).cases[0].approved,false);
  const collection={item:[{name:"Products",request:{method:"GET",url:"https://example.com/products"}}]};
  assert.equal(importApi("postman",JSON.stringify(collection)).cases[0].path,"/products");
  assert.equal(importApi("curl","curl -X PATCH 'https://example.com/products' -d '{\"title\":\"Demo\"}'").cases[0].method,"PATCH");
  assert.throws(()=>importApi("curl","curl --upload-file x https://example.com/"),/Unsupported/);
});

test("rejects path escapes and removes sensitive response values",()=>{
  assert.throws(()=>resolveTarget("//other.example","https://staging.example/api"));
  assert.throws(()=>resolveTarget("/../outside","https://staging.example/api"));
  assert.equal(resolveTarget("/check","https://staging.example/api").pathname,"/api/check");
  assert.deepEqual(redact({ accessToken:"secret", item:"personal", nested:{password:"hidden"}}),{
    accessToken:"[redacted]",item:"[string]",nested:{password:"[redacted]"},
  });
});

test("resolves daily wall-clock schedules across DST",()=>{
  const next=nextOccurrence("0 9 * * *","America/New_York",Date.parse("2026-03-07T16:00:00Z"));
  assert.equal(new Date(next).toISOString(),"2026-03-08T13:00:00.000Z");
  assert.throws(()=>nextOccurrence("* * * * *","UTC",next),/15 minutes/);
  assert.throws(()=>nextOccurrence("0 0 * * *","Unknown/Zone",next),/IANA/);
});

test("runs the full API chain against a real isolated HTTP fixture and finds the seeded defect",async()=>{
  const fixture=await startFixture(true);
  try {
    const results=[];
    const vars=Object.create(null);
    for (const request of demoApi) results.push(await runApi(request,environment,vars,AbortSignal.timeout(5000),fixture.origin));
    assert.equal(results.length,16);
    assert.deepEqual(results.filter((item)=>item.status==="failed").map((item)=>item.id),["api-stock"]);
    assert.equal((results.find((item)=>item.id==="api-login")?.preview as {token:string}).token,"[redacted]");
  } finally { fixture.close(); }
});

test("fails closed for missing credential references and unapproved network targets",async()=>{
  const target={...demoApi[5],auth:{type:"bearer" as const,token:"{{secret:MISSING}}"}};
  const rejected=await runApi(target,environment,{},AbortSignal.timeout(1000));
  assert.match(rejected.message || "",/origin/);
  const fixture=await startFixture(false);
  try {
    const missing=await runApi(target,environment,{},AbortSignal.timeout(1000),fixture.origin);
    assert.match(missing.message || "",/credential reference is missing/);
  } finally { fixture.close(); }
});


test("document-backed drafts retain exact evidence and withhold unsupported cases", () => {
  const documented = "GET /products returns HTTP 200.";
  const testCase = {id:"list",name:"List products",kind:"api",method:"GET",path:"/products",
    approved:true,assertions:[{kind:"status",value:200}]};
  const draft = readDesignDraft({
    cases:[{testcase:testCase,evidence:documented},{testcase:testCase,evidence:"Invented evidence"},
      {testcase:{...testCase,path:"/undocumented"},evidence:documented}],
    gaps:["The document does not specify an error response."],
  },documented,"api","document-grounded");
  assert.equal(draft.cases.length,1);
  assert.equal(draft.cases[0].sourceEvidence,documented);
  assert.equal(draft.cases[0].approved,false);
  assert.equal(draft.gaps.length,2);
});

test("browser drafts accept documented login fill/click and message-region assertions",()=>{
 const source='Open /login. Fill Username with tomsmith and Password with SuperSecretPassword!, click Login, then verify region Messages contains You logged into a secure area!';
 const testcase={id:'login-demo',name:'Demo login',kind:'web',approved:true,steps:[
  {action:'goto',path:'/login'},
  {action:'fill',label:'Username',value:'tomsmith'},
  {action:'fill',label:'Password',value:'SuperSecretPassword!'},
  {action:'click',target:{role:'button',name:'Login'}},
  {action:'text',target:{role:'region',name:'Messages'},value:'You logged into a secure area!'},
 ]};
 for(const skill of ['functional','document-grounded'] as const){
  const raw=skill==='functional'?{cases:[testcase]}:{cases:[{testcase,evidence:source}],gaps:[]};
  const draft=readDesignDraft(raw,source,'web',skill);
  assert.equal(draft.cases.length,1);assert.equal(draft.cases[0].approved,false);
 }
 const changed={...testcase,steps:testcase.steps.map(s=>s.action==='fill'?{...s,value:'invented'}:s)};
 assert.equal(readDesignDraft({cases:[{testcase:changed,evidence:source}],gaps:[]},source,'web','document-grounded').cases.length,0);
 assert.throws(()=>readDesignDraft({cases:[{...testcase,steps:[{action:'eval',script:'arbitrary'}]}]},source,'web','functional'),/runner schema/);
});

test('exact accessible names tolerate only surrounding font icons and whitespace',async()=>{
 const {accessibleName}=await import('../../src/lib/commercial/runner');
 assert.ok(accessibleName('Login').test('\uf090 Login'));
 assert.ok(accessibleName('Logout').test(' \uf08b Logout '));
 for(const wrong of ['Not Login','Login now','sLogin','Logout'])assert.ok(!accessibleName('Login').test(wrong));
 assert.ok(accessibleName('A+B?').test('A+B?'));
});
