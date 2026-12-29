import { timingSafeEqual, createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, CommercialError, get, transaction, write } from "@/lib/commercial/db";
import { throttle } from "@/lib/commercial/auth";
import { getProject, queueRun } from "@/lib/commercial/project";
import { buildPattern, releaseGate } from "@/lib/commercial/quality-gate";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"no-store"}});
const digest=(value:string)=>createHash("sha256").update(value).digest();
/** Disabled unless scoped explicitly. No cookie auth, dynamic targets or secret reads. */
export async function POST(request:Request) {
  try {
    const token=process.env.QA_CI_TOKEN;
    const config=z.object({project:z.uuid(),environment:z.uuid(),suites:z.array(z.uuid()).min(1).max(20)}).safeParse({
      project:process.env.QA_CI_PROJECT_ID,environment:process.env.QA_CI_ENVIRONMENT_ID,
      suites:process.env.QA_CI_SUITE_IDS?.split(",").map(value=>value.trim()),
    });
    if(!token || token.length<32 || !config.success) return json({error:"CI integration is not configured."},503);
    const auth=request.headers.get("authorization")??"";
    if(auth.length>4096 || !timingSafeEqual(digest(auth),digest("Bearer "+token))) return json({error:"Unauthorized"},401);
    throttle("ci:"+config.data.project,90,60_000);
    const reader=request.body?.getReader();
    if(!reader) return json({error:"Request body required."},400);
    const chunks:Uint8Array[]=[];let size=0;
    for(;;){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.length;if(size>8192){await reader.cancel();return json({error:"Request too large."},413);}chunks.push(chunk.value);}
    const input=z.discriminatedUnion("action",[
      z.object({action:z.literal("queue"),buildRef:z.string().regex(buildPattern),requestId:z.string().regex(buildPattern)}),
      z.object({action:z.literal("gate"),buildRef:z.string().regex(buildPattern),requestId:z.string().regex(buildPattern)}),
    ]).parse(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    const {project:projectId,environment,suites}=config.data;
    const project=getProject({id:"ci",email:"",role:"admin"},projectId);
    if(project.demo || project.status!=="active") return json({error:"CI requires an active non-demo project."},403);
    const suiteIds=[...new Set(suites)];
    // Validate configured scope before queuing; gate independently enforces all suites.
    if(input.action==="gate"){
      const gate=releaseGate(project,environment,input.buildRef,suiteIds);
      const expected=suiteIds.map(suiteId=>get<{run_id:string}>("SELECT run_id FROM ci_requests WHERE project_id=? AND request_key=?",projectId,
        digest(JSON.stringify([input.requestId,input.buildRef,environment,suiteId])).toString("hex"))?.run_id);
      if(expected.some(runId=>!runId)||gate.checks.some(check=>!expected.includes(check.runId))) return json({...gate,status:"UNKNOWN",releaseAllowed:false,reason:"Latest evidence does not correspond to this CI request."});
      return json(gate);
    }
    const runIds=transaction(()=>{
      const runs=suiteIds.map(suiteId=>{
        const requestKey=digest(JSON.stringify([input.requestId,input.buildRef,environment,suiteId])).toString("hex");
        const existing=get<{run_id:string}>("SELECT run_id FROM ci_requests WHERE project_id=? AND request_key=?",projectId,requestKey);
        if(existing)return existing.run_id;
        const runId=queueRun(projectId,environment,suiteId,[],undefined,undefined,["desktop","mobile"],input.buildRef);
        if(!runId)throw new CommercialError(409,"Execution could not be queued.");
        write("INSERT INTO ci_requests VALUES (?,?,?)",projectId,requestKey,runId);
        return runId;
      });
      audit("ci","ci.queued",projectId);
      return runs;
    });
    return json({runIds,buildRef:input.buildRef},202);
  }catch(error){
    if(error instanceof CommercialError)return json({error:error.message},error.status);
    if(error instanceof z.ZodError||error instanceof SyntaxError)return json({error:"Invalid CI request."},400);
    return json({error:"CI integration request failed."},500);
  }
}
