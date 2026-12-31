import test from 'node:test';import assert from 'node:assert/strict';import {createServer} from 'node:http';import {mkdtempSync} from 'node:fs';import {join} from 'node:path';import {tmpdir} from 'node:os';
import {runBrowser} from '../../src/lib/commercial/runner';
test('same-URL form redirect waits for document parsing before matching the returned message',async()=>{
 process.env.QA_ARTIFACT_DIR=mkdtempSync(join(tmpdir(),'qa-document-ready-'));
 const results=await runBrowser('redirect-readiness',[{id:'message',name:'Rejected login message',kind:'web',approved:false,steps:[{action:'goto',path:'/login'},{action:'click',target:{role:'button',name:'Login'}},{action:'url',path:'/login'},{action:'pageText',value:'Your password is invalid!'}]}],['desktop'],{id:'fixture',project_id:'fixture',name:'Fixture',kind:'custom',website:'',api:'',variables:'{}',allow_writes:0},AbortSignal.timeout(20000),async()=>{
  let submitted=false;
  const server=createServer((req,res)=>{
   if(req.url==='/authenticate'){submitted=true;res.writeHead(303,{location:'/login'});res.end();return}
   if(req.url==='/slow.js'){setTimeout(()=>{res.writeHead(200,{'content-type':'application/javascript'});res.end('/* intentionally delayed document parser */')},3600);return}
   res.writeHead(200,{'content-type':'text/html'});
   res.end(submitted?'<!doctype html><head><script src="/slow.js"></script></head><body><p>Your password is invalid!</p></body>':'<!doctype html><body><form method="post" action="/authenticate"><button>Login</button></form></body>');
  });
  await new Promise<void>(yes=>server.listen(0,'127.0.0.1',yes));
  return {origin:'http://127.0.0.1:'+(server.address() as {port:number}).port,close:()=>server.close()};
 });
 assert.equal(results[0].status,'passed');assert.ok(results[0].trace);
});
