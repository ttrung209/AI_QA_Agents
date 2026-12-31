export class AIProviderError extends Error {
  constructor(public readonly status:number, public readonly category:string, message:string) { super(message); this.name="AIProviderError"; }
}
export function providerFailure(status:number, code:unknown) {
  const quota=code==="insufficient_quota" || code==="billing_hard_limit_reached";
  const message=status===401 ? "AI authentication failed (HTTP 401). Replace the API key and check the selected provider." :
    status===403 ? "AI access denied (HTTP 403). Check the API project's permissions and model access." :
    status===429 && quota ? "AI API quota is unavailable (HTTP 429). Check API billing, credits and the project's spending limit. ChatGPT subscriptions do not include API credit." :
    status===429 ? "AI rate limit reached (HTTP 429). Wait briefly before retrying." :
    status===404 ? "AI model or endpoint unavailable (HTTP 404). Check model access and server configuration." :
    status>=500 ? "The AI provider is temporarily unavailable. Retry later." :
    "The AI provider rejected the request (HTTP "+status+"). Check the provider and model configuration.";
  return new AIProviderError(status,quota?"quota":"provider",message);
}
