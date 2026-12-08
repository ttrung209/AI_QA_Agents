import { GoogleGenAI } from "@google/genai";
import { GeminiModel } from "@/types/qa";

const ALLOWED_MODELS: GeminiModel[] = [
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.1-pro-preview",
];

export function resolveGeminiConfig(headers: Headers): {
  apiKey: string | null;
  model: GeminiModel;
} {
  const headerKey = headers.get("x-gemini-api-key")?.trim();
  const envKey = process.env.GEMINI_API_KEY?.trim();
  const apiKey = headerKey || envKey || null;

  const requestedModel = (
    headers.get("x-gemini-model")?.trim() ||
    process.env.GEMINI_MODEL?.trim() ||
    "gemini-3.5-flash"
  ) as GeminiModel;

  const model = ALLOWED_MODELS.includes(requestedModel)
    ? requestedModel
    : "gemini-3.5-flash";

  return { apiKey, model };
}

export async function callGeminiJSON<T>(params: {
  apiKey: string;
  model: GeminiModel;
  systemInstruction: string;
  prompt: string;
}): Promise<T> {
  const ai = new GoogleGenAI({ apiKey: params.apiKey });

  const response = await ai.models.generateContent({
    model: params.model,
    contents: params.prompt,
    config: {
      systemInstruction: params.systemInstruction,
      responseMimeType: "application/json",
      temperature: 0.25,
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error("Gemini returned an empty response.");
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
    throw new Error("Failed to parse structured JSON response from Gemini.");
  }
}

export async function callGeminiText(params: {
  apiKey: string;
  model: GeminiModel;
  systemInstruction: string;
  prompt: string;
}): Promise<string> {
  const ai = new GoogleGenAI({ apiKey: params.apiKey });

  const response = await ai.models.generateContent({
    model: params.model,
    contents: params.prompt,
    config: {
      systemInstruction: params.systemInstruction,
      temperature: 0.2,
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error("Gemini returned an empty response.");
  }
  return rawText;
}
