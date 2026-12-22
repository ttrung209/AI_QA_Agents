import { internalToolGuard } from "@/lib/commercial/legacy";
import { NextRequest, NextResponse } from "next/server";
import { callAIJSON, resolveAIConfig } from "@/lib/ai";
import {
  BugTicket,
  PlaywrightCaseResult,
  UserStory,
} from "@/types/qa";

interface AIBugPayload {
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

export async function POST(request: NextRequest) {
  const denied=internalToolGuard(request);
  if (denied) return denied;
  try {
    const body = (await request.json()) as {
      action: "create" | "reverify";
      story?: UserStory;
      failedResult?: PlaywrightCaseResult;
      manualErrorLog?: string;
      stagingUrl?: string;
    };

    const { provider, apiKey, model } = resolveAIConfig(request.headers);

    if (body.action === "reverify") {
      return NextResponse.json(
        { error: "Record observed retest evidence in the bug report." },
        { status: 400 }
      );
    }

    // Default: action === "create"
    const titlePrefix = body.failedResult ? "[Simulation] " : "";
    const externalKey = `BUG-${crypto.randomUUID().slice(0, 8)}`;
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
        title: `${titlePrefix}[${body.story?.id || "QA"}] ${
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
            author: "AI Bug Agent",
            role: "Bug Agent",
            text: `Filed automatically from Playwright failure trace (${
              body.failedResult?.traceId || "manual-log"
            }).`,
            timestamp: new Date().toISOString(),
          },
        ],
        createdAt: new Date().toISOString(),
        mode: "demo",
      };

      return NextResponse.json(demoBug);
    }

    const systemInstruction = `You are an autonomous QA Bug Reporting Agent drafting local reports from Playwright failures.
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
Environment: ${environment}
Source Test Case: ${sourceTestCaseId} — ${body.failedResult?.title || "Manual Failure Report"}
Error & Stack Trace:
${errorSnippet}`;

    const aiBug = await callAIJSON<AIBugPayload>({
      provider,
      apiKey,
      model,
      systemInstruction,
      prompt,
    });

    const ticket: BugTicket = {
      id: `bug-${Date.now()}`,
      externalKey,
      title: titlePrefix + aiBug.title,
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
          author: `AI Bug Agent (${model})`,
          role: "Bug Agent",
          text:
            aiBug.initialComment ||
            `Created ${externalKey} from ${sourceTestCaseId} failure telemetry.`,
          timestamp: new Date().toISOString(),
        },
      ],
      createdAt: new Date().toISOString(),
      mode: provider,
    };

    return NextResponse.json(ticket);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Bug Agent request failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
