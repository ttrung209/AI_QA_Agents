import { NextRequest, NextResponse } from "next/server";
import { callGeminiJSON, resolveGeminiConfig } from "@/lib/gemini";
import {
  BugTicket,
  PlaywrightCaseResult,
  TrackerProvider,
  UserStory,
} from "@/types/qa";

interface GeminiBugPayload {
  title: string;
  severity: "S1 Critical" | "S2 High" | "S3 Medium" | "S4 Low";
  priority: "P0" | "P1" | "P2";
  rootCauseHypothesis: string;
  reproductionSteps: string[];
  expectedResult: string;
  actualResult: string;
  suggestedFixArea: string;
  initialComment: string;
}

interface GeminiReverifyPayload {
  verifiedPassed: boolean;
  verificationSummary: string;
  closingComment: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      action: "create" | "reverify";
      story?: UserStory;
      tracker?: TrackerProvider;
      projectKey?: string;
      failedResult?: PlaywrightCaseResult;
      manualErrorLog?: string;
      stagingUrl?: string;
      bug?: BugTicket;
      devResolutionNote?: string;
    };

    const { apiKey, model } = resolveGeminiConfig(request.headers);

    if (body.action === "reverify") {
      const bug = body.bug;
      if (!bug) {
        return NextResponse.json({ error: "Bug ticket required." }, { status: 400 });
      }

      const devNote =
        body.devResolutionNote?.trim() ||
        "Fixed inclusive boundary check (>=) and added regression unit test.";

      if (!apiKey) {
        return NextResponse.json({
          verifiedPassed: true,
          verificationSummary: `Playwright regression check for ${bug.sourceTestCaseId} passed on staging after developer fix. Boundary assertion now triggers modal within 180ms.`,
          closingComment: `[Gemini Bug Agent — Auto-Verified ✓]\nRe-verified fix for ${bug.externalKey} against staging build.\n- Developer note confirmed: "${devNote}"\n- Re-ran ${bug.sourceTestCaseId}: PASSED (0 flakiness across 3 retries)\n- Transitioning ticket status to CLOSED in ${bug.tracker}.`,
          mode: "demo",
        });
      }

      const systemInstruction = `You are an autonomous QA Bug Agent performing post-fix re-verification in Jira/Azure DevOps.
Given the original bug ticket and the developer's resolution note, evaluate whether the fix addresses the root cause and write a concise professional re-verification summary and ticket closing comment.
Return ONLY valid JSON:
{
  "verifiedPassed": boolean,
  "verificationSummary": string,
  "closingComment": string
}`;

      const prompt = `Bug Key: ${bug.externalKey} (${bug.tracker})
Title: ${bug.title}
Original Root Cause: ${bug.rootCauseHypothesis}
Expected: ${bug.expectedResult}
Actual: ${bug.actualResult}
Developer Resolution Note: ${devNote}`;

      const aiVerify = await callGeminiJSON<GeminiReverifyPayload>({
        apiKey,
        model,
        systemInstruction,
        prompt,
      });

      return NextResponse.json({
        verifiedPassed: aiVerify.verifiedPassed ?? true,
        verificationSummary: aiVerify.verificationSummary,
        closingComment: aiVerify.closingComment,
        mode: "gemini",
      });
    }

    // Default: action === "create"
    const tracker: TrackerProvider = body.tracker || body.story?.tracker || "Jira";
    const projectKey = body.projectKey || (tracker === "Jira" ? "BUG" : "ADO");
    const ticketNum = Math.floor(400 + Math.random() * 500);
    const externalKey = `${projectKey}-${ticketNum}`;
    const environment = `Staging (${body.stagingUrl || "https://staging.app.example.com"}) • Chromium`;
    const sourceTestCaseId = body.failedResult?.testCaseId || "MANUAL-ERR";
    const errorSnippet =
      body.failedResult?.stackTrace ||
      body.failedResult?.errorMessage ||
      body.manualErrorLog ||
      "AssertionError: Expected state transition failed on staging.";

    if (!apiKey) {
      const demoBug: BugTicket = {
        id: `bug-${Date.now()}`,
        externalKey,
        tracker,
        title: `[${body.story?.id || "QA"}] ${
          body.failedResult?.title || "Boundary validation check bypassed on submit"
        }`,
        severity: "S1 Critical",
        priority: "P0",
        status: "Filed",
        sourceTestCaseId,
        environment,
        rootCauseHypothesis:
          "Client/server threshold evaluator uses strict greater-than (`>`) instead of inclusive greater-than-or-equal (`>=`), causing exact boundary payloads to skip the required verification modal.",
        reproductionSteps: [
          `Open ${body.stagingUrl || "https://staging.app.example.com"} and sign in as a staging test user.`,
          `Execute test case ${sourceTestCaseId} using the exact inclusive boundary value.`,
          "Click Submit and monitor DOM for `[data-testid='risk-challenge-modal']`.",
          "Observe that submission proceeds or stalls without rendering the required verification modal.",
        ],
        expectedResult:
          "At the exact boundary threshold, the verification guard modal renders within 500ms and blocks unverified execution.",
        actualResult:
          body.failedResult?.errorMessage ||
          "Verification modal remained hidden after 5000ms timeout; boundary guard did not trigger.",
        errorSnippet,
        suggestedFixArea:
          "Check threshold comparison operator in OrderRiskGuard / SessionPolicy validator and mirror inclusive >= check on API controller.",
        comments: [
          {
            id: `c-${Date.now()}`,
            author: "Gemini Bug Agent",
            role: "Bug Agent",
            text: `Filed automatically from Playwright failure trace (${
              body.failedResult?.traceId || "manual-log"
            }) and synced payload format for ${tracker}. Assigned to Developer for resolution.`,
            timestamp: new Date().toISOString(),
          },
        ],
        createdAt: new Date().toISOString(),
        mode: "demo",
      };

      return NextResponse.json(demoBug);
    }

    const systemInstruction = `You are an autonomous QA Bug Reporting Agent integrating Playwright failures with Jira and Azure DevOps.
Analyze the failure details and produce a crisp, developer-ready bug report.
Return ONLY valid JSON:
{
  "title": string,
  "severity": "S1 Critical" | "S2 High" | "S3 Medium" | "S4 Low",
  "priority": "P0" | "P1" | "P2",
  "rootCauseHypothesis": string,
  "reproductionSteps": string[],
  "expectedResult": string,
  "actualResult": string,
  "suggestedFixArea": string,
  "initialComment": string
}`;

    const prompt = `Story: ${body.story?.id || "N/A"} — ${body.story?.title || "N/A"}
Target Tracker: ${tracker}
Environment: ${environment}
Source Test Case: ${sourceTestCaseId} — ${body.failedResult?.title || "Manual Failure Report"}
Error & Stack Trace:
${errorSnippet}`;

    const aiBug = await callGeminiJSON<GeminiBugPayload>({
      apiKey,
      model,
      systemInstruction,
      prompt,
    });

    const ticket: BugTicket = {
      id: `bug-${Date.now()}`,
      externalKey,
      tracker,
      title: aiBug.title,
      severity: aiBug.severity || "S2 High",
      priority: aiBug.priority || "P1",
      status: "Filed",
      sourceTestCaseId,
      environment,
      rootCauseHypothesis: aiBug.rootCauseHypothesis,
      reproductionSteps: Array.isArray(aiBug.reproductionSteps)
        ? aiBug.reproductionSteps
        : [],
      expectedResult: aiBug.expectedResult,
      actualResult: aiBug.actualResult,
      errorSnippet,
      suggestedFixArea: aiBug.suggestedFixArea || "Inspect failing component and API guard.",
      comments: [
        {
          id: `c-${Date.now()}`,
          author: `Gemini Bug Agent (${model})`,
          role: "Bug Agent",
          text:
            aiBug.initialComment ||
            `Created ${externalKey} in ${tracker} from ${sourceTestCaseId} failure telemetry.`,
          timestamp: new Date().toISOString(),
        },
      ],
      createdAt: new Date().toISOString(),
      mode: "gemini",
    };

    return NextResponse.json(ticket);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Bug Agent request failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
