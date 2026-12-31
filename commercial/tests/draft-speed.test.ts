import test from 'node:test';import assert from 'node:assert/strict';
import {draftGenerationConfig,DRAFT_TIMEOUT_MS} from '../../src/lib/ai';
import {mergeDraftJob} from '../../src/lib/commercial/draft-progress';
import {readDesignDraft} from '../../src/lib/commercial/design-skills';
import {designPrompt} from '../../src/lib/commercial/golden-eval';
test('interactive Gemini drafts use low reasoning and one bounded request, scoped to compatible models',()=>{
 const config=draftGenerationConfig('gemini-3.5-flash');
 assert.deepEqual(config.thinkingConfig,{thinkingLevel:'LOW'});assert.equal(config.httpOptions?.retryOptions?.attempts,1);assert.equal(config.httpOptions?.timeout,DRAFT_TIMEOUT_MS);assert.ok(config.abortSignal);
 assert.equal(draftGenerationConfig('gemini-3.5-flash',2000).thinkingConfig?.thinkingLevel,'MINIMAL');
 assert.equal(draftGenerationConfig('gemini-3.5-flash',7000).thinkingConfig?.thinkingLevel,'LOW');
 assert.equal(draftGenerationConfig('gemini-2.5-flash').thinkingConfig,undefined);
 assert.equal(draftGenerationConfig('gemini-3-pro-preview').thinkingConfig,undefined);
});
test('delayed or null polling cannot overwrite a newer job or regress its completed/validating status',()=>{
 const completed={id:'a',created:10,status:'completed'};
 assert.equal(mergeDraftJob(completed,{...completed,status:'generating'}),completed);
 assert.equal(mergeDraftJob(completed,null),completed);
 const validating={...completed,status:'validating'};
 assert.equal(mergeDraftJob(validating,{...completed,status:'queued'}),validating);
 assert.equal(mergeDraftJob(completed,{id:'older',created:9,status:'generating'}),completed);
 const next={id:'b',created:11,status:'queued'};assert.equal(mergeDraftJob(completed,next),next);
});
test('message assertions need no invented accessible role; document grounding still checks the exact message',()=>{
 const source='Open /login and verify Your username is invalid!';
 const testcase={id:'message',name:'Rejected login',kind:'web',steps:[{action:'goto',path:'/login'},{action:'pageText',value:'Your username is invalid!'}]};
 const result=readDesignDraft({cases:[{testcase,evidence:source}],gaps:[]},source,'web','document-grounded');assert.equal(result.cases.length,1);assert.equal(result.cases[0].approved,false);
 assert.match(designPrompt('web','functional'),/Never invent role=status/);
 const missing=readDesignDraft({cases:[{testcase:{...testcase,steps:[testcase.steps[0],{action:'pageText',value:'made up'}]},evidence:source}],gaps:[]},source,'web','document-grounded');assert.equal(missing.cases.length,0);assert.ok(missing.gaps.length);
});
test('Gemini SDK sends the fast draft configuration and does not silently retry failures',async()=>{
 const {callAIJSON}=await import('../../src/lib/ai');const original=globalThis.fetch;let calls=0;let body:any;
 try{
  globalThis.fetch=(async(_url,init)=>{calls++;body=JSON.parse(String(init?.body));assert.ok(init?.signal);return new Response(JSON.stringify({candidates:[{content:{role:'model',parts:[{text:'{"cases":[]}'}]},finishReason:'STOP'}]}),{headers:{'content-type':'application/json'}})}) as typeof fetch;
  const request={provider:'gemini' as const,model:'gemini-3.5-flash',apiKey:'synthetic-test-key',systemInstruction:'Return JSON.',prompt:'Short documented requirement.',interactiveDraft:true};
  assert.deepEqual(await callAIJSON(request),{cases:[]});assert.equal(calls,1);assert.equal(body.generationConfig.thinkingConfig.thinkingLevel,'MINIMAL');assert.equal(body.generationConfig.temperature,undefined);
  calls=0;globalThis.fetch=(async()=>{calls++;return new Response(JSON.stringify({error:{code:503,message:'Untrusted provider details',status:'UNAVAILABLE'}}),{status:503,headers:{'content-type':'application/json'}})}) as typeof fetch;
  await assert.rejects(()=>callAIJSON(request),/temporarily unavailable/);assert.equal(calls,1);
 }finally{globalThis.fetch=original}
});
