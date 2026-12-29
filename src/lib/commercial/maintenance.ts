import { createHash } from "node:crypto";
import { z } from "zod";
import type { Result, Run, RunSnapshot } from "./definitions";
import { CommercialError } from "./db";
const role=z.enum(["button","link","heading","textbox","checkbox","status","tab"]);
const observed=z.object({role,name:z.string().trim().min(1).max(140),visible:z.boolean()}).strict();
export const maintenanceSchema=z.object({
  runId:z.string().uuid(),caseId:z.string().regex(/^[\w-]{1,72}$/),profile:z.enum(["desktop","mobile"]),
  step:z.number().int().min(1).max(35),snapshotDigest:z.string().regex(/^[a-f0-9]{64}$/),
  elements:z.array(observed).min(1).max(120),reviewed:z.literal(true),
}).strict();
const normalized=(name:string)=>name.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/g," ");
export function proposeLocator(run:Run,input:unknown){
  const p=maintenanceSchema.parse(input);
  if(run.id!==p.runId||run.status!=="Failed")throw new CommercialError(409,"Select the exact failed execution.");
  const snapshot=JSON.parse(run.snapshot) as RunSnapshot;
  const result=(JSON.parse(run.results) as Result[]).find(r=>r.id===p.caseId&&r.profile===p.profile&&r.status==="failed");
  if(!result)throw new CommercialError(404,"Failed browser case and profile not found.");
  const test=snapshot.cases.find(c=>c.id===p.caseId);
  if(!test||test.kind!=="web"||!("steps"in test))throw new CommercialError(422,"Guided scenarios do not expose repairable locator definitions.");
  const step=test.steps[p.step-1];
  const evidence={runId:p.runId,caseId:p.caseId,profile:p.profile,step:p.step,snapshotDigest:p.snapshotDigest,
    definitionDigest:createHash("sha256").update(JSON.stringify(test)).digest("hex")};
  const reason=(message:string)=>({status:"ABSTAIN" as const,message,evidence,proposal:null,autoApply:false});
  if(!step||!(step.action==="visible"||step.action==="text"))return reason("Only read-only visibility or text assertions may be considered. Never heal clicks, fills or navigation.");
  // A failed functional case does not identify a failed step. The operator attests
  // this step and the observed elements came from separately reviewed evidence.
  if(p.elements.some(e=>e.role===step.target.role&&e.name===step.target.name&&e.visible))return reason("Original locator is visible; investigate timing or application behavior instead.");
  const expected=normalized(step.target.name);
  if(!expected)return reason("No comparable semantic name.");
  const matches=p.elements.filter(e=>e.visible&&e.role===step.target.role&&normalized(e.name)===expected);
  if(matches.length!==1)return reason("No unique like-for-like visible element. Investigate manually.");
  const candidate=matches[0];
  // Preserve action and assertion value exactly. Any meaningful text or role change abstains.
  return {status:"REVIEW_REQUIRED" as const,message:"A unique same-role name differs only by normalization. Confirm expected intent and rerun in staging before editing the original test.",
    evidence,proposal:{before:step,after:{...step,target:{role:step.target.role,name:candidate.name}},approved:false},autoApply:false};
}
