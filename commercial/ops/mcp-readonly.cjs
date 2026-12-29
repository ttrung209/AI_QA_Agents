/* Project-scoped MCP stdio server for a locally authorized, read-only SQLite copy.
 * Implements the pinned 2025-11-25 protocol's tools-only subset.
 * No network listeners, arbitrary SQL, repository content, raw records or write tools.
 */
"use strict";
const { DatabaseSync }=require("node:sqlite");
const { lstatSync }=require("node:fs");
const { isAbsolute }=require("node:path");
const readline=require("node:readline");
const VERSION="2025-11-25";
const INFO={name:"qa-ai-evidence",version:"1.0.0"};
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const object=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const schema={type:"object",properties:{},additionalProperties:false};
const statuses=["Queued","Running","Passed","Failed","Cancelled","Timed Out","Infrastructure Error"];
const tool=(name,description)=>({name,description,inputSchema:schema,annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false,idempotentHint:true}});
const registry=[
  tool("quality_summary","Read aggregate retained run counts, demo status and approved open high/critical defect count for the operator-configured project. Not release authorization."),
  tool("repository_index_status","Read whether a curated repository snapshot is present and its file count, without returning file names, contents or commit identifiers."),
  tool("ai_usage_summary","Read aggregate retained provider request counts and known token/cost totals, with explicit unknown coverage. No provider calls."),
];
function createHandler(db,projectId) {
  if(!idPattern.test(projectId))throw Error("Invalid configured project scope.");
  if(!db.prepare("SELECT 1 AS present FROM projects WHERE id=?").get(projectId))throw Error("Configured project unavailable.");
  let initialized=false,ready=false;
  const reply=(id,result)=>({jsonrpc:"2.0",id,result});
  const fail=(id,code,message)=>({jsonrpc:"2.0",id,error:{code,message}});
  const toolResult=(value,isError=false)=>({content:[{type:"text",text:JSON.stringify(value)}],isError});
  function run(name){
    if(name==="quality_summary"){
      const rows=db.prepare("SELECT status,COUNT(*) AS count FROM runs WHERE project_id=? GROUP BY status").all(projectId);
      const counts=Object.fromEntries(statuses.map(s=>[s,rows.find(r=>r.status===s)?.count??0]));
      counts.Other=rows.filter(r=>!statuses.includes(r.status)).reduce((total,r)=>total+r.count,0);
      const demo=db.prepare("SELECT c.demo FROM projects p JOIN customers c ON p.customer_id=c.id WHERE p.id=?").get(projectId);
      const defects=db.prepare("SELECT COUNT(*) AS count FROM defects WHERE project_id=? AND status='open' AND approved=1 AND severity IN ('high','critical')").get(projectId);
      return {retainedRuns:counts,demo:demo?.demo===1,approvedOpenHighOrCritical:defects.count,releaseAllowed:false};
    }
    if(name==="repository_index_status"){
      const snapshot=db.prepare("SELECT 1 AS present FROM repository_snapshots WHERE project_id=?").get(projectId);
      const files=db.prepare("SELECT COUNT(*) AS count FROM repository_files WHERE project_id=?").get(projectId);
      return {hasSnapshot:Boolean(snapshot),fileCount:files.count};
    }
    if(name==="ai_usage_summary"){
      const r=db.prepare("SELECT COUNT(*) AS requests,COUNT(total_tokens) AS tokenKnown,SUM(total_tokens) AS tokens,COUNT(estimated_usd) AS costKnown,SUM(estimated_usd) AS usd FROM ai_request_usage WHERE project_id=?").get(projectId);
      return {requests:r.requests,knownTokenRecords:r.tokenKnown,knownTokens:r.tokens,unknownTokenRecords:r.requests-r.tokenKnown,
        knownCostRecords:r.costKnown,knownEstimatedUsd:r.usd,unknownCostRecords:r.requests-r.costKnown,invoice:false};
    }
    throw Error("Unknown tool.");
  }
  return function handle(message){
    if(!object(message)||message.jsonrpc!=="2.0"||typeof message.method!=="string")return fail(null,-32600,"Invalid Request");
    const hasId=Object.hasOwn(message,"id");
    const id=message.id;
    if(hasId&&!(typeof id==="string"||(typeof id==="number"&&Number.isSafeInteger(id))))return fail(null,-32600,"Invalid Request");
    if(!hasId){
      if(message.method==="notifications/initialized"&&initialized)ready=true;
      return undefined;
    }
    const params=message.params??{};
    if(!object(params))return fail(id,-32602,"Invalid params");
    if(message.method==="ping")return reply(id,{});
    if(message.method==="initialize"){
      if(initialized||typeof params.protocolVersion!=="string"||!object(params.capabilities)||!object(params.clientInfo))
        return fail(id,-32602,"Invalid initialization");
      initialized=true;
      // Return the one supported version; the client must disconnect if it
      // cannot speak it. Do not claim newest protocol compatibility.
      return reply(id,{protocolVersion:VERSION,capabilities:{tools:{listChanged:false}},serverInfo:INFO});
    }
    if(!ready)return fail(id,-32002,"Server not initialized");
    if(message.method==="tools/list"){
      if(Object.keys(params).some(k=>k!=="_meta"))return fail(id,-32602,"Invalid listing params");
      return reply(id,{tools:registry});
    }
    if(message.method==="tools/call"){
      if(typeof params.name!=="string"||!registry.some(t=>t.name===params.name))return fail(id,-32602,"Unknown tool");
      const args=params.arguments??{};
      if(!object(args)||Object.keys(args).length!==0||Object.keys(params).some(k=>!["name","arguments","_meta"].includes(k)))
        return fail(id,-32602,"No caller-selected project or other arguments allowed");
      try{return reply(id,toolResult(run(params.name)));}
      catch{return reply(id,toolResult({error:"Evidence unavailable."},true));}
    }
    return fail(id,-32601,"Method not found");
  };
}
function main(){
  const path=process.env.QA_MCP_DB_PATH??"",project=process.env.QA_MCP_PROJECT_ID??"";
  if(!isAbsolute(path)||!idPattern.test(project))throw Error("Explicit local database path and project scope required.");
  const stat=lstatSync(path);
  if(!stat.isFile()||stat.isSymbolicLink())throw Error("Regular database file required.");
  const db=new DatabaseSync(path,{readOnly:true,allowExtension:false});
  db.exec("PRAGMA query_only=ON; PRAGMA busy_timeout=1000;");
  const handle=createHandler(db,project);
  const input=readline.createInterface({input:process.stdin,crlfDelay:Infinity,terminal:false});
  input.on("line",line=>{
    let response;
    if(Buffer.byteLength(line,"utf8")>65536){response={jsonrpc:"2.0",id:null,error:{code:-32600,message:"Message too large"}};}
    else{
      try{response=handle(JSON.parse(line));}
      catch{response={jsonrpc:"2.0",id:null,error:{code:-32700,message:"Parse error"}};}
    }
    if(response!==undefined)process.stdout.write(JSON.stringify(response)+"\n");
  });
  input.on("close",()=>db.close());
}
if(require.main===module){
  try{main();}catch{console.error("QA.AI MCP startup denied: verify local read-only data and scope.");process.exitCode=1;}
}
module.exports={createHandler,VERSION};
