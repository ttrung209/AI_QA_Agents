import { callAIJSON,type AIRequest,type AIUsage } from "../ai";
import { id,now,write } from "./db";

type Operation="test-design"|"repository-answer"|"golden-eval"|"failure-rca"|"report-summary";
export function estimateCost(provider:string,model:string,usage:AIUsage,raw=process.env.QA_AI_TOKEN_PRICES):number|null{
  if(!raw||usage.inputTokens===null||usage.outputTokens===null||usage.totalTokens!==usage.inputTokens+usage.outputTokens)return null;
  try{
    const prices=JSON.parse(raw);
    const price=prices?.[provider+"/"+model];
    if(!price||![price.input,price.output].every(value=>typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=10000))return null;
    return (usage.inputTokens*price.input+usage.outputTokens*price.output)/1e6;
  }catch{return null;}
}
/** No prompt, source, credential or provider response is stored in usage telemetry. */
export async function measuredAIJSON<T>(project:string,operation:Operation,params:AIRequest):Promise<T>{
  const started=now();
  let usage:AIUsage={inputTokens:null,outputTokens:null,totalTokens:null},outcome="request-error";
  try{
    const result=await callAIJSON<T>({...params,interactiveDraft:operation==="test-design",onUsage:value=>{usage=value;}});
    outcome="json-returned"; // Structural/semantic validation is tracked independently.
    return result;
  }finally{
    try{
      write("INSERT INTO ai_request_usage VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",id(),project,started,operation,params.provider,params.model,outcome,now()-started,
        usage.inputTokens,usage.outputTokens,usage.totalTokens,estimateCost(params.provider,params.model,usage));
    }catch{console.error("QA AI usage telemetry could not be persisted.");}
  }
}
