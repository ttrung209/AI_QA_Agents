// Isolated real UI/API/SQLite test. The provider response is injected locally, never sent to an external AI.
const {spawn,execFileSync}=require('node:child_process');
const {mkdtempSync}=require('node:fs');const {tmpdir}=require('node:os');const {join,resolve}=require('node:path');const {randomBytes}=require('node:crypto');
const assert=require('node:assert/strict');const {chromium}=require('@playwright/test');
const repo=resolve(__dirname,'../..'),dir=mkdtempSync(join(tmpdir(),'qa-draft-browser-'));
const origin='http://127.0.0.1:39126',password=randomBytes(22).toString('hex');
const env={...process.env,QA_DB_PATH:join(dir,'workspace.sqlite'),QA_ARTIFACT_DIR:join(dir,'artifacts'),QA_AI_VAULT_KEY:randomBytes(32).toString('hex'),QA_PUBLIC_ORIGIN:origin,QA_ADMIN_EMAIL:'draft-ui@example.invalid',QA_ADMIN_PASSWORD:password};
function script(text){execFileSync(process.execPath,['--import','tsx','--input-type=module','-e',text],{cwd:repo,env,stdio:['ignore','pipe','pipe']})}
(async()=>{
 script(`import {bootstrapAdmin} from './src/lib/commercial/auth.ts';import {seedDemo} from './src/lib/commercial/project.ts';import {get} from './src/lib/commercial/db.ts';await bootstrapAdmin(process.env.QA_ADMIN_EMAIL,process.env.QA_ADMIN_PASSWORD);seedDemo(get('SELECT id,email,role FROM users LIMIT 1'));`);
 const web=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','39126'],{cwd:repo,env,stdio:'ignore'});
 let browser;
 try{
  for(let n=0;n<70;n++){if(await fetch(origin).then(r=>r.ok).catch(()=>false))break;await new Promise(r=>setTimeout(r,250))}
  browser=await chromium.launch({timeout:30000});
  const context=await browser.newContext({viewport:{width:1360,height:900}});const p=await context.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
  await p.goto(origin);await p.getByLabel('Email',{exact:true}).fill(env.QA_ADMIN_EMAIL);await p.getByLabel('Password',{exact:true}).fill(password);await p.getByRole('button',{name:'Sign in',exact:true}).click();
  await p.getByRole('button',{name:'Requirements',exact:true}).click();await p.getByLabel('Requirement',{exact:true}).fill('Open /catalog and verify the heading Catalog.');
  await p.getByLabel('Test design skill').selectOption('document-grounded');
  await p.getByText('AI provider settings',{exact:true}).click();await p.getByLabel('AI provider',{exact:true}).selectOption('openai');
  const synthetic='synthetic-browser-credential-not-real';await p.getByLabel('AI API key',{exact:true}).fill(synthetic);await p.getByRole('button',{name:'Save API key',exact:true}).click();await p.getByText('✓ An encrypted API key is saved for this provider.',{exact:true}).waitFor();
  assert.equal(await p.getByLabel('AI API key',{exact:true}).inputValue(),'');
  await p.getByRole('button',{name:'Overview',exact:true}).click();await p.getByRole('button',{name:'Requirements',exact:true}).click();
  assert.equal(await p.getByLabel('Requirement',{exact:true}).inputValue(),'Open /catalog and verify the heading Catalog.');assert.equal(await p.getByLabel('AI provider',{exact:true}).inputValue(),'openai');
  await p.getByRole('button',{name:'Generate AI draft',exact:true}).click();await p.getByRole('progressbar',{name:'AI generation activity'}).waitFor();
  const running=await context.request.get(origin+'/api/commercial/session');const project=(await running.json()).projects[0].id;
  const state=await context.request.get(origin+'/api/commercial/ai-draft-job?project='+project);const jobId=(await state.json()).job.id;
  await p.getByRole('button',{name:'Overview',exact:true}).click();
  script(`import {processDraftJob} from './src/lib/commercial/ai-draft-jobs.ts';await processDraftJob(async()=>({cases:[{testcase:{id:'catalog',name:'Catalog check',kind:'web',steps:[{action:'goto',path:'/catalog'},{action:'visible',target:{role:'heading',name:'Catalog'}}]},evidence:'Open /catalog and verify the heading Catalog.'}],gaps:[]}));`);
  await p.reload();await p.getByRole('button',{name:'Requirements',exact:true}).click();await p.getByRole('button',{name:'Open generated draft',exact:true}).waitFor();
  assert.equal(await p.getByLabel('Requirement',{exact:true}).inputValue(),'Open /catalog and verify the heading Catalog.');
  const result=await context.request.get(origin+'/api/commercial/ai-draft-job?project='+project);assert.equal((await result.json()).job.id,jobId);
  const browserStorage=await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage]));assert.ok(!browserStorage.includes(synthetic));
  await p.getByRole('button',{name:'Open generated draft',exact:true}).click();const text=p.getByLabel('Structured test cases');await p.getByText('Advanced JSON editor',{exact:true}).click();let draft=JSON.parse(await text.inputValue());draft[0].name='Edited retained draft';await text.fill(JSON.stringify(draft));
  await p.getByRole('button',{name:'Overview',exact:true}).click();await p.getByRole('button',{name:'Tests',exact:true}).click();await p.getByText('Advanced JSON editor',{exact:true}).click();assert.match(await text.inputValue(),/Edited retained draft/);
  await p.getByRole('button',{name:'Back to suites',exact:true}).click();await p.getByRole('button',{name:'New suite',exact:true}).waitFor();await p.getByRole('button',{name:'Overview',exact:true}).click();await p.getByRole('button',{name:'Tests',exact:true}).click();await p.getByText('Advanced JSON editor',{exact:true}).click();assert.match(await text.inputValue(),/Edited retained draft/);
  await p.getByRole('button',{name:'Requirements',exact:true}).click();await p.getByText('AI provider settings',{exact:true}).click();await p.getByRole('button',{name:'Remove saved API key',exact:true}).click();await p.getByText('No saved key for this provider.',{exact:true}).waitFor();
  await p.getByRole('button',{name:'Tests',exact:true}).click();
  await p.getByRole('button',{name:'Add browser scenario',exact:true}).click();
  await p.getByRole('button',{name:'Approve all',exact:true}).click();
  for(const box of await p.getByLabel(/^Approve /).all())assert.equal(await box.isChecked(),true);
  await p.getByRole('button',{name:'Unapprove all',exact:true}).click();
  for(const box of await p.getByLabel(/^Approve /).all())assert.equal(await box.isChecked(),false);
  await p.getByRole('button',{name:'Approve all',exact:true}).click();
  await p.getByLabel('Suite name',{exact:true}).fill('Saved browser smoke');
  if(!await text.isVisible())await p.getByText('Advanced JSON editor',{exact:true}).click();
  const validDraft=await text.inputValue();
  const invalid=JSON.parse(validDraft);invalid[0].steps=[{action:'goto',path:'/catalog'}];await text.fill(JSON.stringify(invalid));
  await p.getByRole('button',{name:'Save suite',exact:true}).click();
  await p.getByRole('alert').filter({hasText:'Case 1 is invalid'}).waitFor();
  assert.equal(await p.getByRole('button',{name:'Run suite',exact:true}).count(),0);
  await text.fill(validDraft);
  const saveResponse=p.waitForResponse(r=>r.url().endsWith('/api/commercial/suite'));
  await p.getByRole('button',{name:'Save suite',exact:true}).click();
  const response=await saveResponse;assert.equal(response.status(),200);const savedSuite=await response.json();assert.ok(savedSuite.id);
  await p.getByRole('heading',{name:'Run tests',exact:true}).waitFor();
  await p.getByRole('button',{name:'Run suite',exact:true}).waitFor();
  const persisted=await context.request.get(origin+'/api/commercial/overview?project='+project);
  assert.ok((await persisted.json()).suites.some(s=>s.id===savedSuite.id&&s.name==='Saved browser smoke'));
  const failedSave=async route=>route.fulfill({status:400,contentType:'application/json',body:JSON.stringify({error:'Synthetic save failure'})});
  await p.route('**/api/commercial/suite',failedSave);await p.getByRole('button',{name:'Save suite',exact:true}).click();
  await p.locator('form').filter({has:p.getByRole('button',{name:'Save suite',exact:true})}).getByRole('alert').filter({hasText:'Synthetic save failure'}).waitFor();
  await p.unroute('**/api/commercial/suite',failedSave);
  await p.setViewportSize({width:390,height:844});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(errors,[]);console.log('PASS actual UI/API/SQLite: encrypted saved key, navigation, refresh while generating, result recovery, retained review edits and key removal. No external AI calls.');
 }catch(e){if(browser){const pages=browser.contexts()[0]?.pages();if(pages?.[0])console.error((await pages[0].locator('main').innerText()).slice(0,1800))}throw e}finally{await browser?.close();web.kill('SIGTERM')}
})().catch(e=>{console.error(e);process.exitCode=1});
