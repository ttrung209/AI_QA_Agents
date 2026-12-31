import { createServer } from "node:http";
import { connect, type Socket } from "node:net";
import { lookup } from "node:dns";
import { request } from "node:https";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import Ajv from "ajv";
import ipaddr from "ipaddr.js";
import { chromium, devices, type Page, type BrowserContext } from "playwright";
import { CommercialError } from "./db";
import type { ApiCase, Environment, Result, WebCase } from "./definitions";

const MAX_BODY = 262_144;
const sensitive = /token|secret|password|authorization|cookie|api[-_]?key|credit[-_]?card|email|phone/i;
const ajv = new Ajv({ strict: true, addUsedSchema: false });

export function approvedOrigin(value: string, writes = false) {
  try {
    const url = new URL(value);
    const approved = (writes ? process.env.QA_SANDBOX_ORIGINS : process.env.QA_APPROVED_ORIGINS) || "";
    if (url.protocol === "https:" && !url.username && !url.password && !url.port &&
        approved.split(",").map((origin) => origin.trim()).includes(url.origin) &&
        (!writes || approvedOrigin(url.origin))) return url.origin;
  } catch { /* report a single configuration error */ }
  return null;
}
function field(root: unknown, key: string): unknown {
  if (key === "$") return root;
  return key.split(".").reduce<unknown>((obj, name) =>
    obj && typeof obj === "object" && Object.hasOwn(obj,name) ? (obj as Record<string,unknown>)[name] : undefined, root);
}

export function redact(value: unknown, revealDemo = false, depth = 0): unknown {
  if (depth > 5) return "[…]";
  if (Array.isArray(value)) return value.slice(0,12).map((item) => redact(item,revealDemo,depth+1));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).slice(0,24).map(([key,item],index) => [
      revealDemo || /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/.test(key) ? key : `[field ${index+1}]`,
      sensitive.test(key) ? "[redacted]" : redact(item,revealDemo,depth+1),
    ]));
  }
  if (value === null || value === undefined) return value;
  return revealDemo ? (typeof value === "string" ? value.slice(0,160) : value) : `[${typeof value}]`;
}

function credential(environment: string, name: string) {
  try {
    const value = JSON.parse(process.env.QA_SECRET_REFS || "{}")[environment]?.[name];
    if (typeof value === "string" && value && !/[\r\n]/.test(value)) return value;
  } catch { /* do not expose secret store contents */ }
  throw new CommercialError(422,"A required credential reference is missing.");
}

function interpolate(text: string, vars: Record<string,string>, environment: string, allowSecrets = false) {
  return text.replace(/\{\{(var|secret):([A-Za-z_]\w*)\}\}/g, (_, type: string, name: string) => {
    if (type === "secret" && allowSecrets) return credential(environment,name);
    if (type === "var" && Object.hasOwn(vars,name)) return vars[name];
    throw new CommercialError(422,"A required variable or credential reference is missing.");
  });
}

function publicAddress(value: string) {
  try { return ipaddr.process(value).range() === "unicast"; }
  catch { return false; }
}

export function resolveTarget(path: string, base: string) {
  if (!path.startsWith("/") || path.startsWith("//") || /[\\\x00-\x20]|^\/%2f|\{\{|\}\}/i.test(path)) {
    throw new CommercialError(422,"Test paths must be relative to the approved environment.");
  }
  const root = new URL(base);
  const url = new URL(root.pathname.replace(/\/$/,"") + path, root.origin);
  const prefix = root.pathname.replace(/\/$/,"");
  if (url.origin !== root.origin || url.hash || (prefix && url.pathname !== prefix && !url.pathname.startsWith(prefix + "/"))) {
    throw new CommercialError(422,"The path falls outside the approved API base.");
  }
  return url;
}

async function httpsResponse(url: URL, method: string, headers: Record<string,string>, data: string | Buffer | undefined, signal: AbortSignal, maxBody = MAX_BODY) {
  return new Promise<{status:number; headers: Record<string,string>; body:Buffer}>((resolve,reject) => {
    if (ipaddr.isValid(url.hostname.replace(/^\[|\]$/g,""))) {
      reject(new CommercialError(422,"Use an approved public DNS hostname."));
      return;
    }
    const req = request(url, {
      method, headers, signal, agent:false,
      lookup(hostname, options, callback) {
        lookup(hostname,{ all:true },(error, addresses) => {
          if (error || !addresses.length || addresses.some(({address}) => !publicAddress(address))) {
            callback(new Error("Approved hostname must resolve exclusively to public addresses."),"",4);
          } else if (options.all) callback(null,addresses);
          else callback(null,addresses[0].address,addresses[0].family);
        });
      },
    }, (res) => {
      let size = 0;
      const parts: Buffer[] = [];
      res.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > maxBody) req.destroy(new CommercialError(422,"Response exceeds the size limit."));
        else parts.push(chunk);
      });
      res.on("error", reject);
      res.on("end", () => resolve({
        status: res.statusCode || 0,
        headers: Object.fromEntries(Object.entries(res.headers).map(([key,value]) => [key,Array.isArray(value) ? value.join("\n") : String(value)])),
        body: Buffer.concat(parts),
      }));
    });
    req.on("error", reject);
    req.end(data);
  });
}

function safeSchema(value: unknown, depth = 0): boolean {
  if (depth > 9 || !value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.entries(value).every(([key,item]) => {
    if (key === "properties") return Boolean(item && typeof item === "object" && !Array.isArray(item) &&
      Object.entries(item).length <= 32 && Object.values(item).every((child) => safeSchema(child,depth+1)));
    if (key === "items") return safeSchema(item,depth+1);
    return ["type","required","additionalProperties","minimum","maximum","minLength","maxLength","minItems","maxItems","enum","const"].includes(key);
  });
}

function evaluate(check: ApiCase["assertions"][number], status: number, elapsed: number, headers: Record<string,string>, payload: unknown, variables: Record<string,string>) {
  const value = "field" in check ? field(payload, check.field) : payload;
  switch (check.kind) {
    case "status": return status === check.value;
    case "milliseconds": return elapsed <= check.value;
    case "exists": return value !== undefined;
    case "equals": return isDeepStrictEqual(value, typeof check.value === "string" ? interpolate(check.value,variables,"") : check.value);
    case "type": return (Array.isArray(value) ? "array" : value === null ? "null" : typeof value) === check.value;
    case "header": return headers[check.field.toLowerCase()] === check.value;
    case "schema": return safeSchema(check.value) && ajv.validate(check.value,payload) === true;
    case "rule":
      if (check.operator === "contains") return typeof value === "string" && value.includes(String(check.value));
      return typeof value === "number" && typeof check.value === "number" &&
        (check.operator === "gte" ? value >= check.value : value <= check.value);
  }
}

export async function runApi(test: ApiCase, environment: Environment, vars: Record<string,string>, signal: AbortSignal, fixtureOrigin?: string): Promise<Result> {
  const started = Date.now();
  try {
    const base = fixtureOrigin ? fixtureOrigin + "/api" : environment.api;
    if (!fixtureOrigin && (!approvedOrigin(base) || (test.method !== "GET" &&
      (!environment.allow_writes || !approvedOrigin(base,true))))) throw new CommercialError(422,"The API origin or write operation is not approved.");
    const relative = test.path.replace(/\{\{var:([A-Za-z_]\w*)\}\}/g,(_,name:string) => encodeURIComponent(interpolate(`{{var:${name}}}`,vars,environment.id)));
    const url = resolveTarget(relative,base);
    for (const [key,text] of Object.entries(test.query || {})) url.searchParams.append(key,interpolate(text,vars,environment.id));
    const headers: Record<string,string> = { accept:"application/json" };
    for (const [key,text] of Object.entries(test.headers || {})) {
      if (!/^[A-Za-z0-9-]+$/.test(key) || sensitive.test(key) || /^(host|connection|content-length|transfer-encoding|proxy-.*|upgrade)$/i.test(key)) {
        throw new CommercialError(422,"An unsafe or credential header was supplied.");
      }
      headers[key.toLowerCase()] = interpolate(text,vars,environment.id);
    }
    const auth = test.auth;
    const authValue = (value: string) => interpolate(value,vars,environment.id,true);
    if (auth?.type === "bearer") headers.authorization = `Bearer ${authValue(auth.token)}`;
    if (auth?.type === "basic") headers.authorization = `Basic ${Buffer.from(authValue(auth.username)+":"+authValue(auth.password)).toString("base64")}`;
    if (auth?.type === "apiKey") {
      if (/^(host|connection|content-length|transfer-encoding|proxy-.*|upgrade)$/i.test(auth.header)) throw new CommercialError(422,"Invalid API key header.");
      headers[auth.header.toLowerCase()] = authValue(auth.value);
    }
    let data: string | undefined;
    if (test.form) {
      headers["content-type"] = "application/x-www-form-urlencoded";
      data = new URLSearchParams(Object.entries(test.form).map(([key,text]) => [key,interpolate(text,vars,environment.id)])).toString();
    } else if (test.body !== undefined) {
      const substitute = (value: unknown): unknown => typeof value === "string" ? interpolate(value,vars,environment.id) :
        Array.isArray(value) ? value.map(substitute) : value && typeof value === "object" ?
          Object.fromEntries(Object.entries(value).map(([key,child]) => [key,substitute(child)])) : value;
      headers["content-type"] = "application/json";
      data = JSON.stringify(substitute(test.body));
    }
    if (data && (test.method === "GET" || Buffer.byteLength(data) > 65_536)) throw new CommercialError(422,"Invalid request body.");
    if (data) headers["content-length"] = String(Buffer.byteLength(data));
    const requestSignal = AbortSignal.any([signal,AbortSignal.timeout(10_000)]);
    const result = fixtureOrigin ? await fetch(url,{method:test.method,headers,body:data,signal:requestSignal,redirect:"manual"})
      .then(async (res) => ({ status:res.status,headers:Object.fromEntries(res.headers),text:await res.text() })) :
      await httpsResponse(url,test.method,headers,data,requestSignal).then((res)=>({status:res.status,headers:res.headers,text:res.body.toString("utf8")}));
    const duration = Date.now()-started;
    let payload: unknown;
    try { payload = JSON.parse(result.text); } catch { payload = undefined; }
    const assertions = test.assertions.map((check) => ({
      label: check.kind === "status" ? `HTTP ${check.value}` :
        "field" in check ? `${check.kind}: ${check.field}` : check.kind,
      passed: evaluate(check,result.status,duration,result.headers,payload,vars),
    }));
    if (result.status >= 300 && result.status < 400) assertions.push({label:"No redirect",passed:false});
    if (assertions.every((item) => item.passed)) {
      for (const [key,path] of Object.entries(test.extract || {})) {
        const value = field(payload,path);
        if ((typeof value !== "number" && typeof value !== "string") || String(value).length > 4096) {
          assertions.push({label:`Extract ${key}`,passed:false});
        } else vars[key] = String(value);
      }
    }
    return { id:test.id,name:test.name,status:assertions.every((item) => item.passed) ? "passed" : "failed",duration,assertions,
      statusCode:result.status,size:Buffer.byteLength(result.text),
      headers:Object.fromEntries(Object.entries(result.headers).filter(([key,value]) =>
        (key==="content-type" && /^[a-z0-9.+-]+\/[a-z0-9.+-]+(?:;.*)?$/i.test(value)) ||
        (key==="content-length" && /^\d{1,9}$/.test(value)) ||
        (fixtureOrigin && key==="cache-control")).map(([key,value]) => [key,value.split(";")[0].slice(0,100)])),
      preview:redact(payload,Boolean(fixtureOrigin)) };
  } catch (error) {
    signal.throwIfAborted();
    return { id:test.id,name:test.name,status:"failed",duration:Date.now()-started,assertions:[],
      message:error instanceof CommercialError ? error.message : "Request could not complete within the allowed network policy and timeout." };
  }
}

async function scenario(page: Page, key: Extract<WebCase,{scenario:string}>["scenario"]) {
  const button = (name: string) => page.getByRole("button",{ name, exact:true });
  const says = (message: string) => page.getByRole("status").getByText(message,{exact:true}).waitFor();
  if (key === "search") {
    await page.getByLabel("Search products").fill("Canvas");
    await button("Search").click();
    await button("Canvas Bag").waitFor();
    await button("Travel Mug").waitFor({state:"hidden"});
    return;
  }
  if (key === "details" || key === "availability") {
    await button("Travel Mug").click();
    await page.getByRole("heading",{name:"Travel Mug — $24"}).waitFor();
    if (key === "availability") await says("8 in stock");
    return;
  }
  await page.getByLabel("Email").fill("shopper@example.invalid");
  await button("Sign in").click();
  await says("Signed in");
  if (key === "login") return;
  await button("Add Travel Mug").click();
  await says("Travel Mug added");
  if (key === "cart") {
    await button("Show cart").click();
    await says("1 item(s) in cart");
    return;
  }
  await button("Review checkout").click();
  await says("Checkout total $24");
  if (key === "checkout") return;
  await button("Place demo order").click();
  await says("Order created");
  if (key === "order") return;
  await button("Simulate payment").click();
  await says("Payment simulated");
  if (key === "payment") return;
  await button("Order history").click();
  await says("1 order(s) in history");
  if (key === "history") return;
  await button("Simulate refund").click();
  await says("Refund simulated");
}

export function artifactDirectory(runId: string) {
  return resolve(process.env.QA_ARTIFACT_DIR || ".commercial/artifacts",runId);
}

// Font icon glyphs may be included in accessible button names. Match the complete
// requested text, allowing only surrounding whitespace/private-use icon glyphs.
export function accessibleName(name:string) {
  const escaped=name.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  return new RegExp("^[\\s\\uE000-\\uF8FF]*"+escaped+"[\\s\\uE000-\\uF8FF]*$");
}

async function functionalSteps(page:Page,test:Extract<WebCase,{steps:unknown}>,environment:Environment,origin:string,onStep?:(index:number)=>void) {
  const variables=Object.assign(Object.create(null),JSON.parse(environment.variables)) as Record<string,string>;
  for (const [index,step] of test.steps.entries()) {
    onStep?.(index+1);
    if (step.action==="goto") {
      const base=environment.website || origin;
      await page.goto(resolveTarget(interpolate(step.path,variables,environment.id),base).href,{waitUntil:"domcontentloaded"});
    } else if (step.action==="url") {
      const expected=resolveTarget(interpolate(step.path,variables,environment.id),environment.website || origin);
      await page.waitForURL(url=>url.href===expected.href,{waitUntil:"commit"});
    } else if (step.action==="pageText") {
      // A same-URL form redirect may have committed while blocking scripts are still parsing the new document.
      await page.waitForLoadState("domcontentloaded",{timeout:60_000});
      await page.getByText(step.value,{exact:false}).waitFor({state:"visible"});
    } else if (step.action==="fieldVisible") {
      await page.getByLabel(step.label,{exact:true}).waitFor({state:"visible"});
    } else if (step.action==="attribute") {
      const field=page.getByLabel(step.label,{exact:true});
      await field.waitFor({state:"visible"});
      if(await field.getAttribute(step.name)!==step.value)throw new Error("Field attribute mismatch.");
    } else if (step.action==="fill") {
      await page.getByLabel(step.label,{exact:true}).fill(interpolate(step.value,variables,environment.id,true));
    } else {
      const target=page.getByRole(step.target.role,{name:accessibleName(step.target.name)});
      if (step.action==="click") await target.click();
      else if (step.action==="visible") await target.waitFor();
      else if (step.action==="text") await target.filter({hasText:step.value}).waitFor();
    }
  }
}

/** A single-origin HTTPS CONNECT proxy. Resolve before dialing and pin each tunnel to a public address.
 * Chromium handles TLS, cookies and redirects; no redirects can open another origin through this proxy.
 */
export async function startBrowserProxy(origin:string,addresses=(hostname:string)=>new Promise<{address:string;family:number}[]>((yes,no)=>lookup(hostname,{all:true},(error,items)=>error?no(error):yes(items)))) {
  const approved=new URL(origin),sockets=new Set<Socket>();
  const server=createServer((_req,res)=>{res.writeHead(403);res.end()});
  server.on("connect",(req,client,head)=>{
    const socket=client as Socket;socket.setNoDelay(true);sockets.add(socket);socket.on("close",()=>sockets.delete(socket));
    const reject=()=>{socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n")};
    if(req.url!==approved.hostname+":443" || sockets.size>64){reject();return}
    socket.on("error",()=>{});
    void addresses(approved.hostname).then(items=>{
      if(!items.length||items.some(item=>!publicAddress(item.address))){reject();return}
      const upstream=connect({host:items[0].address,port:443,family:items[0].family});
      upstream.setNoDelay(true);sockets.add(upstream);upstream.setTimeout(30000,()=>upstream.destroy());
      upstream.on("close",()=>{sockets.delete(upstream);socket.destroy()});
      socket.on("close",()=>upstream.destroy());
      upstream.on("error",()=>socket.destroy());
      upstream.on("connect",()=>{socket.write("HTTP/1.1 200 Connection Established\r\n\r\n");if(head.length)upstream.write(head);upstream.pipe(socket);socket.pipe(upstream)});
    }).catch(reject);
  });
  await new Promise<void>((yes,no)=>{server.once("error",no);server.listen(0,"127.0.0.1",()=>{server.off("error",no);yes()})});
  const address=server.address() as {port:number};
  return {server:"http://127.0.0.1:"+address.port,close:()=>{for(const socket of sockets)socket.destroy();server.close()}};
}

async function restrictContext(context:BrowserContext,origin:string,environment:Environment,signal:AbortSignal,proxyHttp:boolean,onBlocked?:(reason:string)=>void) {
  await context.routeWebSocket("**/*",(socket)=>socket.close());
  await context.route("**/*",async (route) => {
    try {
      const req=route.request();
      const url=new URL(req.url());
      if (url.origin!==origin) return await route.abort();
      if (!proxyHttp) return await route.continue();
      const method=req.method();
      if (!["GET","HEAD","POST","PUT","PATCH","DELETE"].includes(method) ||
          (!["GET","HEAD"].includes(method) && (!environment.allow_writes || !approvedOrigin(origin,true)))) {
        onBlocked?.("Login or form submission was blocked: this environment is read-only. Enable login and form submissions for an approved sandbox, then run again.");
        return await route.abort();
      }
      const body=req.postDataBuffer() || undefined;
      if (body && body.length>65_536) return await route.abort();
      // Every initial request is checked here. Redirect connections remain confined by the proxy.
      await route.continue();
    } catch {
      await route.abort().catch(()=>{});
    }
  });
}

export async function runBrowser(runId: string, tests: WebCase[], profiles: ("desktop"|"mobile")[],
    environment:Environment, signal: AbortSignal, fixture?: () => Promise<{origin:string;close:()=>void}>, onResult?: (result:Result)=>void) {
  const approved=fixture ? "" : approvedOrigin(environment.website,Boolean(environment.allow_writes));
  if (!fixture && !approved) throw new CommercialError(422,"The browser target is not approved.");
  const capture=Boolean(fixture) || JSON.parse(environment.variables).CAPTURE_BROWSER_EVIDENCE==="true";
  if (capture) await mkdir(artifactDirectory(runId),{recursive:true,mode:0o700});
  const proxy=fixture?undefined:await startBrowserProxy(approved!);
  let browser;
  try { browser = await chromium.launch({
    timeout:15_000,
    ...(process.env.QA_CHROMIUM_EXECUTABLE ? {executablePath:process.env.QA_CHROMIUM_EXECUTABLE} : {}),
    ...(fixture ? {} : {
      proxy:{server:proxy!.server,bypass:"<-loopback>"},
      args:["--disable-quic","--force-webrtc-ip-handling-policy=disable_non_proxied_udp"],
    }),
  });
  } catch(error) {proxy?.close();throw error}
  const abort = () => void browser.close().catch(() => {});
  signal.addEventListener("abort",abort,{once:true});
  const results: Result[] = [];
  try {
    for (const profile of profiles) {
      for (const test of tests) {
        signal.throwIfAborted();
        const started = Date.now();
        const server = fixture ? await fixture() : undefined;
        const origin=server?.origin || approved || "";
        try {
          const context = await browser.newContext({ ...devices[profile === "desktop" ? "Desktop Chrome" : "Pixel 7"],serviceWorkers:"block" });
          try {
            let blockedReason="";
            let rejectBlocked:(reason:Error)=>void=()=>{};
            const blocked=new Promise<never>((_,reject)=>{rejectBlocked=reject});
            await restrictContext(context,origin,environment,signal,!fixture,reason=>{blockedReason=reason;rejectBlocked(new Error(reason))});
            if (capture) await context.tracing.start({screenshots:true,snapshots:true});
            const page = await context.newPage();
            page.setDefaultTimeout(fixture ? 3200 : 30_000);
            page.setDefaultNavigationTimeout(60_000);
            const file = `${test.id}-${profile}`;
            let passed = false;
            let failureStep = 0;
            try {
              if ("scenario" in test) {
                await page.goto(origin);
                await scenario(page,test.scenario);
              } else await Promise.race([functionalSteps(page,test,environment,origin,step=>{failureStep=step}),blocked]);
              passed = true;
            } catch { /* record a failed functional assertion without retaining customer content */ }
            // Evidence collection has its own timeout and must not stop subsequent checks.
            let artifact:string|undefined,trace:string|undefined;
            if (capture) {
              try {
                await page.screenshot({path:resolve(artifactDirectory(runId),file+".png"),timeout:10_000,animations:"disabled"});
                artifact=file+".png";
              } catch { /* preserve functional result even if rendering evidence times out */ }
              try {
                await context.tracing.stop({path:resolve(artifactDirectory(runId),file+".zip")});
                trace=file+".zip";
              } catch { /* expose only evidence that was successfully written */ }
            }
            const result:Result={id:test.id,name:test.name,profile,status:passed ? "passed" : "failed",duration:Date.now()-started,
              assertions:[{label:test.name,passed}],message:passed ? (capture && (!artifact || !trace) ? "Browser checks passed; some evidence could not be captured." : undefined) : blockedReason || "Step "+failureStep+" failed: an expected result was missing or a request was blocked. Check the selected target, permissions and locator.",
              artifact,trace};
            results.push(result);
            onResult?.(result);
          } finally { await context.close(); }
        } finally { server?.close(); }
      }
    }
    return results;
  } finally { signal.removeEventListener("abort",abort); await browser.close();proxy?.close(); }
}
