import { NextResponse } from "next/server";

export async function GET() {
  const serverKeyConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const defaultModel = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash";

  return NextResponse.json({
    serverKeyConfigured,
    defaultModel,
  });
}
