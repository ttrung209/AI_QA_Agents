import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { digest } from "../../src/lib/commercial/auth";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { chromium, expect, type APIRequestContext } from "@playwright/test";
import { get, now, write } from "../../src/lib/commercial/db";

const origin = process.env.QA_PUBLIC_ORIGIN || "http://127.0.0.1:3212";
const output = process.env.QA_VERIFY_OUTPUT || "work/commercial-verification";
const email = process.env.QA_ADMIN_EMAIL || "admin@example.invalid";
const password = process.env.QA_ADMIN_PASSWORD || "local-fixture-only-Password";
const route = (path: string) => `${origin}/api/commercial/${path}`;

async function post(client:APIRequestContext, action:string, data:unknown = {}, status=200) {
  const response=await client.post(route(action),{data,headers:{origin}});
  const result=await response.json();
  assert.equal(response.status(),status,JSON.stringify(result));
  return result;
}
async function read(client:APIRequestContext, action:string, status=200) {
  const response=await client.get(route(action));
  const result=await response.json();
  assert.equal(response.status(),status,JSON.stringify(result));
  return result;
}
async function waitForRun(client:APIRequestContext, project:string, id:string) {
  for (let attempt=0;attempt<120;attempt++) {
    const run=await read(client,`run/${id}?project=${project}`);
    if (!["Queued","Running"].includes(run.status)) return run;
    await pause(1000);
  }
  throw new Error("Worker did not complete the run.");
}

await mkdir(output,{recursive:true});
const browser=await chromium.launch(process.env.QA_CHROMIUM_EXECUTABLE ? {executablePath:process.env.QA_CHROMIUM_EXECUTABLE} : {});
try {
  const desktop=await browser.newContext({viewport:{width:1440,height:1020},reducedMotion:"reduce"});
  const admin=await desktop.newPage();
  await admin.goto(origin+"/");
  await admin.getByLabel("Email",{exact:true}).fill(email);
  await admin.getByLabel("Password",{exact:true}).fill(password);
  await admin.getByRole("button",{name:"Sign in",exact:true}).click();
  await expect(admin.getByRole("heading",{name:"Overview",exact:true})).toBeVisible();
  const anonymous=await browser.newContext();
  const anonymousLegacy=await anonymous.request.get(origin+"/assistant",{maxRedirects:0});
  assert.equal(anonymousLegacy.status(),307);
  await post(anonymous.request,"ai-drafts",{source:"Example functional requirement"},401);
  const anonymousAI=await anonymous.request.post(origin+"/api/agents/requirements",{data:{}});
  assert.equal(anonymousAI.status(),403);
  await anonymous.close();
  const adminLegacy=await desktop.request.get(origin+"/assistant",{maxRedirects:0});
  assert.equal(adminLegacy.status(),307);
  assert.equal(new URL(adminLegacy.headers().location,origin).pathname,"/");
  await expect(admin.getByRole("link",{name:"Legacy assistant & roadmap",exact:true})).toHaveCount(0);
  const csrf=await desktop.request.post(route("demo"),{data:{},headers:{origin:"https://invalid.example"}});
  assert.equal(csrf.status(),403);

  await expect(admin.getByRole("button",{name:"Customers",exact:true})).toHaveCount(0);
  const project=(await post(desktop.request,"project",{name:"Mercury staging",description:"Synthetic project",website:"",api:"",status:"active"})).id;
  await post(desktop.request,"skills",{projectId:project,skill:"functional"});
  const scope=`project=${project}`;
  assert.equal((await read(desktop.request,"overview?"+scope)).data.readiness,"Insufficient Evidence");
  await post(desktop.request,"environment",{projectId:project,name:"Invalid target",kind:"staging",api:"http://127.0.0.1",website:"",variables:{},allowWrites:false},400);
  const importResult=await post(desktop.request,"import",{projectId:project,format:"openapi",source:"openapi: 3.0.3\npaths: {'/products': {get: {responses: {'200': {description: OK}}}}}"});
  assert.equal(importResult.cases[0].approved,false);
  const generationExpected=Number(process.env.QA_EXPECT_AI_DRAFT_STATUS || 503);
  const generation=await post(desktop.request,"ai-drafts",{projectId:project,source:"Read the list of products"},generationExpected);
  if (generationExpected===200) {
    assert.ok(generation.cases.every((item:{approved:boolean})=>!item.approved));
    const cached=await post(desktop.request,"ai-drafts",{projectId:project,source:"Read the list of products"});
    assert.equal(cached.cached,true);
    await post(desktop.request,"ai-drafts",{projectId:project,source:"Fixture provider rejected"},502);
  }

  const demo=(await post(desktop.request,"demo")).id;
  const data=await read(desktop.request,`overview?project=${demo}`);
  await post(desktop.request,"skills",{projectId:demo,skill:"functional"});
  const generatedForDemo=await post(desktop.request,"ai-drafts",{projectId:demo,source:"OpenAPI: GET /products returns the synthetic catalog."},generationExpected);
  if (generationExpected===200) {
    await admin.reload();
    await admin.getByLabel("Project",{exact:true}).selectOption(demo);
    await admin.getByText("Settings & tools",{exact:true}).click();
    await admin.getByRole("button",{name:"Skills",exact:true}).click();
    await admin.getByRole("combobox",{name:"Test design skill",exact:true}).selectOption("document-grounded");
    await admin.getByRole("button",{name:"Save skill",exact:true}).click();
    await expect(admin.getByRole("status")).toHaveText("Project skill saved.");
    await admin.getByRole("button",{name:"Requirements",exact:true}).click();
    const requirement="Unified browser requirement: Open / and verify the heading Demo Commerce.";
    await admin.getByRole("textbox",{name:"Requirement",exact:true}).fill(requirement);
    await admin.getByRole("button",{name:"Save requirement",exact:true}).click();
    await expect(admin.getByRole("status")).toHaveText("Requirement saved to this project.");
    await admin.reload();
    await admin.getByLabel("Project",{exact:true}).selectOption(project);
    await admin.getByRole("button",{name:"Requirements",exact:true}).click();
    await expect(admin.getByRole("textbox",{name:"Requirement",exact:true})).toHaveValue("");
    await admin.getByLabel("Project",{exact:true}).selectOption(demo);
    await admin.getByRole("button",{name:"Requirements",exact:true}).click();
    await expect(admin.getByRole("textbox",{name:"Requirement",exact:true})).toHaveValue(requirement,{timeout:15000});
    await admin.getByRole("combobox",{name:"Draft type",exact:true}).selectOption("web");
    await admin.getByRole("button",{name:"Generate AI draft",exact:true}).click();
    await expect(admin.getByRole("heading",{name:"Tests",exact:true})).toBeVisible();
    await expect(admin.getByText("Source: Open / and verify the heading Demo Commerce.",{exact:true})).toBeVisible();
    await expect(admin.getByText("The document does not specify a negative case.",{exact:true})).toBeVisible();
    const approval=admin.getByRole("checkbox",{name:"Approve Show storefront heading",exact:true});
    await expect(approval).not.toBeChecked();
    await approval.check();
    await admin.getByLabel("Suite name",{exact:true}).fill("Unified browser suite");
    await admin.getByRole("button",{name:"Save suite",exact:true}).click();
    const execution=admin.locator("section.cq-panel").filter({has:admin.getByRole("heading",{name:"Run tests"})});
    const suiteSelect=execution.getByRole("combobox",{name:"Test suite",exact:true});
    await expect(suiteSelect.locator("option:checked")).toHaveText("Unified browser suite");
    await execution.getByRole("button",{name:"Run suite",exact:true}).click();
    await expect(admin.getByRole("heading",{name:"Passed",exact:true})).toBeVisible({timeout:90000});
    await expect(admin.getByText("Show storefront heading · desktop",{exact:true})).toBeVisible();
    await expect(admin.getByText("Show storefront heading · mobile",{exact:true})).toBeVisible();
    await admin.getByRole("button",{name:"Reports",exact:true}).click();
    await admin.getByLabel("Report title",{exact:true}).fill("Unified browser report");
    await admin.getByRole("combobox",{name:"Test suite",exact:true}).selectOption({label:"Unified browser suite"});
    await admin.getByRole("button",{name:"Generate draft PDF",exact:true}).click();
    await expect(admin.getByRole("heading",{name:"Unified browser report",exact:true})).toBeVisible();
    await expect(admin.getByText("2 passed · 0 failed · 0 skipped",{exact:true})).toBeVisible();
  }

  const approved=[...importResult.cases,...(generatedForDemo.cases || [])].map((item:{approved:boolean})=>({...item,approved:true}));
  const importedSuite=await post(desktop.request,"suite",{projectId:demo,name:"Imported product smoke",kind:"api",tag:"smoke",cases:approved});
  const importedRun=await post(desktop.request,"run",{projectId:demo,environmentId:data.environments[0].id,suiteId:importedSuite.id});
  // Give only the separate test project a synthetic fixture for this verification.
  write("UPDATE customers SET demo=1 WHERE id=(SELECT customer_id FROM projects WHERE id=?)",project);
  const secondEnv=await post(desktop.request,"environment",{projectId:project,name:"Independent synthetic environment",kind:"staging",api:"",website:"",variables:{},allowWrites:false});
  const secondSuite=await post(desktop.request,"suite",{projectId:project,name:"Independent API suite",kind:"api",tag:"smoke",cases:approved});
  const environment=data.environments[0].id;
  const suite=data.suites.find((item:{kind:string})=>item.kind==="both").id;
  const [kickoff,independent]=await Promise.all([
    post(desktop.request,"run",{projectId:demo,environmentId:environment,suiteId:suite,buildRef:"verification-demo-1"}),
    post(desktop.request,"run",{projectId:project,environmentId:secondEnv.id,suiteId:secondSuite.id}),
  ]);
  assert.notEqual(kickoff.id,independent.id);
  assert.equal((await waitForRun(desktop.request,project,independent.id)).status,"Passed");
  await read(desktop.request,`run/${independent.id}?project=${demo}`,404);
  const otherRun=await post(desktop.request,"run",{projectId:demo,environmentId:environment,suiteId:suite,selection:["api-products"]});
  assert.notEqual(kickoff.id,otherRun.id);
  assert.equal((await waitForRun(desktop.request,demo,importedRun.id)).status,"Passed");
  const outcome=await waitForRun(desktop.request,demo,kickoff.id);
  assert.equal(outcome.status,"Failed");
  assert.equal(outcome.results.length,36);
  const gate=await read(desktop.request,`quality-gate?project=${demo}&environment=${environment}&buildRef=verification-demo-1&suite=${suite}`);
  assert.equal(gate.status,"FAIL");
  assert.equal(gate.releaseAllowed,false);
  const intelligence=await read(desktop.request,`failure-intelligence?project=${demo}`);
  const inventory=intelligence.groups.find((group:{title:string})=>group.title==="Invalid inventory data");
  assert.ok(inventory?.evidence.length>=3);
  const grouped=await post(desktop.request,"correlated-defect",{projectId:demo,fingerprint:inventory.fingerprint});
  assert.equal((await post(desktop.request,"correlated-defect",{projectId:demo,fingerprint:inventory.fingerprint})).id,grouped.id);
  assert.ok((await read(desktop.request,`overview?project=${demo}`)).defects.find((item:{id:string;approved:number;evidence:unknown[]})=>item.id===grouped.id&&item.approved===0&&item.evidence.length>=3));

  assert.deepEqual(outcome.results.filter((item:{status:string})=>item.status==="failed").map((item:{id:string})=>item.id),
    ["api-stock","web-availability","web-availability"]);
  assert.equal((await waitForRun(desktop.request,demo,otherRun.id)).results.length,1);
  const outputCase=outcome.results.find((item:{id:string})=>item.id==="api-login");
  assert.equal(outputCase.preview.token,"[redacted]");

  await post(desktop.request,"environment",{projectId:demo,id:environment,name:"Isolated demo staging",kind:"staging",
    api:"",website:"",variables:{SEEDED_DEFECT:"off"},allowWrites:true});
  const repaired=await post(desktop.request,"run",{projectId:demo,environmentId:environment,suiteId:suite,selection:["api-stock"]});
  assert.equal((await waitForRun(desktop.request,demo,repaired.id)).status,"Passed");
  assert.equal((await read(desktop.request,`run/${kickoff.id}?project=${demo}`)).status,"Failed");
  await post(desktop.request,"environment",{projectId:demo,id:environment,name:"Isolated demo staging",kind:"staging",
    api:"",website:"",variables:{SEEDED_DEFECT:"on"},allowWrites:true});

  await post(desktop.request,"defect",{projectId:demo,runId:kickoff.id,caseId:"web-availability"});
  await post(desktop.request,"defect",{projectId:demo,runId:kickoff.id,caseId:"api-stock"});
  const bug=(await read(desktop.request,`overview?project=${demo}`)).defects.find((item:{case_id:string})=>item.case_id==="web-availability");
  await post(desktop.request,"defect-update",{projectId:demo,id:bug.id,severity:"critical",classification:"application defect",approved:true,status:"open"});

  const scheduled=await post(desktop.request,"schedule",{projectId:demo,environmentId:environment,suiteId:suite,
    name:"Verification daily",cron:"0 9 * * *",timezone:"UTC",enabled:true,retries:1,timeout:180,report:true});
  const scheduledAt=now()-500;
  write("UPDATE schedules SET next_at=? WHERE id=?",scheduledAt,scheduled.id);
  let scheduledRun:{id:string}|undefined;
  for(let attempt=0;attempt<20 && !scheduledRun;attempt++){
    scheduledRun=get("SELECT id FROM runs WHERE schedule_id=? AND slot=?",scheduled.id,scheduledAt);
    if (!scheduledRun) await pause(500);
  }
  assert.ok(scheduledRun,"Worker claims the due schedule without a browser request");
  const scheduledResult=await waitForRun(desktop.request,demo,scheduledRun.id);
  assert.equal(scheduledResult.results.length,36);
  await pause(2500);
  assert.equal(get<{count:number}>("SELECT count(*) count FROM runs WHERE schedule_id=? AND slot=?",scheduled.id,scheduledAt)?.count,1);
  assert.ok((await read(desktop.request,`overview?project=${demo}`)).reports.some((report:{title:string})=>report.title==="Scheduled regression report"));

  const slowTest={name:"Slow fixture read",kind:"api",method:"GET",path:"/products?slow=true",
    approved:true,assertions:[{kind:"status",value:200}]};
  const slowSuite=await post(desktop.request,"suite",{projectId:demo,name:"Worker timeout exercise",kind:"api",tag:"smoke",
    cases:Array.from({length:12},(_,index)=>({...slowTest,id:"slow-"+index}))});
  const retrySchedule=await post(desktop.request,"schedule",{projectId:demo,environmentId:environment,suiteId:slowSuite.id,
    name:"Timeout and retry",cron:"0 10 * * *",timezone:"UTC",enabled:false,retries:1,timeout:10,report:false});
  const startedRetry=await post(desktop.request,"schedule-run",{projectId:demo,id:retrySchedule.id});
  assert.equal((await waitForRun(desktop.request,demo,startedRetry.id)).status,"Timed Out");
  let retry:{id:string}|undefined;
  for(let attempt=0;attempt<10 && !retry;attempt++){
    retry=get("SELECT id FROM runs WHERE schedule_id=? AND attempt=1",retrySchedule.id);
    if(!retry) await pause(500);
  }
  assert.ok(retry,"Exactly one configured timeout retry was enqueued.");
  assert.equal((await waitForRun(desktop.request,demo,retry.id)).status,"Timed Out");

  const report=(await post(desktop.request,"report",{projectId:demo,title:"Commerce Regression Report",filters:{
    from:Date.now()-3_600_000,to:Date.now()+1000,suite,
  }})).id;
  await post(desktop.request,"invite",{projectId:demo,email:"former-user@example.invalid"},404);
  await post(desktop.request,"publish",{projectId:demo,id:report},404);
  const legacyId=randomUUID(),token=randomBytes(32).toString("base64url");
  write("INSERT INTO users SELECT ?,?,password,'customer' FROM users WHERE role='admin' LIMIT 1",legacyId,"former-user@example.invalid");
  write("INSERT INTO sessions VALUES (?,?,?)",digest(token),legacyId,now()+60_000);
  const legacy=await browser.newContext();
  await legacy.addCookies([{name:"qa_commercial_session",value:token,url:origin}]);
  await read(legacy.request,"session",401);
  await read(legacy.request,`report/${report}?project=${demo}`,401);
  await post(legacy.request,"login",{email:"former-user@example.invalid",password},401);
  await legacy.close();

  const browserFailure=outcome.results.find((item:{trace?:string;status:string})=>item.trace && item.status==="failed");
  assert.ok(browserFailure);
  const evidence=await desktop.request.get(route(`evidence/${kickoff.id}/${browserFailure.trace}?project=${demo}`));
  assert.equal(evidence.status(),200);
  assert.equal((await evidence.body()).subarray(0,2).toString(),"PK");
  const pdf=await desktop.request.get(route(`report/${report}?project=${demo}`));
  assert.equal(pdf.status(),200);
  const bytes=await pdf.body();
  assert.equal(bytes.subarray(0,4).toString(),"%PDF");
  await writeFile(join(output,"qa-ai-demo-commerce-report.pdf"),bytes);

  await admin.reload();
  await expect(admin.getByRole("heading",{name:"Overview",exact:true})).toBeVisible();
  await admin.getByLabel("Project",{exact:true}).selectOption(demo);
  await expect(admin.getByRole("heading",{name:"Not Ready",exact:true})).toBeVisible();
  await admin.screenshot({path:join(output,"admin-dashboard.png"),fullPage:true});
  assert.equal(await admin.evaluate(()=>document.documentElement.scrollWidth),1440);

  await admin.getByRole("button",{name:"Tests",exact:true}).click();
  await admin.getByRole("button",{name:"API",exact:true}).click();
  await admin.getByRole("button",{name:/Commerce API regression/}).click();
  await expect(admin.getByText("Open API request builder",{exact:true})).toBeVisible();
  await admin.getByRole("combobox",{name:/Request/}).selectOption("api-stock");
  await expect(admin.getByLabel("Relative URL")).toHaveValue("/products/mug");
  await admin.screenshot({path:join(output,"api-testing.png"),fullPage:false});
  await admin.getByRole("button",{name:"Results",exact:true}).click();
  await expect(admin.getByRole("heading",{name:"Execution history",exact:true})).toBeVisible();
  assert.equal(get<{integrity_check:string}>("PRAGMA integrity_check")?.integrity_check,"ok");
  assert.equal(get<{user_version:number}>("PRAGMA user_version")?.user_version,7);

  console.log(JSON.stringify({result:"passed",run:kickoff.id,scheduledRun:scheduledRun.id,report,
    api:outcome.results.filter((item:{profile?:string})=>!item.profile).length,
    chromium:outcome.results.filter((item:{profile?:string})=>item.profile).length,seededFailures:3}));
} finally {
  await browser.close();
}

// Run the exact deployment smoke against the isolated fixture before operational use.
const smoke=spawn(process.execPath,["commercial/ops/authenticated-smoke.cjs"],{
  env:{...process.env,QA_SMOKE_MODE:"fixture",QA_SMOKE_ORIGIN:origin},
  stdio:["pipe","inherit","inherit"],
});
smoke.stdin.end(email+"\n"+password+"\n");
assert.equal(await new Promise<number>((resolve,reject)=>{
  smoke.once("exit",code=>resolve(code??1));smoke.once("error",reject);
}),0,"Authenticated deployment smoke failed on isolated fixture.");
