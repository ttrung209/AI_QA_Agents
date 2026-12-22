import { NextResponse } from "next/server";
import { workerIsReady } from "@/lib/commercial/health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  let ready = false;
  try { ready = workerIsReady(); } catch { /* The database is not ready. */ }
  return NextResponse.json({ ready }, {
    status: ready ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
