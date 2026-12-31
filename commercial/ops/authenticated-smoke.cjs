/* Browser smoke of the existing synthetic demo. No business records are created or edited.
 * Credentials are provided through private stdin (email line, password line).
 * No traces, screenshots, response bodies, cookies, URLs or secrets are logged.
 */
"use strict";
const { chromium, devices } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const production = "https://qaagent.minhstudy.com";
const origin = process.env.QA_SMOKE_ORIGIN || production;
const fixture = process.env.QA_SMOKE_MODE === "fixture";
let stage = "configuration";
function requireOrigin() {
  const url = new URL(origin);
  assert.equal(url.origin, origin);
  assert.ok(origin === production || (fixture && url.protocol === "http:" &&
    url.hostname === "127.0.0.1" && url.port), "Unapproved smoke origin");
}
const credentials = () => {
  const input = fs.readFileSync(0, "utf8");
  const [email, password, trailing] = input.split(/\r?\n/);
  assert.ok(email && password && (!trailing), "Two credential lines required");
  assert.ok(input.split(/\r?\n/).length <= 3, "Unexpected input");
  return { email, password };
};
const root = "/api/commercial/";
const demoLabel = "E-commerce Quality Assurance";
const heading = (page, name) => page.getByRole("heading", {name, exact:true});
const button = (page, name) => page.getByRole("button", {name, exact:true});
const text = (page, name) => page.getByText(name, {exact:true});
const schema = {type:"object",properties:{quantity:{type:"integer",minimum:1,maximum:10},note:{type:"string",minLength:1,maxLength:8}},required:["quantity"],additionalProperties:false};
async function visible(locator) { await locator.waitFor({state:"visible",timeout:20000}); }
async function go(page, name) {
  const toggle = button(page,"Toggle menu");
  if (await toggle.isVisible() && await toggle.getAttribute("aria-expanded") !== "true") await toggle.click();
  await page.getByRole("navigation",{name:"QA Workspace",exact:true}).getByRole("button",{name,exact:true}).click();
}
async function smoke(browser, profile, options, auth) {
  const context = await browser.newContext({...options,reducedMotion:"reduce",acceptDownloads:false,serviceWorkers:"block"});
  let projectId;
  let signedIn = false;
  const errors = [], unexpected = [], blocked = [], checks = [];
  // Only this application's same-origin requests and three narrow POST operations
  // may pass. The synthetic validator accepts exactly the constant fixture schema.
  await context.route("**/*", async route => {
    const req = route.request(), url = new URL(req.url()), method = req.method();
    if (url.origin !== origin) { blocked.push("external"); return route.abort(); }
    if (method === "GET" || method === "HEAD") return route.continue();
    if (method === "POST" && [root+"login",root+"logout"].includes(url.pathname) && !url.search) return route.continue();
    if (method === "POST" && url.pathname === root+"synthetic-data" && !url.search && projectId) {
      try {
        const body=req.postDataJSON();
        if (body.projectId===projectId && JSON.stringify(body.schema)===JSON.stringify(schema) &&
          Object.keys(body).every(k=>["projectId","schema"].includes(k))) return route.continue();
      } catch { /* deny malformed or unexpected data */ }
    }
    blocked.push("unexpected mutation"); return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror",() => errors.push("pageerror"));
  page.on("response",response => {
    if (signedIn && response.status()>=400 && new URL(response.url()).pathname.startsWith(root)) {
      // An initial anonymous session check is expected before authentication.
      unexpected.push(response.status());
    }
  });
  async function verify(name, fn) {
    stage=profile+"/"+name;
    await fn();
    stage=profile+"/"+name+"/post-check";
    const size=await page.evaluate(()=>({width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth}));
    assert.ok(size.scrollWidth<=size.width,"Horizontal overflow");
    assert.equal(errors.length,0,"Page error");
    assert.equal(unexpected.length,0,"Unexpected API failure");
    assert.equal(blocked.length,0,"Blocked request");
    checks.push(name);
    return size;
  }
  try {
    await verify("login", async()=>{
      assert.equal((await page.goto(origin,{waitUntil:"domcontentloaded",timeout:30000})).status(),200);
      stage=profile+"/login/form";
      await visible(heading(page,"Sign in"));
      await page.getByLabel("Email",{exact:true}).fill(auth.email);
      await page.getByLabel("Password",{exact:true}).fill(auth.password);
      stage=profile+"/login/submit";
      const loginResponse=page.waitForResponse(r=>new URL(r.url()).pathname===root+"login"&&r.request().method()==="POST");
      await button(page,"Sign in").click();
      const loginResult=await loginResponse;
      console.log(JSON.stringify({profile,loginHttpStatus:loginResult.status()}));
      assert.equal(loginResult.status(),200,"Login response was not successful");
      stage=profile+"/login/overview";
      await visible(heading(page,"Overview"));
      signedIn=true;
      const picker=page.getByRole("combobox",{name:"Project",exact:true});
      stage=profile+"/login/project";
      await picker.selectOption({label:demoLabel});
      projectId=await picker.inputValue();
      await visible(text(page,"Demo data"));
      await visible(heading(page,"Recent runs"));
    });
    await verify("requirements-repository",async()=>{
      await go(page,"Requirements");
      await visible(heading(page,"Requirement traceability"));
      await visible(heading(page,"Repository knowledge"));
    });
    await verify("browser-tests",async()=>{
      await go(page,"Tests");
      await button(page,"Browser").click();
      await visible(heading(page,"Run tests"));
      await visible(heading(page,"Test suites"));
    });
    await verify("api-synthetic",async()=>{
      stage=profile+"/api-synthetic/tab";
      await button(page,"API").click();
      await visible(heading(page,"Synthetic data & contract lab"));
      stage=profile+"/api-synthetic/open";
      await text(page,"Generate boundary examples").click();
      // The built-in sample is explicitly allowed and identical to the existing
      // responsive CI scenario. Never submit an arbitrary production schema.
      stage=profile+"/api-synthetic/submit";
      const responsePromise=page.waitForResponse(r=>new URL(r.url()).pathname===root+"synthetic-data"&&r.request().method()==="POST");
      await button(page,"Generate validated examples").click();
      const result=await responsePromise;
      assert.equal(result.status(),200);
      stage=profile+"/api-synthetic/results";
      await visible(text(page,"Lower boundary"));
      await visible(text(page,"Upper boundary"));
    });
    await verify("executions",async()=>{
      await go(page,"Results");
      await visible(heading(page,"Execution history"));
    });
    await verify("defects-maintenance",async()=>{
      await button(page,"Defects").click();
      await visible(heading(page,"Failure intelligence"));
      await visible(heading(page,"Flaky test candidates"));
      await visible(heading(page,"Review-only locator maintenance"));
      await text(page,"Prepare maintenance evidence").click();
      assert.equal(await button(page,"Prepare review proposal").isEnabled(),false);
    });
    await verify("reports-gates-ai-eval",async()=>{
      await go(page,"Reports");
      await visible(heading(page,"Release quality gate"));
      await visible(heading(page,"AI quality & generation history"));
      await text(page,"Reviewed golden datasets & model promotion evidence").click();
      await text(page,"Create an immutable reviewed dataset").click();
      assert.equal(await button(page,"Save reviewed dataset").isEnabled(),false);
      await visible(heading(page,"Report history"));
    });
    const measured=await verify("performance-security",async()=>{
      await visible(heading(page,"Performance regression evidence"));
      await text(page,"Compare build timings").click();
      assert.equal(await button(page,"Compare performance").isEnabled(),false);
      await text(page,"Security & release readiness").click();
      await button(page,"Check security posture").click();
      await visible(text(page,"Overall readiness"));
      await visible(text(page,"Off-host backup and recovery"));
      // An existing report preview is a GET; not a new report.
      const preview=button(page,"Preview");
      if (await preview.count()) {
        await preview.first().click();
        await visible(heading(page,"Report preview"));
        await button(page,"Close preview").click();
      }
    });
    // Logout creates no business evidence and revokes this test session.
    stage=profile+"/logout";
    await button(page,"Sign out").click();
    signedIn=false;
    await visible(heading(page,"Sign in"));
    assert.equal((await context.request.get(origin+root+"session")).status(),401);
    checks.push("logout");
    console.log(JSON.stringify({profile, ...measured, checks, result:"PASS",pageErrors:errors.length,unapprovedRequests:blocked.length}));
  } finally {
    if (signedIn) {
      try { await context.request.post(origin+root+"logout",{headers:{origin},data:{}}); } catch { /* transient network failure; no credential persistence */ }
    }
    await context.close();
  }
}
(async()=>{
  requireOrigin();
  const auth=credentials();
  const browser=await chromium.launch({headless:true,...(process.env.QA_CHROMIUM_EXECUTABLE?{executablePath:process.env.QA_CHROMIUM_EXECUTABLE}:{})});
  try {
    await smoke(browser,"desktop",{viewport:{width:1440,height:900}},auth);
    await smoke(browser,"mobile",{...devices["iPhone 13"],viewport:{width:390,height:844}},auth);
  } finally { await browser.close(); }
})().catch(error=>{console.error("Authenticated smoke failed at "+stage+" ("+(error?.name==="TimeoutError"?"timeout":"check failure")+"); no sensitive details logged.");process.exitCode=1;});
