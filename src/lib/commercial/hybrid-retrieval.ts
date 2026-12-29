import { createHash } from "node:crypto";
import type { SourceChunk, SourceFile } from "./knowledge";
import { z } from "zod";
const STOP = new Set(["the","and","for","how","does","what","with","from","where","test","is","of","to","in","a","an","or"]);
const CONCEPTS = [
  ["stock","inventory","quantity"],["login","signin","authentication"],["checkout","purchase","order"],
  ["payment","billing","charge"],["error","failure","exception"],["timeout","deadline"],
  ["permission","authorization","access"],["delete","remove"],["create","insert"],["update","modify"],
];
function words(text:string){
  return (text.replace(/([a-z0-9])([A-Z])/g,"$1 $2").normalize("NFKC").toLowerCase().match(/[a-z0-9]{2,}/g)??[])
    .filter(w=>!STOP.has(w)).map(w=>w.slice(0,80));
}
function counts(list:string[]){const m=new Map<string,number>();for(const t of list)m.set(t,(m.get(t)??0)+1);return m;}
function features(tokens:string[]){
  const result=new Map<string,number>();
  for(const word of new Set(tokens)){
    result.set("w:"+word,1);
    if(word.length>=5)for(let i=0;i<=word.length-3;i++)result.set("g:"+word.slice(i,i+3),0.12);
  }
  return result;
}
function cosine(a:Map<string,number>,b:Map<string,number>){
  let sum=0,an=0,bn=0;
  for(const [key,value] of a){sum+=value*(b.get(key)??0);an+=value*value;}
  for(const value of b.values())bn+=value*value;
  return an&&bn?sum/Math.sqrt(an*bn):0;
}
type Candidate={chunk:SourceChunk;freq:Map<string,number>;pathTerms:Set<string>;length:number;vector:Map<string,number>};
function chunks(files:SourceFile[]){
  const output:Candidate[]=[];
  for(const file of files){
    const lines=file.source.split(/\r?\n/);
    const pathTerms=new Set(words(file.path));
    for(let offset=0;offset<lines.length;offset+=24){
      const text=lines.slice(offset,offset+32).join("\n");
      if(!text.trim()||text.length>5000)continue;
      const terms=words(text);
      const freq=counts([...terms,...pathTerms]);
      const startLine=offset+1,endLine=Math.min(offset+32,lines.length);
      const ref=createHash("sha256").update(JSON.stringify([file.path,startLine,endLine,text])).digest("hex").slice(0,16);
      output.push({chunk:{ref,path:file.path,startLine,endLine,text},freq,length:Math.max(1,terms.length+pathTerms.size),pathTerms,vector:features([...freq.keys()])});
    }
  }
  return output;
}
const tie=(a:Candidate,b:Candidate)=>a.chunk.path.localeCompare(b.chunk.path)||a.chunk.startLine-b.chunk.startLine;
export const retrievalVersion="local-hybrid-v1";
export function hybridRankChunks(files:SourceFile[],query:string,limit=6){
  const terms=[...new Set(words(query))].slice(0,40);
  if(!terms.length)return [];
  const pool=chunks(files);
  if(!pool.length)return [];
  const expanded=new Set(terms);
  for(const group of CONCEPTS)if(group.some(term=>terms.includes(term)))for(const term of group)expanded.add(term);
  const queryVector=features([...expanded]);
  const avg=pool.reduce((s,c)=>s+c.length,0)/pool.length;
  const df=new Map(terms.map(term=>[term,pool.filter(c=>c.freq.has(term)).length]));
  const scores=pool.map(c=>{
    const bm25=terms.reduce((sum,t)=>{
      const tf=c.freq.get(t)??0;
      if(!tf)return sum;
      const n=df.get(t)??0;
      return sum+Math.log(1+(pool.length-n+.5)/(n+.5))*(tf*2.2)/(tf+1.2*(.25+.75*c.length/avg))+
        (c.pathTerms.has(t)?0.3:0);
    },0);
    // A local term/character feature vector, not a neural embedding. Require an explicit
    // original/curated concept match or strong identifier similarity before retrieval.
    const similarity=cosine(queryVector,c.vector);
    const concept=[...expanded].some(t=>c.freq.has(t));
    return {c,bm25,similarity,eligible:concept||similarity>=.26};
  });
  const lexical=scores.filter(s=>s.bm25>0).sort((a,b)=>b.bm25-a.bm25||tie(a.c,b.c)).slice(0,60);
  const vector=scores.filter(s=>s.eligible&&s.similarity>0).sort((a,b)=>b.similarity-a.similarity||tie(a.c,b.c)).slice(0,60);
  const fusion=new Map<string,{c:Candidate;score:number}>();
  for(const [ranked,weight] of [[lexical,1],[vector,.8]] as const){
    ranked.forEach((s,i)=>{
      const result=fusion.get(s.c.chunk.ref)??{c:s.c,score:0};
      result.score+=weight/(60+i+1);fusion.set(s.c.chunk.ref,result);
    });
  }
  // Deduplicate exact refs (overlapping windows keep their precise line evidence).
  return [...fusion.values()].sort((a,b)=>b.score-a.score||tie(a.c,b.c)).slice(0,Math.max(1,Math.min(20,limit))).map(r=>r.c.chunk);
}
export const retrievalEvalSchema=z.object({cases:z.array(z.object({
  query:z.string().trim().min(2).max(400),expectedPaths:z.array(z.string().min(1).max(240)).min(1).max(20),
}).strict()).min(1).max(25),k:z.number().int().min(1).max(10).default(6)}).strict();
export function evaluateRetrieval(files:SourceFile[],input:unknown,baseline:(files:SourceFile[],query:string,k:number)=>SourceChunk[]){
  const {cases,k}=retrievalEvalSchema.parse(input);
  const known=new Set(files.map(f=>f.path));
  const rows=cases.map(c=>{
    const expected=new Set(c.expectedPaths);
    if(expected.size!==c.expectedPaths.length||[...expected].some(p=>!known.has(p)))throw Error("Expected paths must uniquely identify files in the exact snapshot.");
    function measure(fn:typeof baseline){
      const paths=[...new Set(fn(files,c.query,k).map(r=>r.path))];
      const rank=paths.findIndex(p=>expected.has(p))+1;
      const hits=paths.filter(p=>expected.has(p)).length;
      return {recall:hits/expected.size,reciprocalRank:rank?1/rank:0,paths};
    }
    return {baseline:measure(baseline),hybrid:measure(hybridRankChunks)};
  });
  const mean=(key:"baseline"|"hybrid",metric:"recall"|"reciprocalRank")=>rows.reduce((s,r)=>s+r[key][metric],0)/rows.length;
  return {version:retrievalVersion,k,count:rows.length,baseline:{recall:mean("baseline","recall"),mrr:mean("baseline","reciprocalRank")},
    hybrid:{recall:mean("hybrid","recall"),mrr:mean("hybrid","reciprocalRank")},rows};
}
