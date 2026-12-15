import { PortalSettings, UserStory } from "@/types/qa";

export const DEFAULT_SETTINGS: PortalSettings = {
  provider: "gemini",
  apiKey: "",
  model: "",
  playwrightStagingUrl: "https://staging.app.example.com",
  playwrightWebhookUrl: "",
  playwrightMode: "simulation",
  playwrightBrowser: "chromium",
};

export const providers = {
  gemini: "Google Gemini",
  openai: "OpenAI",
  openrouter: "OpenRouter",
  custom: "OpenAI-compatible",
};

export function requirementText(description: string) {
  return { description, title: description.trim().split("\n")[0].slice(0, 120) };
}

export const emptyRequirement: UserStory = {
  id: "REQ-1",
  ...requirementText(""),
  acceptanceCriteria: [],
  technicalContext: "",
};
