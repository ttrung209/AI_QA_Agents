import { internalToolGuard } from "@/lib/commercial/legacy";
import { NextRequest, NextResponse } from "next/server";
import {
  PlaywrightCaseResult,
  PlaywrightRunResult,
  TestCase,
  UserStory,
} from "@/types/qa";

export async function POST(request: NextRequest) {
  const denied=internalToolGuard(request);
  if (denied) return denied;
  try {
    const body = (await request.json()) as {
      story?: UserStory;
      cases?: TestCase[];
      specFilename?: string;
      stagingUrl?: string;
      browser?: "chromium" | "firefox" | "webkit";
      mode?: "simulation" | "webhook";
      webhookUrl?: string;
      injectRealisticFailure?: boolean;
    };

    const cases = body.cases || [];
    const story = body.story;
    const stagingUrl = body.stagingUrl || "https://staging.app.example.com";
    const browser = body.browser || "chromium";
    const mode = body.mode || "simulation";
    const webhookUrl =
      (process.env.VERCEL ? "" : body.webhookUrl?.trim()) ||
      process.env.PLAYWRIGHT_RUNNER_WEBHOOK_URL?.trim() ||
      "";
    const injectRealisticFailure = body.injectRealisticFailure ?? true;

    if (cases.length === 0) {
      return NextResponse.json(
        { error: "No approved test cases provided to trigger." },
        { status: 400 }
      );
    }

    const runId = `PW-${Date.now().toString().slice(-6)}`;
    let webhookNotice: string | undefined;

    // Phase 2 Extensible Hook: If user configures a live Playwright Runner Webhook, dispatch it
    if (mode === "webhook" && webhookUrl) {
      try {
        const res = await fetch(webhookUrl, {
          method: "POST",
          redirect: "error",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            runId,
            storyId: story?.id,
            specFilename: body.specFilename,
            stagingUrl,
            browser,
            testCaseIds: cases.map((c) => c.id),
          }),
          signal: AbortSignal.timeout(6000),
        });
        webhookNotice = res.ok
          ? `Dispatched live trigger to webhook (${res.status} OK). Results below are simulated.`
          : `Webhook responded with HTTP ${res.status}. Fell back to staging dry-run telemetry.`;
      } catch {
        webhookNotice =
          "Configured webhook unreachable from local runtime. Executed staging dry-run preview instead.";
      }
    } else if (mode === "webhook") {
      webhookNotice =
        "No runner configured on the server. Showing a simulated run.";
    }

    // Pick at most 1 edge/negative case to simulate a realistic staging failure so Stage 4 Bug Agent can be exercised immediately
    const failureIndex = injectRealisticFailure
      ? Math.max(
          0,
          cases.findIndex(
            (c) => c.category === "Edge" || c.category === "Negative"
          )
        )
      : -1;

    const caseResults: PlaywrightCaseResult[] = cases.map((tc, index) => {
      const durationMs = 740 + ((index * 317) % 1450);
      const traceId = `trace-${runId.toLowerCase()}-${tc.id.toLowerCase()}`;
      const shouldFail = injectRealisticFailure && index === failureIndex;

      if (shouldFail) {
        return {
          testCaseId: tc.id,
          title: tc.title,
          category: tc.category,
          status: "failed",
          durationMs: durationMs + 1850,
          traceId,
          screenshotLabel: `${tc.id.toLowerCase()}-failure-viewport.png`,
          errorMessage: `AssertionError: Timed out 5000ms waiting for expect(locator('[data-testid="risk-challenge-modal"]')).toBeVisible() — received hidden at exact boundary condition.`,
          stackTrace: `Error: expect(locator).toBeVisible() failed
  Locator: getByTestId('risk-challenge-modal')
  Expected: visible
  Received: hidden
  Call log:
    - waiting for locator('[data-testid="risk-challenge-modal"]') with timeout 5000ms
    - evaluated staging URL: ${stagingUrl}
    at ${body.specFilename || "suite.spec.ts"}:48:34`,
        };
      }

      return {
        testCaseId: tc.id,
        title: tc.title,
        category: tc.category,
        status: "passed",
        durationMs,
        traceId,
      };
    });

    const passed = caseResults.filter((r) => r.status === "passed").length;
    const failed = caseResults.filter((r) => r.status === "failed").length;
    const totalDuration = caseResults.reduce((acc, r) => acc + r.durationMs, 0);

    const logs: string[] = [
      `[${new Date().toISOString()}] Triggered Playwright Agent Run ${runId}`,
      `[config] browser=${browser} | target=${stagingUrl} | spec=${body.specFilename || "generated.spec.ts"} | workers=4`,
      `[mode] ${
        mode === "webhook"
          ? "Simulation with webhook requested"
          : "Simulation"
      }`,
      ...caseResults.map((r) =>
        r.status === "passed"
          ? `  ✓ PASS  ${r.testCaseId} (${r.durationMs}ms) — ${r.title}`
          : `  ✕ FAIL  ${r.testCaseId} (${r.durationMs}ms) — ${r.errorMessage}`
      ),
      `[summary] ${passed} passed, ${failed} failed, 0 skipped in ${(
        totalDuration / 1000
      ).toFixed(2)}s`,
      failed > 0
        ? `[handoff] ${failed} simulated failure(s) available for bug drafting.`
        : `[handoff] All simulated checks passed.`,
    ];

    const result: PlaywrightRunResult = {
      runId,
      triggeredAt: new Date().toISOString(),
      stagingUrl,
      browser,
      mode,
      status: failed > 0 ? "Failed" : "Passed",
      durationMs: totalDuration,
      total: caseResults.length,
      passed,
      failed,
      skipped: 0,
      logs,
      caseResults,
      webhookNotice,
    };

    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Playwright trigger failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
