import test from 'node:test';import assert from 'node:assert/strict';import {connect} from 'node:net';import {startBrowserProxy} from '../../src/lib/commercial/runner';
test('browser transport rejects other hosts, ports, IP literals and private DNS without dialing upstream',async()=>{
 let lookups=0;const proxy=await startBrowserProxy('https://approved.example',async()=>{lookups++;return [{address:'127.0.0.1',family:4}]});
 async function request(authority:string){return new Promise<string>((yes,no)=>{
  const endpoint=new URL(proxy.server);const socket=connect({host:endpoint.hostname,port:Number(endpoint.port)},()=>socket.write(`CONNECT ${authority} HTTP/1.1\r\nHost: ${authority}\r\n\r\n`));
  socket.setTimeout(1500,()=>{socket.destroy();no(Error('Proxy test timeout'))});socket.on('error',no);socket.once('data',data=>{yes(data.toString());socket.destroy()});
 })}
 try{
  for(const target of ['other.example:443','approved.example:8443','127.0.0.1:443','approved.example:443@other.example:443'])assert.match(await request(target),/^HTTP\/1.1 403/);
  assert.equal(lookups,0);
  assert.match(await request('approved.example:443'),/^HTTP\/1.1 403/);assert.equal(lookups,1);
 }finally{proxy.close()}
});
