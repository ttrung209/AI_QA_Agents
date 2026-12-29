import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {createRequire} from "node:module";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
const {createHandler,VERSION}=createRequire(import.meta.url)("../ops/mcp-readonly.cjs");
const p1="11111111-1111-4111-8111-111111111111",p2="22222222-2222-4222-8222-222222222222";
function fixture(path=":memory:"){
  const db=new DatabaseSync(path);
  db.exec(`
    CREATE TABLE customers(id TEXT,demo INTEGER);
    CREATE TABLE projects(id TEXT,customer_id TEXT);
    CREATE TABLE runs(project_id TEXT,status TEXT);
    CREATE TABLE defects(project_id TEXT,status TEXT,approved INTEGER,severity TEXT);
    CREATE TABLE repository_snapshots(project_id TEXT);
    CREATE TABLE repository_files(project_id TEXT);
    CREATE TABLE ai_request_usage(project_id TEXT,total_tokens INTEGER,estimated_usd REAL);
    INSERT INTO customers VALUES ('a',0),('b',1);
    INSERT INTO projects VALUES ('${p1}','a'),('${p2}','b');
    INSERT INTO runs VALUES ('${p1}','Passed'),('${p2}','Failed'),('${p2}','Failed');
    INSERT INTO defects VALUES ('${p1}','open',1,'critical'),('${p2}','open',1,'critical');
    INSERT INTO repository_snapshots VALUES ('${p1}'),('${p2}');
    INSERT INTO repository_files VALUES ('${p1}'),('${p2}'),('${p2}');
    INSERT INTO ai_request_usage VALUES ('${p1}',25,NULL),('${p1}',NULL,NULL),('${p2}',700,100);
    PRAGMA query_only=ON;
  `);
  return db;
}
const call=(id:number,method:string,params:object={})=>({jsonrpc:"2.0",id,method,params});
function ready(handle:Function){
  const init=handle(call(1,"initialize",{protocolVersion:VERSION,capabilities:{},clientInfo:{name:"fixture",version:"1"}}));
  assert.equal(init.result.protocolVersion,VERSION);
  assert.equal(handle({jsonrpc:"2.0",method:"notifications/initialized"}),undefined);
}
test("MCP lifecycle, tool registry, and scoped aggregate evidence without secret or cross-project IDs",()=>{
  const db=fixture();
  try{
    const handler=createHandler(db,p1);
    assert.equal(handler(call(0,"tools/list")).error.code,-32002);
    ready(handler);
    const list=handler(call(2,"tools/list")).result.tools;
    assert.equal(list.length,3);assert.ok(list.every((t:any)=>t.annotations.readOnlyHint===true));
    const read=(name:string)=>JSON.parse(handler(call(3,"tools/call",{name,arguments:{}})).result.content[0].text);
    const quality=read("quality_summary");
    assert.equal(quality.retainedRuns.Passed,1);
    assert.equal(quality.retainedRuns.Failed,0);
    assert.equal(quality.approvedOpenHighOrCritical,1);
    assert.equal(quality.releaseAllowed,false);
    assert.equal(read("repository_index_status").fileCount,1);
    const usage=read("ai_usage_summary");
    assert.equal(usage.knownTokens,25);
    assert.equal(usage.unknownTokenRecords,1);
    assert.equal(usage.knownEstimatedUsd,null);
    assert.ok(!JSON.stringify(quality).includes(p1));assert.ok(!JSON.stringify(usage).includes(p2));
    assert.throws(()=>db.exec("DELETE FROM runs"));
  }finally{db.close();}
});
test("MCP denies arbitrary SQL, caller-supplied project switches, malformed requests and unknown scopes",()=>{
  const db=fixture();
  try{
    assert.throws(()=>createHandler(db,"no-scope"));
    assert.throws(()=>createHandler(db,"33333333-3333-4333-8333-333333333333"));
    const handler=createHandler(db,p1);ready(handler);
    assert.equal(handler(call(4,"tools/call",{name:"quality_summary",arguments:{projectId:p2}})).error.code,-32602);
    assert.equal(handler(call(5,"tools/call",{name:"execute_sql",arguments:{sql:"DELETE FROM runs"}})).error.code,-32602);
    assert.equal(handler(call(6,"resources/list")).error.code,-32601);
    assert.equal(handler({jsonrpc:"2.0",id:null,method:"ping"}).error.code,-32600);
    assert.equal(handler(call(7,"tools/list",{cursor:"anything"})).error.code,-32602);
  }finally{db.close();}
});

test("stdio subprocess returns only JSON-RPC lines and keeps the local file unchanged",()=>{
  const dir=mkdtempSync(join(tmpdir(),"qa-mcp-test-")),path=join(dir,"fixture.sqlite");
  try{
    const db=fixture(path);db.close();
    const hash=()=>createHash("sha256").update(readFileSync(path)).digest("hex");
    const before=hash();
    const messages=[call(1,"initialize",{protocolVersion:VERSION,capabilities:{},clientInfo:{name:"fixture",version:"1"}}),
      {jsonrpc:"2.0",method:"notifications/initialized"},call(2,"tools/list"),call(3,"tools/call",{name:"quality_summary"})];
    const proc=spawnSync(process.execPath,["commercial/ops/mcp-readonly.cjs"],{
      input:messages.map(m=>JSON.stringify(m)).join("\n")+"\n",encoding:"utf8",timeout:10000,
      env:{...process.env,QA_MCP_DB_PATH:path,QA_MCP_PROJECT_ID:p1},
    });
    assert.equal(proc.status,0);
    const rows=proc.stdout.trim().split("\n").map(line=>JSON.parse(line));
    assert.deepEqual(rows.map(row=>row.id),[1,2,3]);
    assert.equal(JSON.parse(rows[2].result.content[0].text).retainedRuns.Passed,1);
    assert.equal(hash(),before);
    assert.ok(!proc.stdout.includes(p1));assert.ok(!proc.stdout.includes(p2));
  }finally{rmSync(dir,{recursive:true,force:true});}
});
