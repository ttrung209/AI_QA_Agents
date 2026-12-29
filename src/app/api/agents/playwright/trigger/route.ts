import { internalToolGuard } from "@/lib/commercial/legacy";
import { NextResponse } from "next/server";

/** Retired with /assistant. Never return synthetic results as real execution evidence. */
export async function POST(request: Request) {
  const denied=internalToolGuard(request);
  if (denied) return denied;
  return NextResponse.json({error:"Legacy simulated runner retired. Execute an approved suite through the QA Workspace."},{status:410});
}
