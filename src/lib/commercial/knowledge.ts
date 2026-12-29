import { createHash } from "node:crypto";
import { posix } from "node:path";
import { z } from "zod";
import { all, CommercialError, get, now, transaction, write } from "./db";
import { evaluateRetrieval, hybridRankChunks, retrievalVersion } from "./hybrid-retrieval";
import { selectByImpact } from "./selection";
import type { TestDefinition } from "./definitions";

const pathPattern=/^(?:[\w.@+-]+\/)*[\w.@+-]+$/;
const allowed=/\.(?:ts|tsx|js|jsx|mjs|cjs|py|md|txt|json|yaml|yml)$/i;
const sensitive=/(?:^|\/)(?:\.env(?:\.|$)|\.git(?:\/|$)|node_modules(?:\/|$)|(?:secrets?|credentials?|private[_-]?keys?)(?:[./_-]|$)|(?:package-lock|pnpm-lock|yarn\.lock))/i;
const secretContent=/-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|\b(?:gh[pousr]_[A-Za-z0-9]{24,}|github_pat_[A-Za-z0-9_]{25,}|sk-[A-Za-z0-9_-]{24,})\b|\b(?:api[_-]?key|password|client[_-]?secret|access[_-]?token)\s*[:=]\s*["'][^"'\n]{12,}["']/i;
const validPath=(path:string)=>pathPattern.test(path)&&path.split("/").every(part=>part!=="."&&part!=="..")&&allowed.test(path)&&!sensitive.test(path);
const fileSchema=z.object({path:z.string().max(240).refine(validPath,"Use relative, supported non-secret source paths."),
  source:z.string().min(1).max(40_000).refine(source=>!source.includes("\0")&&!secretContent.test(source),"Source may contain a credential or binary data.")}).strict();
export const snapshotSchema=z.object({revision:z.string().regex(/^[a-f0-9]{40}([a-f0-9]{24})?$/i,"Use a full Git commit hash."),
  files:z.array(fileSchema).min(1).max(100)}).strict().superRefine(({files},ctx)=>{
  if(new Set(files.map(f=>f.path)).size!==files.length)ctx.addIssue({code:"custom",message:"Duplicate source paths."});
  if(files.reduce((sum,f)=>sum+Buffer.byteLength(f.source),0)>240_000)ctx.addIssue({code:"custom",message:"Snapshot exceeds 240 KB of source."});
});
export type SourceFile=z.infer<typeof fileSchema>;
type Snapshot={revision:string;created:number};
export type SourceChunk={ref:string;path:string;startLine:number;endLine:number;text:string};
export function snapshotInfo(project:string){
  const snapshot=get<Snapshot>("SELECT revision,created FROM repository_snapshots WHERE project_id=?",project);
  return snapshot?{...snapshot,paths:all<{path:string}>("SELECT path FROM repository_files WHERE project_id=? ORDER BY path",project).map(f=>f.path)}:null;
}
export function replaceSnapshot(project:string,input:unknown){
  const snapshot=snapshotSchema.parse(input);
  transaction(()=>{
    write("DELETE FROM repository_snapshots WHERE project_id=?",project);
    write("INSERT INTO repository_snapshots VALUES (?,?,?)",project,snapshot.revision.toLowerCase(),now());
    for(const file of snapshot.files)write("INSERT INTO repository_files VALUES (?,?,?)",project,file.path,file.source);
  });
  return snapshotInfo(project);
}
export function removeSnapshot(project:string){write("DELETE FROM repository_snapshots WHERE project_id=?",project);}
const tokens=(text:string)=>[...new Set(text.replace(/([a-z0-9])([A-Z])/g,"$1 $2").toLowerCase().match(/[a-z0-9_]{2,}/g)??[])];
export function rankChunks(files:SourceFile[],query:string,limit=6):SourceChunk[]{
  const terms=tokens(query).filter(t=>!["the","and","for","how","does","what","with","from","where","test"].includes(t)).slice(0,40);
  if(!terms.length)return [];
  const candidates:({score:number}&SourceChunk)[]=[];
  for(const file of files){
    const lines=file.source.split(/\r?\n/);
    for(let offset=0;offset<lines.length;offset+=24){
      const text=lines.slice(offset,offset+32).join("\n");
      // Avoid truncating a cited line: omit unusually long chunks rather than invent line boundaries.
      if(text.length>5000)continue;
      const body=new Set(tokens(text)),path=new Set(tokens(file.path.replace(/[/.-]/g," ")));
      const score=terms.reduce((sum,term)=>sum+(body.has(term)?1:0)+(path.has(term)?2:0),0);
      if(!score)continue;
      const startLine=offset+1,endLine=Math.min(offset+32,lines.length);
      const ref=createHash("sha256").update(JSON.stringify([file.path,startLine,endLine,text])).digest("hex").slice(0,16);
      candidates.push({score,ref,path:file.path,startLine,endLine,text});
    }
  }
  return candidates.sort((a,b)=>b.score-a.score||a.path.localeCompare(b.path)||a.startLine-b.startLine)
    .slice(0,limit).map(({score:_,...chunk})=>chunk);
}
function filesFor(project:string){return all<SourceFile>("SELECT path,source FROM repository_files WHERE project_id=? ORDER BY path",project);}
export function retrieve(project:string,query:string){
  const snapshot=get<Snapshot>("SELECT revision,created FROM repository_snapshots WHERE project_id=?",project);
  if(!snapshot)throw new CommercialError(404,"Upload a curated repository snapshot first.");
  return {revision:snapshot.revision,chunks:hybridRankChunks(filesFor(project),query),retrievalVersion};
}
export function evaluateRepository(project:string,revision:string,input:unknown){
  const snapshot=get<Snapshot>("SELECT revision,created FROM repository_snapshots WHERE project_id=?",project);
  if(!snapshot||snapshot.revision!==revision.toLowerCase())throw new CommercialError(409,"Snapshot changed. Review expected paths for the current revision.");
  try{return {revision:snapshot.revision,...evaluateRetrieval(filesFor(project),input,rankChunks)};}
  catch{throw new CommercialError(422,"Invalid retrieval evaluation or expected path absent from this revision.");}
}
export const answerSchema=(chunks:SourceChunk[])=>z.object({
  findings:z.array(z.object({statement:z.string().min(1).max(600),refs:z.array(z.string().refine(ref=>chunks.some(c=>c.ref===ref),"Unknown source reference.")).min(1).max(6)})).max(6),
  gaps:z.array(z.string().min(1).max(300)).max(6),
}).strict().refine(answer=>answer.findings.length+answer.gaps.length>0,"No findings or gaps.");

/** Static relative-import impact is an additive signal, not proof of absence of dependencies. */
export function importImpact(files:SourceFile[],paths:string[]){
  const known=new Set(files.map(file=>file.path)), reverse=new Map<string,Set<string>>(), unresolved=new Set<string>();
  const candidates=(base:string)=>[base,...["ts","tsx","js","jsx","mjs","cjs"].flatMap(ext=>[base+"."+ext,base+"/index."+ext])];
  for(const file of files){
    if(!/\.(?:ts|tsx|js|jsx|mjs|cjs)$/i.test(file.path))continue;
    const pattern=/(?:\b(?:import|export)\s+(?:[^;\n]*?\s+from\s*)?|\b(?:import|require)\s*\(\s*)["'](\.[^"'\n]+)["']/g;
    for(const match of file.source.matchAll(pattern)){
      const base=posix.normalize(posix.join(posix.dirname(file.path),match[1]));
      const found=candidates(base).filter(candidate=>known.has(candidate));
      if(found.length!==1){unresolved.add(file.path);continue;}
      if(!reverse.has(found[0]))reverse.set(found[0],new Set());
      reverse.get(found[0])!.add(file.path);
    }
    if(/\b(?:import|require)\s*\(\s*[^"']/.test(file.source))unresolved.add(file.path);
  }
  const affected=new Set(paths);
  for(const path of affected)for(const dependent of reverse.get(path)??[])affected.add(dependent);
  return {affected:[...affected].sort(),unresolved:[...unresolved].sort(),unknown:paths.filter(path=>!known.has(path))};
}
export function recommendWithSnapshot(project:string,cases:TestDefinition[],paths:string[],revision:string){
  const snapshot=get<Snapshot>("SELECT revision,created FROM repository_snapshots WHERE project_id=?",project);
  const impact=importImpact(snapshot?filesFor(project):[],paths);
  const baseline=selectByImpact(cases,paths);
  if(!snapshot||revision.toLowerCase()!==snapshot.revision||impact.unknown.length||impact.unresolved.length)
    return {mode:"full" as const,caseIds:cases.filter(test=>test.approved).map(test=>test.id),
      reason:"Snapshot missing, stale, incomplete or unresolved imports. Full approved suite required.",impact};
  if(baseline.mode==="full")return {...baseline,impact};
  const recommendation=selectByImpact(cases,impact.affected);
  return {...recommendation,impact,reason:recommendation.reason+" Relative-import analysis is partial; verify aliases, runtime dependencies and release with the full suite."};
}
