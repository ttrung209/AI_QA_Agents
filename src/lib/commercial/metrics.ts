import { createHash, timingSafeEqual } from "node:crypto";
import { all, get, now } from "./db";

const tokenFormat = /^[A-Za-z0-9._~-]{32,256}$/;
const digest = (value:string) => createHash("sha256").update(value).digest();
type Env = Record<string,string|undefined>;
export function metricAccess(env:Env, authorization:string|null):200|401|404 {
  const token=env.QA_METRICS_TOKEN;
  if (!token || !tokenFormat.test(token) || token===env.QA_CI_TOKEN) return 404;
  const match=/^Bearer ([A-Za-z0-9._~-]{32,256})$/.exec(authorization??"");
  return match && timingSafeEqual(digest(token),digest(match[1])) ? 200 : 401;
}

const states = ["Queued","Running","Passed","Failed","Cancelled","Timed Out","Infrastructure Error"] as const;
const labelNames = ["queued","running","passed","failed","cancelled","timed_out","infrastructure_error"] as const;
type RunCount = {demo:number;status:string;count:number};
type QueueAge = {demo:number;oldest:number|null};
export type MetricSnapshot = {sampledAt:number;heartbeat:number|null;counts:RunCount[];queue:QueueAge[]};
const count = (n:unknown) => typeof n==="number"&&Number.isSafeInteger(n)&&n>=0?n:0;
export function renderMetrics(data:MetricSnapshot) {
  const current=data.sampledAt;
  const heartbeat=data.heartbeat;
  const known=typeof heartbeat==="number"&&Number.isFinite(heartbeat)&&heartbeat>0&&heartbeat<=current;
  const age=known?(current-heartbeat)/1000:null;
  const lines=[
    "# HELP qa_worker_ready Whether a current valid worker heartbeat exists (0 or 1).",
    "# TYPE qa_worker_ready gauge",
    "qa_worker_ready "+(age!==null&&age<=25?1:0),
    "# HELP qa_worker_heartbeat_known Whether heartbeat age is available.",
    "# TYPE qa_worker_heartbeat_known gauge",
    "qa_worker_heartbeat_known "+(known?1:0),
    "# HELP qa_worker_heartbeat_age_seconds Age of the most recent worker heartbeat when known.",
    "# TYPE qa_worker_heartbeat_age_seconds gauge",
  ];
  if(age!==null)lines.push("qa_worker_heartbeat_age_seconds "+age);
  lines.push("# HELP qa_retained_run_records Number of records retained by status and demo scope (not a counter).",
    "# TYPE qa_retained_run_records gauge");
  for(const [demo,scope] of [[0,"live"],[1,"demo"]] as const){
    for(let i=0;i<states.length;i++){
      const row=data.counts.find(r=>r.demo===demo&&r.status===states[i]);
      lines.push('qa_retained_run_records{scope="'+scope+'",state="'+labelNames[i]+'"} '+count(row?.count));
    }
    const other=data.counts.filter(r=>r.demo===demo&&!states.includes(r.status as typeof states[number])).reduce((n,r)=>n+count(r.count),0);
    lines.push('qa_retained_run_records{scope="'+scope+'",state="other"} '+other);
  }
  lines.push("# HELP qa_oldest_queued_run_age_seconds Age of oldest queued run; zero if queue empty.",
    "# TYPE qa_oldest_queued_run_age_seconds gauge");
  for(const [demo,scope] of [[0,"live"],[1,"demo"]] as const){
    const oldest=data.queue.find(r=>r.demo===demo)?.oldest;
    const value=oldest!==null&&oldest!==undefined&&Number.isFinite(oldest)?Math.max(0,(current-oldest)/1000):0;
    lines.push('qa_oldest_queued_run_age_seconds{scope="'+scope+'"} '+value);
  }
  return lines.join("\n")+"\n";
}
export function collectMetrics():MetricSnapshot {
  const sampledAt=now();
  const heartbeat=get<{last_seen:number}>("SELECT last_seen FROM worker_health WHERE id=1")?.last_seen??null;
  const counts=all<RunCount>("SELECT demo,status,COUNT(*) AS count FROM runs GROUP BY demo,status");
  const queue=all<QueueAge>("SELECT demo,MIN(created) AS oldest FROM runs WHERE status='Queued' GROUP BY demo");
  return {sampledAt,heartbeat,counts,queue};
}
