import { NextResponse } from "next/server";
import { serverConfig } from "@/lib/ai";

export async function GET() {
  const config = serverConfig();
  const providers = Object.fromEntries(
    Object.entries(config).map(([id, entry]) => [id, {
      configured: Boolean(entry.key?.trim()),
      model: entry.model,
      available: id !== "custom" || Boolean(config.custom.url),
    }])
  );
  return NextResponse.json({
    providers,
    serverKeyConfigured: providers.gemini.configured,
    defaultModel: providers.gemini.model,
  });
}
