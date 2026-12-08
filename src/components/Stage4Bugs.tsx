"use client";

import React, { useState } from "react";
import {
  Bug,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Copy,
  Loader2,
  MessageSquare,
  Send,
  ShieldCheck,
  Sparkles,
  Wrench,
  XCircle,
} from "lucide-react";
import {
  BugTicket,
  PlaywrightCaseResult,
  PortalSettings,
  UserStory,
} from "@/types/qa";

interface Stage4BugsProps {
  story: UserStory;
  settings: PortalSettings;
  failedPlaywrightCases: PlaywrightCaseResult[];
  bugs: BugTicket[];
  isCreatingBug: boolean;
  verifyingBugId: string | null;
  error: string | null;
  onCreateBugFromFailure: (failedCase: PlaywrightCaseResult) => void;
  onCreateBugFromManualLog: (manualLog: string) => void;
  onMarkDevResolved: (bugId: string, devNote: string) => void;
  onReverifyAndClose: (bug: BugTicket) => void;
}

export function Stage4Bugs({
  story,
  settings,
  failedPlaywrightCases,
  bugs,
  isCreatingBug,
  verifyingBugId,
  error,
  onCreateBugFromFailure,
  onCreateBugFromManualLog,
  onMarkDevResolved,
  onReverifyAndClose,
}: Stage4BugsProps) {
  const [selectedBugId, setSelectedBugId] = useState<string | null>(null);
  const [manualLog, setManualLog] = useState("");
  const [devNotesByBug, setDevNotesByBug] = useState<Record<string, string>>(
    {}
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activeBug =
    bugs.find((b) => b.id === selectedBugId) || bugs[0] || null;

  const handleCopyTrackerPayload = (bug: BugTicket) => {
    const md = [
      `## [${bug.externalKey}] ${bug.title}`,
      `**Tracker:** ${bug.tracker} | **Severity:** ${bug.severity} | **Priority:** ${bug.priority} | **Status:** ${bug.status}`,
      `**Environment:** ${bug.environment}`,
      ``,
      `### Root Cause Hypothesis`,
      bug.rootCauseHypothesis,
      ``,
      `### Steps to Reproduce`,
      ...bug.reproductionSteps.map((s, i) => `${i + 1}. ${s}`),
      ``,
      `### Expected Result`,
      bug.expectedResult,
      ``,
      `### Actual Result`,
      bug.actualResult,
      ``,
      `### Error / Stack Trace`,
      "```",
      bug.errorSnippet,
      "```",
    ].join("\n");

    navigator.clipboard.writeText(md);
    setCopiedId(bug.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const statusBadge = (status: BugTicket["status"]) => {
    switch (status) {
      case "Closed":
        return "bg-[#0ECB81]/15 text-[#0ECB81] border-[#0ECB81]/30";
      case "Resolved by Dev":
        return "bg-[#F0B90B]/15 text-[#F0B90B] border-[#F0B90B]/30";
      case "Re-Verifying":
        return "bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/30";
      default:
        return "bg-[#F6465D]/15 text-[#F6465D] border-[#F6465D]/30";
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* LEFT COLUMN: FAILURE QUEUE + MANUAL INTAKE + TICKET LIST */}
      <div className="space-y-5 lg:col-span-5">
        {/* Incoming Playwright Failures */}
        <div className="bn-card border-l-4 border-l-[#F6465D] overflow-hidden">
          <div className="border-b border-[#2B3139] bg-[#1E2329] px-5 py-3.5">
            <div className="text-[10px] font-bold tracking-wider text-[#F6465D] uppercase">
              AGENT 04 • BUG AGENT INTAKE
            </div>
            <h3 className="text-sm font-semibold text-[#EAECEF]">
              Playwright Failure Queue & Manual Log Triage
            </h3>
          </div>

          <div className="space-y-4 p-5">
            {failedPlaywrightCases.length > 0 ? (
              <div className="space-y-2.5">
                <div className="text-xs font-medium text-[#848E9C]">
                  From Stage 3 Playwright Run ({failedPlaywrightCases.length}{" "}
                  failure)
                </div>
                {failedPlaywrightCases.map((fc) => (
                  <div
                    key={fc.testCaseId}
                    className="rounded-lg border border-[#F6465D]/35 bg-[#F6465D]/[0.06] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <XCircle className="h-3.5 w-3.5 text-[#F6465D]" />
                          <span className="font-mono-num text-xs font-bold text-[#EAECEF]">
                            {fc.testCaseId}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#B7BDC6]">
                          {fc.title}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isCreatingBug}
                        onClick={() => onCreateBugFromFailure(fc)}
                        className="bn-btn-primary shrink-0 rounded-md px-3 py-1.5 text-xs"
                      >
                        {isCreatingBug ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          "Draft Bug"
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-[#2B3139] bg-[#0B0E11] p-3.5 text-xs text-[#848E9C]">
                No Playwright failures queued yet. Trigger a test run in Stage 3
                or paste any error stack trace below to file a bug with Gemini.
              </div>
            )}

            {/* Manual Error / Console Log Intake */}
            <div className="space-y-2 border-t border-[#2B3139] pt-4">
              <label className="block text-xs font-medium text-[#B7BDC6]">
                Or Paste Manual Failure / Console Stack Trace
              </label>
              <textarea
                rows={3}
                value={manualLog}
                onChange={(e) => setManualLog(e.target.value)}
                placeholder="e.g. POST /api/v2/orders returned 500 Internal Server Error when limit price had 8 decimal places..."
                className="bn-input font-mono-num w-full px-3 py-2 text-xs"
              />
              <button
                type="button"
                disabled={isCreatingBug || !manualLog.trim()}
                onClick={() => {
                  onCreateBugFromManualLog(manualLog.trim());
                  setManualLog("");
                }}
                className="bn-btn-secondary flex w-full items-center justify-center gap-2 rounded-lg py-2 text-xs"
              >
                {isCreatingBug ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Gemini Drafting {settings.trackerProvider} Bug...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5 text-[#F0B90B]" />
                    <span>
                      Analyze Log & File {settings.trackerProvider} Ticket
                    </span>
                  </>
                )}
              </button>
            </div>

            {error && (
              <div className="rounded-lg border border-[#F6465D]/40 bg-[#F6465D]/10 px-3 py-2 text-xs text-[#F6465D]">
                {error}
              </div>
            )}
          </div>
        </div>

        {/* FILED BUG TICKETS LIST */}
        <div className="bn-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#2B3139] bg-[#1E2329] px-5 py-3">
            <span className="text-xs font-semibold text-[#EAECEF]">
              Tracked Tickets ({bugs.length})
            </span>
            <span className="font-mono-num text-[11px] text-[#38BDF8]">
              {settings.trackerProvider}
            </span>
          </div>

          {bugs.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#848E9C]">
              No bug tickets filed yet for {story.id}.
            </div>
          ) : (
            <div className="divide-y divide-[#2B3139]">
              {bugs.map((bug) => {
                const isSelected = activeBug?.id === bug.id;
                return (
                  <button
                    key={bug.id}
                    type="button"
                    onClick={() => setSelectedBugId(bug.id)}
                    className={`flex w-full items-start justify-between gap-3 px-5 py-3.5 text-left transition-colors ${
                      isSelected ? "bg-[#1E2329]" : "hover:bg-[#1E2329]/50"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num text-xs font-bold text-[#F0B90B]">
                          {bug.externalKey}
                        </span>
                        <span className="text-[10px] font-semibold text-[#F6465D]">
                          {bug.severity}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs font-medium text-[#EAECEF]">
                        {bug.title}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-semibold ${statusBadge(
                        bug.status
                      )}`}
                    >
                      {bug.status}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT COLUMN: ACTIVE BUG TICKET LIFECYCLE + HUMAN TOUCHPOINT #3 (DEVELOPER) */}
      <div className="lg:col-span-7">
        {!activeBug ? (
          <div className="bn-card flex min-h-[520px] flex-col items-center justify-center p-10 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#F6465D]/30 bg-[#F6465D]/10 text-[#F6465D]">
              <Bug className="h-7 w-7" />
            </div>
            <h3 className="text-lg font-bold text-[#EAECEF]">
              Stage 4: Closed-Loop Bug Agent
            </h3>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-[#848E9C]">
              Draft a bug ticket from a Playwright failure or pasted stack trace
              on the left. Then exercise{" "}
              <strong className="text-[#EAECEF]">
                Human Touchpoint 3 (Developer Fix)
              </strong>{" "}
              and watch the Bug Agent re-verify, comment, and close the ticket!
            </p>
          </div>
        ) : (
          <div className="bn-card overflow-hidden">
            {/* Ticket Header */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2B3139] bg-[#1E2329] px-6 py-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-num rounded bg-[#0B0E11] border border-[#2B3139] px-2 py-0.5 text-xs font-bold text-[#F0B90B]">
                    {activeBug.externalKey}
                  </span>
                  <span className="rounded bg-[#38BDF8]/15 px-2 py-0.5 text-[10px] font-bold text-[#38BDF8] uppercase">
                    {activeBug.tracker}
                  </span>
                  <span className="rounded bg-[#F6465D]/15 px-2 py-0.5 text-[10px] font-bold text-[#F6465D]">
                    {activeBug.severity} • {activeBug.priority}
                  </span>
                  <span
                    className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${statusBadge(
                      activeBug.status
                    )}`}
                  >
                    {activeBug.status}
                  </span>
                </div>
                <h3 className="text-base font-bold text-[#EAECEF]">
                  {activeBug.title}
                </h3>
                <p className="font-mono-num text-[11px] text-[#848E9C]">
                  Source: {activeBug.sourceTestCaseId} • {activeBug.environment}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleCopyTrackerPayload(activeBug)}
                className="bn-btn-secondary flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs"
              >
                {copiedId === activeBug.id ? (
                  <ClipboardCheck className="h-3.5 w-3.5 text-[#0ECB81]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>
                  {copiedId === activeBug.id
                    ? "Copied Payload"
                    : `Copy ${activeBug.tracker} Ticket`}
                </span>
              </button>
            </div>

            <div className="space-y-5 p-6">
              {/* Lifecycle Stepper Strip */}
              <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
                {[
                  { label: "1. Filed", active: true },
                  {
                    label: "2. Dev Fixed",
                    active:
                      activeBug.status === "Resolved by Dev" ||
                      activeBug.status === "Closed",
                  },
                  {
                    label: "3. Re-Verified",
                    active: activeBug.status === "Closed",
                  },
                  {
                    label: "4. Closed",
                    active: activeBug.status === "Closed",
                  },
                ].map((step) => (
                  <div
                    key={step.label}
                    className={`rounded-lg border py-2 font-semibold ${
                      step.active
                        ? "border-[#0ECB81]/40 bg-[#0ECB81]/10 text-[#0ECB81]"
                        : "border-[#2B3139] bg-[#0B0E11] text-[#5E6673]"
                    }`}
                  >
                    {step.label}
                  </div>
                ))}
              </div>

              {/* Root Cause & Suggested Fix */}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-[#2B3139] bg-[#0B0E11] p-4">
                  <div className="mb-1.5 text-[10px] font-bold tracking-wider text-[#F0B90B] uppercase">
                    Gemini Root Cause Hypothesis
                  </div>
                  <p className="text-xs leading-relaxed text-[#EAECEF]">
                    {activeBug.rootCauseHypothesis}
                  </p>
                </div>
                <div className="rounded-lg border border-[#2B3139] bg-[#0B0E11] p-4">
                  <div className="mb-1.5 text-[10px] font-bold tracking-wider text-[#38BDF8] uppercase">
                    Suggested Fix Area
                  </div>
                  <p className="text-xs leading-relaxed text-[#B7BDC6]">
                    {activeBug.suggestedFixArea}
                  </p>
                </div>
              </div>

              {/* Reproduction Steps + Expected/Actual */}
              <div className="rounded-lg border border-[#2B3139] bg-[#0B0E11] p-4">
                <div className="mb-2 text-[10px] font-bold tracking-wider text-[#848E9C] uppercase">
                  Steps to Reproduce
                </div>
                <ol className="space-y-1 text-xs text-[#EAECEF]">
                  {activeBug.reproductionSteps.map((step, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="font-mono-num text-[#F0B90B]">
                        {i + 1}.
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>

                <div className="mt-4 grid gap-3 border-t border-[#2B3139] pt-3 md:grid-cols-2">
                  <div>
                    <div className="text-[10px] font-bold text-[#0ECB81] uppercase">
                      Expected
                    </div>
                    <p className="mt-1 text-xs text-[#B7BDC6]">
                      {activeBug.expectedResult}
                    </p>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-[#F6465D] uppercase">
                      Actual
                    </div>
                    <p className="mt-1 text-xs text-[#B7BDC6]">
                      {activeBug.actualResult}
                    </p>
                  </div>
                </div>
              </div>

              {/* Stack Trace Snippet */}
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-[#848E9C] uppercase">
                  <Code2 className="h-3.5 w-3.5" />
                  <span>Captured Failure Trace</span>
                </div>
                <pre className="font-mono-num max-h-[130px] overflow-auto rounded-lg border border-[#2B3139] bg-[#0B0E11] p-3 text-[11px] text-[#F6465D]">
                  {activeBug.errorSnippet}
                </pre>
              </div>

              {/* HUMAN TOUCHPOINT #3: DEVELOPER FIX -> BUG AGENT RE-VERIFY & CLOSE */}
              {activeBug.status !== "Closed" && (
                <div className="rounded-xl border border-dashed border-[#F0B90B]/50 bg-[#14171C] p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <Wrench className="h-4 w-4 text-[#F0B90B]" />
                    <span className="text-xs font-bold text-[#EAECEF]">
                      Human Touchpoint 3: Developer Fix & Bug Agent Re-Verify
                    </span>
                  </div>

                  {activeBug.status === "Filed" ||
                  activeBug.status === "In Progress" ? (
                    <div className="space-y-3">
                      <input
                        type="text"
                        value={
                          devNotesByBug[activeBug.id] ??
                          "PR #418 merged: changed threshold guard from > to >= and added boundary unit tests."
                        }
                        onChange={(e) =>
                          setDevNotesByBug((prev) => ({
                            ...prev,
                            [activeBug.id]: e.target.value,
                          }))
                        }
                        placeholder="Developer fix commit / PR resolution note..."
                        className="bn-input w-full px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onMarkDevResolved(
                            activeBug.id,
                            devNotesByBug[activeBug.id] ??
                              "PR #418 merged: changed threshold guard from > to >= and added boundary unit tests."
                          )
                        }
                        className="bn-btn-secondary flex items-center gap-2 rounded-lg px-4 py-2 text-xs text-[#F0B90B]"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Developer: Mark Bug as Resolved</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div className="text-xs text-[#B7BDC6]">
                        Developer marked{" "}
                        <strong className="text-[#F0B90B]">Resolved</strong>.
                        Ready for Gemini Bug Agent to re-verify on staging and
                        close the ticket.
                      </div>
                      <button
                        type="button"
                        disabled={verifyingBugId === activeBug.id}
                        onClick={() => onReverifyAndClose(activeBug)}
                        className="bn-btn-primary flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-xs"
                      >
                        {verifyingBugId === activeBug.id ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Re-Verifying Fix...</span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="h-4 w-4" />
                            <span>Bug Agent: Re-Verify & Close Ticket</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {activeBug.status === "Closed" && (
                <div className="flex items-start gap-3 rounded-xl border border-[#0ECB81]/40 bg-[#0ECB81]/10 p-4">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0ECB81]" />
                  <div>
                    <div className="text-sm font-bold text-[#0ECB81]">
                      Ticket Re-Verified & Closed in {activeBug.tracker}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#EAECEF]">
                      {activeBug.verificationSummary}
                    </p>
                  </div>
                </div>
              )}

              {/* Activity & Audit Comments Timeline */}
              <div className="space-y-2.5 border-t border-[#2B3139] pt-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#EAECEF]">
                  <MessageSquare className="h-3.5 w-3.5 text-[#848E9C]" />
                  <span>Ticket Activity Timeline ({activeBug.comments.length})</span>
                </div>
                <div className="space-y-2">
                  {activeBug.comments.map((comment) => (
                    <div
                      key={comment.id}
                      className="rounded-lg border border-[#2B3139] bg-[#0B0E11] p-3 text-xs"
                    >
                      <div className="mb-1 flex items-center justify-between">
                        <span className="font-semibold text-[#EAECEF]">
                          {comment.author}{" "}
                          <span className="ml-1 rounded bg-[#1E2329] px-1.5 py-0.5 text-[10px] font-normal text-[#F0B90B]">
                            {comment.role}
                          </span>
                        </span>
                        <span className="font-mono-num text-[10px] text-[#5E6673]">
                          {new Date(comment.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="whitespace-pre-line text-[#B7BDC6]">
                        {comment.text}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
