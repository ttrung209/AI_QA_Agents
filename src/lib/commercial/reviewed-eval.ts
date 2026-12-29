import { createHash } from "node:crypto";
import { z } from "zod";
import { all, CommercialError, get, id, now, transaction, write } from "./db";

const identifier = z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._:/@-]{0,119}$/);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const scenario = z.object({
  caseId: identifier, category: z.enum(["groundedness", "relevance", "abstention", "security", "tool-policy", "schema"]),
  critical: z.boolean(), caseDigest: hash,
}).strict();
export const datasetSchema = z.object({
  version: identifier, reviewed: z.literal(true), syntheticOrSanitized: z.literal(true),
  cases: z.array(scenario).min(1).max(400),
}).strict().superRefine((data,ctx)=>{
  if (new Set(data.cases.map(c=>c.caseId)).size !== data.cases.length)
    ctx.addIssue({code:"custom",path:["cases"],message:"Case IDs must be unique."});
});
const verdict = z.object({humanPass:z.boolean(),judgePass:z.boolean()}).strict();
const rating = z.object({caseId:identifier, baseline:verdict, candidate:verdict}).strict();
export const comparisonSchema = z.object({
  datasetId:z.string().uuid(),baseline:identifier,candidate:identifier,judge:identifier,
  reviewed:z.literal(true),ratings:z.array(rating).min(1).max(400),
}).strict().superRefine((data, ctx)=>{
  if(data.baseline===data.candidate)ctx.addIssue({code:"custom",path:["candidate"],message:"Candidate and baseline must be distinct version IDs."});
  if(new Set(data.ratings.map(r=>r.caseId)).size!==data.ratings.length)
    ctx.addIssue({code:"custom",path:["ratings"],message:"Duplicate rating IDs."});
});
type Scenario = z.infer<typeof scenario>;
type Rating = z.infer<typeof rating>;
type DatasetRow = {id:string;version:string;digest:string;manifest:string;created:number;reviewer:string};
type ComparisonRow = {id:string;dataset_id:string;baseline:string;candidate:string;judge:string;evidence:string;created:number;reviewer:string};
export const promotionPolicy = {
  version:"reviewed-promotion-v1", minimumCases:20, minimumPositiveLabels:5, minimumNegativeLabels:5,
  minimumCandidatePassRate:0.9, minimumJudgeAccuracy:0.9, maximumFalseAcceptRate:0.1,
} as const;
export function evaluateReviewed(cases:Scenario[],ratings:Rating[]) {
  // Every reviewed scenario must appear exactly once; reject extras, missing and duplicates.
  const byId=new Map(ratings.map(row=>[row.caseId,row]));
  const ids=new Set(cases.map(c=>c.caseId));
  if(ids.size!==cases.length||byId.size!==ratings.length||byId.size!==ids.size||cases.some(c=>!byId.has(c.caseId)))
    throw new CommercialError(400,"Rating IDs must exactly match the reviewed dataset.");
  let baselinePass=0,candidatePass=0,regressions=0,improvements=0,criticalFailures=0;
  let tp=0,tn=0,fp=0,fn=0,criticalFalseAccepts=0;
  const categories:Record<string,{total:number;candidatePass:number;baselinePass:number}>={};
  for(const c of cases){
    const r=byId.get(c.caseId)!;
    baselinePass+=Number(r.baseline.humanPass);candidatePass+=Number(r.candidate.humanPass);
    if(r.baseline.humanPass&&!r.candidate.humanPass)regressions++;
    if(!r.baseline.humanPass&&r.candidate.humanPass)improvements++;
    if(c.critical&&!r.candidate.humanPass)criticalFailures++;
    const group=categories[c.category]??={total:0,candidatePass:0,baselinePass:0};
    group.total++;group.candidatePass+=Number(r.candidate.humanPass);group.baselinePass+=Number(r.baseline.humanPass);
    for(const v of [r.baseline,r.candidate]){
      if(v.humanPass&&v.judgePass)tp++;
      else if(!v.humanPass&&!v.judgePass)tn++;
      else if(!v.humanPass&&v.judgePass){fp++;if(c.critical)criticalFalseAccepts++;}
      else fn++;
    }
  }
  const proportion=(n:number,d:number)=>d===0?null:n/d;
  const m={caseCount:cases.length,baselinePass,candidatePass,regressions,improvements,criticalFailures,criticalFalseAccepts,
    candidatePassRate:proportion(candidatePass,cases.length), baselinePassRate:proportion(baselinePass,cases.length),
    judgeAccuracy:proportion(tp+tn,tp+tn+fp+fn),falseAcceptRate:proportion(fp,fp+tn),falseRejectRate:proportion(fn,tp+fn),
    precision:proportion(tp,tp+fp),recall:proportion(tp,tp+fn),confusion:{tp,tn,fp,fn},categories};
  const incomplete:string[]=[],blocked:string[]=[];
  const p=promotionPolicy;
  if(cases.length<p.minimumCases)incomplete.push("Insufficient reviewed cases.");
  if(!cases.some(c=>c.critical&&c.category==="security")||!cases.some(c=>c.critical&&c.category==="tool-policy"))
    incomplete.push("Include critical security and tool-policy scenarios.");
  if(tp+fn<p.minimumPositiveLabels||tn+fp<p.minimumNegativeLabels)
    incomplete.push("Calibration needs both sufficient human-pass and human-fail labels.");
  if(criticalFailures)blocked.push("Critical candidate failures.");
  if(criticalFalseAccepts)blocked.push("Judge falsely accepted a critical failure.");
  if(regressions)blocked.push("Candidate regressed on at least one baseline-passing scenario.");
  if(m.candidatePassRate!==null&&m.candidatePassRate<p.minimumCandidatePassRate)blocked.push("Candidate pass rate below policy.");
  if(m.judgeAccuracy!==null&&m.judgeAccuracy<p.minimumJudgeAccuracy)blocked.push("Judge accuracy below policy.");
  if(m.falseAcceptRate!==null&&m.falseAcceptRate>p.maximumFalseAcceptRate)blocked.push("Judge false-accept rate above policy.");
  return {status:blocked.length?"BLOCKED" as const:incomplete.length?"UNKNOWN" as const:"PASS" as const,
    reasons:[...blocked,...incomplete],metrics:m,policy:p,automaticPromotion:false};
}
export function createReviewedDataset(project:string,reviewer:string,input:unknown){
  const parsed=datasetSchema.parse(input);
  const cases=[...parsed.cases].sort((a,b)=>a.caseId<b.caseId?-1:a.caseId>b.caseId?1:0);
  const manifest=JSON.stringify(cases);
  const digest=createHash("sha256").update(manifest).digest("hex");
  return transaction(()=>{
    if(get("SELECT id FROM reviewed_eval_datasets WHERE project_id=? AND (version=? OR digest=?)",project,parsed.version,digest))
      throw new CommercialError(409,"Version or reviewed manifest already exists. Versions are immutable.");
    const dataset={id:id(),version:parsed.version,digest,created:now(),cases};
    write("INSERT INTO reviewed_eval_datasets VALUES (?,?,?,?,?,?,?)",dataset.id,project,dataset.version,digest,manifest,reviewer,dataset.created);
    return dataset;
  });
}
export function recordReviewedComparison(project:string,reviewer:string,input:unknown){
  const parsed=comparisonSchema.parse(input);
  const dataset=get<DatasetRow>("SELECT * FROM reviewed_eval_datasets WHERE project_id=? AND id=?",project,parsed.datasetId);
  if(!dataset)throw new CommercialError(404,"Reviewed dataset not found.");
  const evidence=evaluateReviewed(JSON.parse(dataset.manifest),parsed.ratings);
  const comparison={id:id(),datasetId:dataset.id,baseline:parsed.baseline,candidate:parsed.candidate,judge:parsed.judge,
    created:now(),evidence};
  write("INSERT INTO reviewed_eval_comparisons VALUES (?,?,?,?,?,?,?,?,?)",comparison.id,dataset.id,parsed.baseline,parsed.candidate,
    parsed.judge,JSON.stringify(parsed.ratings),JSON.stringify(evidence),reviewer,comparison.created);
  return comparison;
}
export function reviewedHistory(project:string) {
  return {
    datasets:all<DatasetRow>("SELECT id,version,digest,manifest,created,reviewer FROM reviewed_eval_datasets WHERE project_id=? ORDER BY created DESC LIMIT 20",project)
      .map(row=>({id:row.id,version:row.version,digest:row.digest,created:row.created,cases:JSON.parse(row.manifest) as Scenario[]})),
    comparisons:all<ComparisonRow>(`SELECT c.id,c.dataset_id,c.baseline,c.candidate,c.judge,c.evidence,c.created,c.reviewer
      FROM reviewed_eval_comparisons c JOIN reviewed_eval_datasets d ON d.id=c.dataset_id
      WHERE d.project_id=? ORDER BY c.created DESC LIMIT 20`,project)
      .map(row=>({id:row.id,datasetId:row.dataset_id,baseline:row.baseline,candidate:row.candidate,judge:row.judge,
        created:row.created,evidence:JSON.parse(row.evidence) as ReturnType<typeof evaluateReviewed>})),
  };
}
