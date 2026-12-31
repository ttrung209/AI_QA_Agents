import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {webCaseSchema} from '../../src/lib/commercial/definitions';
test('seven public login sample cases validate URLs, password type and specific rejection messages',()=>{
 const cases=JSON.parse(readFileSync('commercial/samples/login-demo.json','utf8'));
 assert.equal(cases.length,7);
 for(const c of cases){assert.ok(webCaseSchema.safeParse(c).success);assert.equal(c.approved,false)}
 assert.ok(cases[0].steps.some((s:any)=>s.action==='attribute'&&s.value==='password'));
 for(const c of cases.slice(1)){assert.ok(c.steps.some((s:any)=>s.action==='url'));assert.ok(c.steps.some((s:any)=>s.action==='text'&&s.target.name==='Messages'))}
});
