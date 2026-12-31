import { processDraftJob } from "../src/lib/commercial/ai-draft-jobs";
import { setTimeout as pause } from "node:timers/promises";
import { bootstrapAdmin } from "../src/lib/commercial/auth";
import { all, audit, get, id, now, transaction, write } from "../src/lib/commercial/db";
import { recordWorkerHealth } from "../src/lib/commercial/health";
import { startFixture } from "../src/lib/commercial/fixture";
import { getProject, nextOccurrence, queueRun, type Schedule } from "../src/lib/commercial/project";
import { createReport } from "../src/lib/commercial/report";
import { runApi,runBrowser } from "../src/lib/commercial/runner";
import type { Result, Run, RunSnapshot } from "../src/lib/commercial/definitions";

const system = {id:"worker",email:"",role:"admin" as const};

async function tick() {
  transaction(() => {
    const timestamp=now();
    write("UPDATE runs SET status='Infrastructure Error',finished=?,error='Worker lease expired.' WHERE status='Running' AND started<?",timestamp,timestamp-960_000);
    const due = all<Schedule>("SELECT * FROM schedules WHERE enabled=1 AND next_at<=? ORDER BY next_at LIMIT 30",timestamp);
    for (const schedule of due) {
      try {
        const next = nextOccurrence(schedule.cron,schedule.timezone,timestamp);
        write("UPDATE schedules SET next_at=?,last_at=? WHERE id=?",next,timestamp,schedule.id);
      } catch {
        write("UPDATE schedules SET enabled=0 WHERE id=?",schedule.id);
        audit(system.id,"schedule.disabled_invalid_cron",schedule.project_id);
        continue;
      }
      try {
        queueRun(schedule.project_id,schedule.environment_id,schedule.suite_id,[],schedule,schedule.next_at);
        audit(system.id,timestamp-schedule.next_at>120_000 ? "schedule.catchup" : "schedule.queued",schedule.project_id);
      } catch {
        audit(system.id,"schedule.configuration_failed",schedule.project_id);
      }
    }
  });

  const run = transaction(() => {
    if (get("SELECT id FROM runs WHERE status='Running'")) return undefined;
    const queued = get<Run>("SELECT * FROM runs WHERE status='Queued' ORDER BY created LIMIT 1");
    if (queued) write("UPDATE runs SET status='Running',started=? WHERE id=?",now(),queued.id);
    return queued;
  });
  recordWorkerHealth();
  if (!run) return;
  const snapshot = JSON.parse(run.snapshot) as RunSnapshot;
  const project=getProject(system,run.project_id);
  const timeout = AbortSignal.timeout(snapshot.timeout*1000);
  const cancelled = new AbortController();
  const signal = AbortSignal.any([timeout,cancelled.signal]);
  const check = setInterval(()=>{
    if (get<{status:string}>("SELECT status FROM runs WHERE id=?",run.id)?.status==="Cancelled") cancelled.abort();
  },500);
  const heartbeat = setInterval(() => {
    try { recordWorkerHealth(); }
    catch { console.error("Worker heartbeat could not update the database."); }
  }, 4000);
  const results:Result[] = [];
  const record=(result:Result)=>{
    results.push(result);
    write("UPDATE runs SET results=? WHERE id=? AND status='Running'",JSON.stringify(results),run.id);
  };
  let error:string|null=null;
  let status="Passed";
  let fixture:Awaited<ReturnType<typeof startFixture>>|undefined;
  try {
    if (project.status !== "active" || project.customer_status==="inactive") throw new Error("Archived");
    const vars=Object.assign(Object.create(null),JSON.parse(snapshot.environment.variables)) as Record<string,string>;
    const defect=vars.SEEDED_DEFECT!=="off";
    const api=snapshot.cases.filter((item)=>item.kind==="api");
    if (api.length) {
      if (run.demo) fixture=await startFixture(defect);
      const writes=api.some((test)=>test.method!=="GET");
      for (const test of api) {
        signal.throwIfAborted();
        if (writes && results.some((item)=>item.status==="failed") && !run.demo) {
          record({ id:test.id,name:test.name,status:"skipped",assertions:[],duration:0,message:"A preceding request in the workflow failed." });
          continue;
        }
        record(await runApi(test,snapshot.environment,vars,signal,fixture?.origin));
        if (!run.demo) await pause(250,undefined,{signal});
      }
    }
    const web=snapshot.cases.filter((item)=>item.kind==="web");
    if (web.length) {
      await runBrowser(run.id,web,snapshot.profiles || ["desktop","mobile"],snapshot.environment,signal,
        run.demo ? ()=>startFixture(defect) : undefined,record);
    }
    signal.throwIfAborted();
    if (results.some((item)=>item.status==="failed")) status="Failed";
  } catch {
    status = cancelled.signal.aborted ? "Cancelled" : timeout.aborted ? "Timed Out" : "Infrastructure Error";
    for (const item of snapshot.cases) {
      const profiles=item.kind==="web" ? (snapshot.profiles || ["desktop","mobile"]) : [undefined];
      for (const profile of profiles) {
        if (!results.some((result)=>result.id===item.id && result.profile===profile)) {
          results.push({id:item.id,name:item.name,profile,status:"skipped",duration:0,assertions:[],message:"Execution stopped before this test finished."});
        }
      }
    }
    if (status !== "Cancelled") error = "The worker could not finish the suite. Check environment configuration, Chromium and timeout.";
  } finally { clearInterval(check); clearInterval(heartbeat); fixture?.close(); }

  const updated=write("UPDATE runs SET status=?,results=?,finished=?,error=? WHERE id=? AND status='Running'",status,JSON.stringify(results),now(),error,run.id);
  if (!updated.changes) return;
  audit(system.id,"run."+status.toLowerCase().replaceAll(" ","_"),run.project_id);
  if (!run.schedule_id) return;
  const schedule=get<Schedule>("SELECT * FROM schedules WHERE id=? AND enabled>=0",run.schedule_id);
  if (!schedule) return;
  const safeRetry=run.demo || snapshot.cases.every((item)=>item.kind==="api" && item.method==="GET");
  if (safeRetry && ["Infrastructure Error","Timed Out"].includes(status) && run.attempt<schedule.retries) {
    write(`INSERT OR IGNORE INTO runs(id,project_id,environment_id,suite_id,schedule_id,slot,attempt,kind,status,demo,snapshot,created,build_ref)
      VALUES(?,?,?,?,?,?,?,?,'Queued',?,?,?,?)`,id(),run.project_id,run.environment_id,run.suite_id,run.schedule_id,run.slot,
      run.attempt+1,run.kind,run.demo,run.snapshot,now(),run.build_ref??"");
  } else if (schedule.report && ["Passed","Failed"].includes(status)) {
    await createReport(project,`Scheduled regression report`,{from:run.created,to:now(),environment:run.environment_id,suite:run.suite_id});
  }
}

async function main() {
  if (process.env.QA_ADMIN_EMAIL && process.env.QA_ADMIN_PASSWORD) {
    await bootstrapAdmin(process.env.QA_ADMIN_EMAIL,process.env.QA_ADMIN_PASSWORD);
  }
  console.log("QA.AI commercial worker ready.");
  let drafting=false;
  const draftTick=()=>{if(drafting)return;drafting=true;void processDraftJob().catch(()=>console.error("AI draft worker failed.")).finally(()=>{drafting=false})};
  setInterval(draftTick,1500);draftTick();
  while (true) {
    try { await tick(); }
    catch { console.error("Commercial worker tick failed. Check database availability and configuration."); }
    await pause(2000);
  }
}
void main().catch(()=>{console.error("Could not start the commercial worker.");process.exitCode=1;});
