"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Bug,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Info,
  Loader2,
  Play,
  Sparkles,
  Terminal,
  Webhook,
  XCircle,
} from "lucide-react";
import {
  PlaywrightCaseResult,
  PlaywrightRunResult,
  PlaywrightSpec,
  PortalSettings,
  TestCase,
  UserStory,
} from "@/types/qa";

interface Stage3PlaywrightProps {
  story: UserStory;
  settings: PortalSettings;
  approvedCases: TestCase[];
  spec: PlaywrightSpec | null;
  runResult: PlaywrightRunResult | null;
  isGeneratingSpec: boolean;
  isRunningTests: boolean;
  error: string | null;
  onGenerateSpec: (stagingUrl: string) => void;
  onTriggerRun: (options: {
    stagingUrl: string;
    browser: "chromium" | "firefox" | "webkit";
    mode: "simulation" | "webhook";
    injectRealisticFailure: boolean;
  }) => void;
  onSendFailureToBugAgent: (failedCase: PlaywrightCaseResult) => void;
  onOpenSettings: () => void;
}

export function Stage3Playwright({
  story,
  settings,
  approvedCases,
  spec,
  runResult,
  isGeneratingSpec,
  isRunningTests,
  error,
  onGenerateSpec,
  onTriggerRun,
  onSendFailureToBugAgent,
  onOpenSettings,
}: Stage3PlaywrightProps) {
  const [stagingUrl, setStagingUrl] = useState(settings.playwrightStagingUrl);
  const [browser, setBrowser] = useState<"chromium" | "firefox" | "webkit">(
    settings.playwrightBrowser
  );
  const [execMode, setExecMode] = useState<"simulation" | "webhook">(
    settings.playwrightMode
  );
  const [injectFailure, setInjectFailure] = useState(true);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showWebhookSpec, setShowWebhookSpec] = useState(false);

  const handleCopySpec = () => {
    if (!spec) return;
    navigator.clipboard.writeText(spec.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleDownloadSpec = () => {
    if (!spec) return;
    const blob = new Blob([spec.code], { type: "text/typescript" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = spec.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const failedCases =
    runResult?.caseResults.filter((r) => r.status === "failed") || [];

  return (
    <div className="space-y-6">
      {/* PHASE 2 EXTENSIBLE NOTICE BANNER */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#F0B90B]/35 bg-[#F0B90B]/[0.06] px-5 py-3.5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#F0B90B]" />
          <div className="text-xs leading-relaxed text-[#EAECEF]">
            <strong className="text-[#F0B90B]">
              Playwright Automation Agent — Phase 2 Runner Hook Ready:
            </strong>{" "}
            Generate real TypeScript{" "}
            <code className="font-mono-num text-[#FCD535]">@playwright/test</code>{" "}
            scripts with Gemini today and run instant staging dry-run telemetry.
            Connect your live CI / local Playwright runner anytime via the
            Webhook Adapter.
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowWebhookSpec((v) => !v)}
          className="bn-btn-secondary shrink-0 rounded-lg px-3 py-1.5 text-xs"
        >
          {showWebhookSpec ? "Hide Webhook Contract" : "View Phase 2 Contract"}
        </button>
      </div>

      {showWebhookSpec && (
        <div className="bn-card border-[#38BDF8]/30 p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#EAECEF]">
              <Webhook className="h-4 w-4 text-[#38BDF8]" />
              <span>Phase 2 Live Playwright Runner Webhook Payload</span>
            </div>
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex items-center gap-1 text-xs font-medium text-[#F0B90B] hover:underline"
            >
              <span>Configure Webhook URL</span>
              <ExternalLink className="h-3 w-3" />
            </button>
          </div>
          <pre className="font-mono-num overflow-x-auto rounded-lg border border-[#2B3139] bg-[#0B0E11] p-4 text-xs text-[#B7BDC6]">
{`POST ${settings.playwrightWebhookUrl || "https://your-ci-or-local-runner/api/playwright/trigger"}
Content-Type: application/json

{
  "runId": "PW-482910",
  "storyId": "${story.id}",
  "specFilename": "${spec?.filename || "story.spec.ts"}",
  "stagingUrl": "${stagingUrl}",
  "browser": "${browser}",
  "testCaseIds": [${approvedCases.map((c) => `"${c.id}"`).join(", ")}]
}`}
          </pre>
        </div>
      )}

      {/* MAIN GRID: LEFT CONFIG & SPEC GENERATOR | RIGHT RUNNER CONSOLE */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN: GENERATOR + CODE PREVIEW */}
        <div className="space-y-5 lg:col-span-6">
          <div className="bn-card border-l-4 border-l-[#F0B90B] p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <span className="rounded bg-[#F0B90B]/15 px-2 py-0.5 text-[10px] font-bold text-[#F0B90B]">
                  AGENT 03 • PLAYWRIGHT AUTOMATION
                </span>
                <h3 className="mt-1 text-base font-bold text-[#EAECEF]">
                  Script Compilation & Trigger Configuration
                </h3>
              </div>
              <span className="font-mono-num rounded bg-[#0B0E11] border border-[#2B3139] px-2.5 py-1 text-xs text-[#0ECB81]">
                {approvedCases.length} Approved Cases
              </span>
            </div>

            {approvedCases.length === 0 ? (
              <div className="rounded-lg border border-[#F0B90B]/30 bg-[#0B0E11] p-4 text-xs text-[#848E9C]">
                No approved test cases yet. Go to{" "}
                <strong className="text-[#EAECEF]">
                  Stage 2 (Test Case Writer)
                </strong>{" "}
                and approve at least one test case to compile Playwright scripts
                and trigger execution.
              </div>
            ) : (
              <div className="space-y-4">
                {/* Approved Test Cases Pills */}
                <div className="flex flex-wrap gap-1.5">
                  {approvedCases.map((tc) => (
                    <span
                      key={tc.id}
                      className="font-mono-num rounded border border-[#2B3139] bg-[#0B0E11] px-2 py-1 text-[11px] text-[#EAECEF]"
                    >
                      <span className="text-[#0ECB81]">✓</span> {tc.id}
                    </span>
                  ))}
                </div>

                {/* Runner Config Inputs */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs text-[#848E9C]">
                      Target Staging Base URL
                    </label>
                    <input
                      type="url"
                      value={stagingUrl}
                      onChange={(e) => setStagingUrl(e.target.value)}
                      className="bn-input font-mono-num w-full px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#848E9C]">
                      Browser Engine
                    </label>
                    <select
                      value={browser}
                      onChange={(e) =>
                        setBrowser(
                          e.target.value as "chromium" | "firefox" | "webkit"
                        )
                      }
                      className="bn-input w-full px-3 py-2 text-xs"
                    >
                      <option value="chromium">Chromium (Headless)</option>
                      <option value="firefox">Firefox</option>
                      <option value="webkit">WebKit (Safari)</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#848E9C]">
                      Trigger Mode
                    </label>
                    <select
                      value={execMode}
                      onChange={(e) =>
                        setExecMode(e.target.value as "simulation" | "webhook")
                      }
                      className="bn-input w-full px-3 py-2 text-xs"
                    >
                      <option value="simulation">
                        Staging Dry-Run Simulator
                      </option>
                      <option value="webhook">
                        Live Runner Webhook (Phase 2)
                      </option>
                    </select>
                  </div>
                </div>

                {/* Simulation Failure Toggle */}
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#2B3139] bg-[#0B0E11] px-3.5 py-2.5 text-xs">
                  <span className="text-[#B7BDC6]">
                    Simulate 1 realistic boundary failure (to test Stage 4 Bug
                    Agent)
                  </span>
                  <input
                    type="checkbox"
                    checked={injectFailure}
                    onChange={(e) => setInjectFailure(e.target.checked)}
                    className="h-4 w-4 accent-[#F0B90B]"
                  />
                </label>

                {error && (
                  <div className="rounded-lg border border-[#F6465D]/40 bg-[#F6465D]/10 px-3.5 py-2.5 text-xs text-[#F6465D]">
                    {error}
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => onGenerateSpec(stagingUrl)}
                    disabled={isGeneratingSpec}
                    className="bn-btn-secondary flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs sm:text-sm"
                  >
                    {isGeneratingSpec ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Compiling Spec...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4 text-[#F0B90B]" />
                        <span>Generate .spec.ts</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onTriggerRun({
                        stagingUrl,
                        browser,
                        mode: execMode,
                        injectRealisticFailure: injectFailure,
                      })
                    }
                    disabled={isRunningTests}
                    className="bn-btn-primary flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs sm:text-sm"
                  >
                    {isRunningTests ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Running Playwright...</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4 fill-current" />
                        <span>Trigger Playwright Agent</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* PLAYWRIGHT .SPEC.TS CODE VIEWER */}
          <div className="bn-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#2B3139] bg-[#1E2329] px-4 py-3">
              <div className="flex items-center gap-2">
                <FileCode2 className="h-4 w-4 text-[#F0B90B]" />
                <span className="font-mono-num text-xs font-semibold text-[#EAECEF]">
                  {spec ? spec.filename : "playwright-suite.spec.ts"}
                </span>
              </div>
              {spec && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopySpec}
                    className="bn-btn-secondary flex items-center gap-1 rounded px-2.5 py-1 text-[11px]"
                  >
                    {copiedCode ? (
                      <CheckCircle2 className="h-3 w-3 text-[#0ECB81]" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>{copiedCode ? "Copied" : "Copy"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSpec}
                    className="bn-btn-secondary flex items-center gap-1 rounded px-2.5 py-1 text-[11px]"
                  >
                    <Download className="h-3 w-3" />
                    <span>.spec.ts</span>
                  </button>
                </div>
              )}
            </div>

            {spec ? (
              <pre className="font-mono-num max-h-[420px] overflow-auto bg-[#0B0E11] p-4 text-[11px] leading-relaxed text-[#D1D5DB]">
                {spec.code}
              </pre>
            ) : (
              <div className="flex min-h-[260px] flex-col items-center justify-center p-8 text-center">
                <Code2 className="mb-3 h-8 w-8 text-[#474D57]" />
                <p className="text-xs text-[#848E9C]">
                  Click <strong className="text-[#EAECEF]">Generate .spec.ts</strong>{" "}
                  to synthesize clean TypeScript Playwright tests from your
                  approved QA suite.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: PLAYWRIGHT RUNNER TELEMETRY & LOGS */}
        <div className="space-y-5 lg:col-span-6">
          <div className="bn-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#2B3139] bg-[#1E2329] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-[#0ECB81]" />
                <span className="text-sm font-semibold text-[#EAECEF]">
                  Playwright Test Runner Console
                </span>
              </div>
              {runResult && (
                <span
                  className={`font-mono-num rounded px-2 py-0.5 text-[11px] font-bold ${
                    runResult.status === "Passed"
                      ? "bg-[#0ECB81]/15 text-[#0ECB81]"
                      : "bg-[#F6465D]/15 text-[#F6465D]"
                  }`}
                >
                  {runResult.runId} • {runResult.status.toUpperCase()}
                </span>
              )}
            </div>

            {!runResult ? (
              <div className="flex min-h-[480px] flex-col items-center justify-center p-10 text-center">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#F0B90B]/30 bg-[#F0B90B]/10 text-[#F0B90B]">
                  <Play className="h-6 w-6" />
                </div>
                <h4 className="text-base font-bold text-[#EAECEF]">
                  Awaiting Playwright Trigger
                </h4>
                <p className="mt-2 max-w-sm text-xs leading-relaxed text-[#848E9C]">
                  Click{" "}
                  <strong className="text-[#F0B90B]">
                    Trigger Playwright Agent
                  </strong>{" "}
                  to run your approved test suite, inspect live console output,
                  and route any failing traces straight to Stage 4 Bug Agent.
                </p>
              </div>
            ) : (
              <div className="space-y-5 p-5">
                {runResult.webhookNotice && (
                  <div className="flex items-start gap-2 rounded-lg border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-3.5 py-2.5 text-xs text-[#38BDF8]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{runResult.webhookNotice}</span>
                  </div>
                )}

                {/* Run KPI Metrics */}
                <div className="grid grid-cols-4 gap-3">
                  <div className="rounded-lg border border-[#2B3139] bg-[#0B0E11] p-3">
                    <div className="text-[10px] text-[#848E9C] uppercase">
                      Total
                    </div>
                    <div className="font-mono-num mt-1 text-xl font-bold text-[#EAECEF]">
                      {runResult.total}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#0ECB81]/30 bg-[#0ECB81]/5 p-3">
                    <div className="text-[10px] text-[#0ECB81] uppercase">
                      Passed
                    </div>
                    <div className="font-mono-num mt-1 text-xl font-bold text-[#0ECB81]">
                      {runResult.passed}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#F6465D]/30 bg-[#F6465D]/5 p-3">
                    <div className="text-[10px] text-[#F6465D] uppercase">
                      Failed
                    </div>
                    <div className="font-mono-num mt-1 text-xl font-bold text-[#F6465D]">
                      {runResult.failed}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#2B3139] bg-[#0B0E11] p-3">
                    <div className="text-[10px] text-[#848E9C] uppercase">
                      Duration
                    </div>
                    <div className="font-mono-num mt-1 text-xl font-bold text-[#F0B90B]">
                      {(runResult.durationMs / 1000).toFixed(1)}s
                    </div>
                  </div>
                </div>

                {/* Terminal Log Output */}
                <div className="rounded-lg border border-[#2B3139] bg-[#0B0E11] p-3.5">
                  <div className="mb-2 flex items-center justify-between text-[10px] font-bold tracking-wider text-[#848E9C] uppercase">
                    <span>Execution Telemetry Log</span>
                    <span className="font-mono-num text-[#F0B90B]">
                      {runResult.browser}
                    </span>
                  </div>
                  <pre className="font-mono-num max-h-[180px] overflow-auto text-[11px] leading-relaxed text-[#B7BDC6]">
                    {runResult.logs.join("\n")}
                  </pre>
                </div>

                {/* Individual Test Case Results */}
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-[#EAECEF]">
                    Case-by-Case Results
                  </div>
                  {runResult.caseResults.map((res) => (
                    <div
                      key={res.testCaseId}
                      className={`rounded-lg border p-3.5 ${
                        res.status === "failed"
                          ? "border-[#F6465D]/40 bg-[#F6465D]/[0.06]"
                          : "border-[#2B3139] bg-[#0B0E11]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          {res.status === "passed" ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0ECB81]" />
                          ) : (
                            <XCircle className="h-4 w-4 shrink-0 text-[#F6465D]" />
                          )}
                          <span className="font-mono-num text-xs font-bold text-[#EAECEF]">
                            {res.testCaseId}
                          </span>
                          <span className="text-xs text-[#B7BDC6]">
                            {res.title}
                          </span>
                        </div>
                        <span className="font-mono-num shrink-0 text-[11px] text-[#848E9C]">
                          {res.durationMs}ms
                        </span>
                      </div>

                      {res.status === "failed" && (
                        <div className="mt-3 space-y-2.5 border-t border-[#F6465D]/20 pt-3">
                          <pre className="font-mono-num overflow-x-auto rounded bg-[#0B0E11] p-2.5 text-[11px] text-[#F6465D]">
                            {res.stackTrace || res.errorMessage}
                          </pre>
                          <div className="flex items-center justify-between">
                            <span className="font-mono-num text-[11px] text-[#848E9C]">
                              Trace: {res.traceId}
                            </span>
                            <button
                              type="button"
                              onClick={() => onSendFailureToBugAgent(res)}
                              className="bn-btn-primary flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs"
                            >
                              <Bug className="h-3.5 w-3.5" />
                              <span>File Bug with Bug Agent</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {failedCases.length === 0 && (
                  <div className="flex items-center gap-2 rounded-lg border border-[#0ECB81]/30 bg-[#0ECB81]/10 px-4 py-3 text-xs text-[#0ECB81]">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      All {runResult.passed} automated checks passed on staging!
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
