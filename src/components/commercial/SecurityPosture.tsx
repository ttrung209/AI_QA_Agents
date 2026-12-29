"use client";
import {useState} from "react";
import type {securityPosture} from "@/lib/commercial/security-posture";
type Request=(path:string,body?:unknown)=>Promise<any>;
export function SecurityPosture({project,request}:{project:string;request:Request}){
  const [data,setData]=useState<ReturnType<typeof securityPosture>|null>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  async function refresh(){
    setBusy(true);setError("");setData(null);
    try{setData(await request("security-posture?"+new URLSearchParams({project})));}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <details className="cq-panel"><summary><strong>Security &amp; release readiness</strong></summary>
    <p className="cq-muted">Read-only, redacted server configuration checks and manual control gaps. This is not a security audit, compliance certification or release permission.</p>
    <button className="cq-button" type="button" disabled={busy} onClick={refresh}>Check security posture</button>
    {error&&<p role="alert" className="cq-error">{error}</p>}
    {data&&<><div className="cq-row"><strong>Overall readiness</strong><span className="cq-status" data-state={data.overall}>{data.overall}</span></div>
      {data.checks.map(c=><div className="cq-row" key={c.control}><div><strong>{c.control}</strong><p className="cq-muted">{c.detail}</p></div><span className="cq-status" data-state={c.status}>{c.status}</span></div>)}</>}
  </details>;
}
