import { NextResponse } from "next/server";
import { actorFor, sessionToken } from "./auth";

export function internalToolsAllowed(request: Request) {
  if (sessionToken(request)) {
    try { return actorFor(request).role === "admin"; } catch { /* expired session */ }
  }
  return process.env.QA_COMMERCIAL_ONLY !== "1";
}

export function internalToolGuard(request: Request) {
  return internalToolsAllowed(request) ? null : NextResponse.json({error:"Administrator access is required."},{status:403});
}
