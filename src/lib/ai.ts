import { providerFailure, AIProviderError } from "./ai-provider-error";
import { GoogleGenAI, ThinkingLevel, type GenerateContentConfig } from "@google/genai";
import { AIProvider } from "@/types/qa";
import { providers } from "./settings";

export function serverConfig() {
  return {
    gemini: { key: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || "gemini-3.5-flash" },
    openai: { key: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL || "gpt-4.1-mini", url: "https://api.openai.com/v1" },
    openrouter: { key: process.env.OPENROUTER_API_KEY, model: process.env.OPENROUTER_MODEL || "openai/gpt-4.1-mini", url: "https://openrouter.ai/api/v1" },
    custom: { key: process.env.AI_API_KEY, model: process.env.AI_MODEL || "", url: process.env.AI_BASE_URL?.trim() },
  };
}

export function resolveAIConfig(headers: Headers) {
  const provider = (headers.get("x-ai-provider") || "gemini") as AIProvider;
  if (!Object.hasOwn(providers, provider)) throw new Error("Unsupported AI provider.");
  const config = serverConfig()[provider];
  const legacyKey = provider === "gemini" ? headers.get("x-gemini-api-key") : null;
  const legacyModel = provider === "gemini" ? headers.get("x-gemini-model") : null;
  const apiKey = headers.get("x-ai-api-key")?.trim() || legacyKey?.trim() || config.key?.trim();
  const model = headers.get("x-ai-model")?.trim() || legacyModel?.trim() || config.model.trim();
  if (apiKey && !model) throw new Error("Enter a model in AI settings.");
  return { provider, apiKey, model };
}

export type AIUsage={inputTokens:number|null;outputTokens:number|null;totalTokens:number|null};
const tokenCount=(value:unknown)=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=0?value:null;
export function parseUsage(raw:unknown,provider:AIProvider):AIUsage{
  const data=raw&&typeof raw==="object"?raw as Record<string,unknown>:{};
  return provider==="gemini"?{inputTokens:tokenCount(data.promptTokenCount),outputTokens:tokenCount(data.candidatesTokenCount),totalTokens:tokenCount(data.totalTokenCount)}:
    {inputTokens:tokenCount(data.prompt_tokens),outputTokens:tokenCount(data.completion_tokens),totalTokens:tokenCount(data.total_tokens)};
}
export interface AIRequest {
  provider: AIProvider;
  model: string;
  apiKey: string;
  systemInstruction: string;
  prompt: string;
  onUsage?: (usage:AIUsage)=>void;
  interactiveDraft?: boolean;
}

export const DRAFT_TIMEOUT_MS=75_000;
export function draftGenerationConfig(model:string,sourceCharacters=Infinity):GenerateContentConfig {
  return {httpOptions:{timeout:DRAFT_TIMEOUT_MS,retryOptions:{attempts:1}},abortSignal:AbortSignal.timeout(DRAFT_TIMEOUT_MS),
    ...(/^gemini-3(?:[.-]|$).*flash/i.test(model)?{thinkingConfig:{thinkingLevel:/^gemini-3\.5-flash(?:-|$)/i.test(model)&&sourceCharacters<=6000?ThinkingLevel.MINIMAL:ThinkingLevel.LOW}}:{})};
}

export async function callAIText(params: AIRequest, json = false): Promise<string> {
  const { provider, model, apiKey, systemInstruction, prompt } = params;
  let text: string | undefined;
  if (provider === "gemini") {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: json ? "application/json" : "text/plain",
        ...(params.interactiveDraft ? draftGenerationConfig(model,prompt.length) : {temperature:json ? 0.25 : 0.2}),
      },
    });
    params.onUsage?.(parseUsage(response.usageMetadata,provider));
    text = response.text;
  } else {
    const base = serverConfig()[provider].url;
    if (!base) throw new Error("Configure AI_BASE_URL in .env.local.");
    const response = await fetch(base.replace(/\/+$/, "") + "/chat/completions", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(params.interactiveDraft ? DRAFT_TIMEOUT_MS : 120000),
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemInstruction },
          { role: "user", content: prompt },
        ],
        ...(json && provider === "openai" ? { response_format: { type: "json_object" } } : {}),
      }),
    });
    if (!response.ok) {
      // Only use a known error code. Provider messages may echo submitted data or credentials.
      const failure=await response.json().catch(()=>null);
      throw providerFailure(response.status,failure?.error?.code);
    }
    const data = await response.json();
    params.onUsage?.(parseUsage(data.usage,provider));
    text = data.choices?.[0]?.message?.content;
  }
  if (!text?.trim()) throw new Error("The AI provider returned an empty response.");
  return text.trim();
}

export async function callAIJSON<T>(params: AIRequest): Promise<T> {
  let rawText:string;
  try { rawText=await callAIText(params,true); }
  catch(error){
    if(params.interactiveDraft){
      const item=error as {name?:string;status?:number;message?:string};
      if(item.name==='TimeoutError'||item.name==='AbortError'||/timeout|timed out|aborted|deadline/i.test(item.message||''))
        throw new AIProviderError(504,'timeout','The AI provider did not finish within 75 seconds. No draft was saved. You can retry when ready; QA.AI will not automatically send another paid request.');
    }
    const status=(error as {status?:number}).status;
    if(params.provider==='gemini'&&typeof status==='number'&&status>=400&&status<=599)throw providerFailure(status,undefined);
    throw error;
  }
  // Strip accidental markdown code fences if present
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as T;
    }
    throw new Error("Failed to parse structured JSON response from the AI provider.");
  }
}
