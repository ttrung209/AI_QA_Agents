"use client";

import React, { useEffect, useState } from "react";
import {
  Bug,
  CheckCircle2,
  FileCode2,
  FileSearch,
  Play,
  Sparkles,
} from "lucide-react";
import { DEFAULT_SETTINGS, SAMPLE_STORIES } from "@/lib/sample-stories";
import {
  ActiveTab,
  AgentStage,
  BugTicket,
  PlaywrightCaseResult,
  PlaywrightRunResult,
  PlaywrightSpec,
  PortalSettings,
  RequirementsAnalysisResult,
  TestCase,
  TestCaseCategory,
  TestCaseReviewStatus,
  UserStory,
} from "@/types/qa";
import { LandingOverview } from "./LandingOverview";
import { Navbar } from "./Navbar";
import { SettingsModal } from "./SettingsModal";
import { Stage1Requirements } from "./Stage1Requirements";
import { Stage2TestCases } from "./Stage2TestCases";
import { Stage3Playwright } from "./Stage3Playwright";
import { Stage4Bugs } from "./Stage4Bugs";

const SETTINGS_STORAGE_KEY = "qa_ai_portal_settings_v1";

export function QaPortalApp() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");
  const [activeStage, setActiveStage] = useState<AgentStage>(1);
  const [settings, setSettings] = useState<PortalSettings>(DEFAULT_SETTINGS);
  const [serverKeyConfigured, setServerKeyConfigured] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Core Pipeline State
  const [story, setStory] = useState<UserStory>(SAMPLE_STORIES[0]);
  const [analysis, setAnalysis] = useState<RequirementsAnalysisResult | null>(
    null
  );
  const [testCases, setTestCases] = useState<TestCase[]>([]);
  const [testCasesMeta, setTestCasesMeta] = useState<{
    mode: "gemini" | "demo";
    modelUsed: string;
  } | null>(null);
  const [playwrightSpec, setPlaywrightSpec] = useState<PlaywrightSpec | null>(
    null
  );
  const [playwrightRun, setPlaywrightRun] =
    useState<PlaywrightRunResult | null>(null);
  const [bugs, setBugs] = useState<BugTicket[]>([]);

  // Async Loading & Error States
  const [isAnalyzingReq, setIsAnalyzingReq] = useState(false);
  const [reqError, setReqError] = useState<string | null>(null);

  const [isGeneratingCases, setIsGeneratingCases] = useState(false);
  const [casesError, setCasesError] = useState<string | null>(null);

  const [isGeneratingSpec, setIsGeneratingSpec] = useState(false);
  const [isRunningPlaywright, setIsRunningPlaywright] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);

  const [isCreatingBug, setIsCreatingBug] = useState(false);
  const [verifyingBugId, setVerifyingBugId] = useState<string | null>(null);
  const [bugError, setBugError] = useState<string | null>(null);

  const [toast, setToast] = useState<string | null>(null);

  // Hydrate settings from localStorage and detect server-side GEMINI_API_KEY
  useEffect(() => {
    try {
      const saved = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<PortalSettings>;
        const validModels = [
          "gemini-3.5-flash",
          "gemini-3.5-flash-lite",
          "gemini-3.1-pro-preview",
        ];
        if (parsed.geminiModel && !validModels.includes(parsed.geminiModel)) {
          parsed.geminiModel = "gemini-3.5-flash";
        }
        setSettings((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      // ignore storage errors
    }

    fetch("/api/status")
      .then((r) => r.json())
      .then((data) => {
        if (data?.serverKeyConfigured) {
          setServerKeyConfigured(true);
        }
      })
      .catch(() => {});
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((current) => (current === msg ? null : current));
    }, 3200);
  };

  const handleSaveSettings = (next: PortalSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    showToast(
      next.geminiApiKey.trim()
        ? `Saved live Gemini config (${next.geminiModel})`
        : "Saved portal configuration (Interactive Demo Mode)"
    );
  };

  const buildAiHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "x-gemini-model": settings.geminiModel,
    };
    if (settings.geminiApiKey.trim()) {
      headers["x-gemini-api-key"] = settings.geminiApiKey.trim();
    }
    return headers;
  };

  const resetDownstreamForNewStory = (nextStory: UserStory) => {
    setStory(nextStory);
    setAnalysis(null);
    setTestCases([]);
    setTestCasesMeta(null);
    setPlaywrightSpec(null);
    setPlaywrightRun(null);
    setReqError(null);
    setCasesError(null);
    setPwError(null);
  };

  // Stage 1: Requirements Analysis Agent
  const handleRunRequirementsAnalysis = async (overrideStory?: UserStory) => {
    const targetStory = overrideStory || story;
    setIsAnalyzingReq(true);
    setReqError(null);
    try {
      const res = await fetch("/api/agents/requirements", {
        method: "POST",
        headers: buildAiHeaders(),
        body: JSON.stringify({ story: targetStory }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Requirements analysis failed.");
      }
      setAnalysis(data as RequirementsAnalysisResult);
      showToast(
        `Agent 1 generated ${data.questions?.length || 0} clarifying questions in questions.md`
      );
    } catch (err) {
      setReqError(err instanceof Error ? err.message : "Analysis failed.");
    } finally {
      setIsAnalyzingReq(false);
    }
  };

  const handleUpdateQuestionAnswer = (questionId: string, answer: string) => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        questions: prev.questions.map((q) =>
          q.id === questionId
            ? { ...q, answer, answered: answer.trim().length > 0 }
            : q
        ),
      };
    });
  };

  const handleAutoFillAnswers = () => {
    setAnalysis((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        questions: prev.questions.map((q) => ({
          ...q,
          answer:
            q.answer.trim() ||
            q.suggestedAnswer ||
            "Confirmed by Product Team: enforce strict server-side validation and display clear inline UX guidance.",
          answered: true,
        })),
      };
    });
    showToast("Populated Product Team answers in questions.md");
  };

  const handleApproveClarifications = () => {
    setAnalysis((prev) => (prev ? { ...prev, productApproved: true } : prev));
    setActiveStage(2);
    showToast("Product clarifications locked — Stage 2 Test Case Writer ready");
  };

  // Stage 2: Test Case Writer Agent
  const handleGenerateTestCases = async (categories: TestCaseCategory[]) => {
    setIsGeneratingCases(true);
    setCasesError(null);
    try {
      const res = await fetch("/api/agents/test-cases", {
        method: "POST",
        headers: buildAiHeaders(),
        body: JSON.stringify({
          story,
          clarifications: analysis?.questions || [],
          categories,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate test cases.");
      }
      setTestCases(data.testCases || []);
      setTestCasesMeta({
        mode: data.mode || "demo",
        modelUsed: data.modelUsed || settings.geminiModel,
      });
      showToast(
        `Agent 2 generated ${data.testCases?.length || 0} test cases for QA review`
      );
    } catch (err) {
      setCasesError(
        err instanceof Error ? err.message : "Failed to generate test cases."
      );
    } finally {
      setIsGeneratingCases(false);
    }
  };

  const handleUpdateTestCaseStatus = (
    id: string,
    status: TestCaseReviewStatus
  ) => {
    setTestCases((prev) =>
      prev.map((tc) => (tc.id === id ? { ...tc, status } : tc))
    );
  };

  const handleApproveAllCases = () => {
    setTestCases((prev) => prev.map((tc) => ({ ...tc, status: "Approved" })));
    showToast("All test cases approved by QA Engineer");
  };

  // Stage 3: Playwright Automation Agent
  const approvedCases = testCases.filter((tc) => tc.status === "Approved");

  const handleGeneratePlaywrightSpec = async (stagingUrl: string) => {
    setIsGeneratingSpec(true);
    setPwError(null);
    try {
      const res = await fetch("/api/agents/playwright", {
        method: "POST",
        headers: buildAiHeaders(),
        body: JSON.stringify({
          story,
          approvedCases,
          stagingUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to compile Playwright spec.");
      }
      setPlaywrightSpec(data as PlaywrightSpec);
      showToast(`Compiled ${data.filename}`);
    } catch (err) {
      setPwError(err instanceof Error ? err.message : "Spec generation error.");
    } finally {
      setIsGeneratingSpec(false);
    }
  };

  const handleTriggerPlaywrightRun = async (options: {
    stagingUrl: string;
    browser: "chromium" | "firefox" | "webkit";
    mode: "simulation" | "webhook";
    injectRealisticFailure: boolean;
  }) => {
    setIsRunningPlaywright(true);
    setPwError(null);
    try {
      const res = await fetch("/api/agents/playwright/trigger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          story,
          cases: approvedCases,
          specFilename: playwrightSpec?.filename,
          stagingUrl: options.stagingUrl,
          browser: options.browser,
          mode: options.mode,
          webhookUrl: settings.playwrightWebhookUrl,
          injectRealisticFailure: options.injectRealisticFailure,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Playwright trigger failed.");
      }
      setPlaywrightRun(data as PlaywrightRunResult);
      showToast(
        data.failed > 0
          ? `Run ${data.runId} finished: ${data.passed} passed, ${data.failed} failed`
          : `Run ${data.runId} finished: All ${data.passed} tests passed!`
      );
    } catch (err) {
      setPwError(
        err instanceof Error ? err.message : "Playwright execution error."
      );
    } finally {
      setIsRunningPlaywright(false);
    }
  };

  // Stage 4: Bug Agent
  const handleCreateBug = async (params: {
    failedResult?: PlaywrightCaseResult;
    manualErrorLog?: string;
  }) => {
    setIsCreatingBug(true);
    setBugError(null);
    try {
      const res = await fetch("/api/agents/bugs", {
        method: "POST",
        headers: buildAiHeaders(),
        body: JSON.stringify({
          action: "create",
          story,
          tracker: settings.trackerProvider,
          projectKey: settings.trackerProjectKey,
          stagingUrl: settings.playwrightStagingUrl,
          ...params,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Bug Agent failed to draft ticket.");
      }
      const created = data as BugTicket;
      setBugs((prev) => [created, ...prev]);
      showToast(`Bug Agent filed ${created.externalKey} (${created.tracker})`);
    } catch (err) {
      setBugError(err instanceof Error ? err.message : "Bug filing failed.");
    } finally {
      setIsCreatingBug(false);
    }
  };

  const handleMarkDevResolved = (bugId: string, devNote: string) => {
    setBugs((prev) =>
      prev.map((b) =>
        b.id === bugId
          ? {
              ...b,
              status: "Resolved by Dev",
              devResolutionNote: devNote,
              comments: [
                ...b.comments,
                {
                  id: `c-${Date.now()}`,
                  author: "Senior Developer",
                  role: "Developer",
                  text: `Marked Resolved: ${devNote}`,
                  timestamp: new Date().toISOString(),
                },
              ],
            }
          : b
      )
    );
    showToast("Developer marked bug Resolved — ready for Bug Agent re-verify");
  };

  const handleReverifyAndClose = async (bug: BugTicket) => {
    setVerifyingBugId(bug.id);
    setBugError(null);
    try {
      const res = await fetch("/api/agents/bugs", {
        method: "POST",
        headers: buildAiHeaders(),
        body: JSON.stringify({
          action: "reverify",
          bug,
          devResolutionNote: bug.devResolutionNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Re-verification failed.");
      }

      setBugs((prev) =>
        prev.map((b) =>
          b.id === bug.id
            ? {
                ...b,
                status: data.verifiedPassed ? "Closed" : "Reopened",
                verificationSummary: data.verificationSummary,
                comments: [
                  ...b.comments,
                  {
                    id: `c-${Date.now()}`,
                    author: "Gemini Bug Agent",
                    role: "Bug Agent",
                    text: data.closingComment,
                    timestamp: new Date().toISOString(),
                  },
                ],
              }
            : b
        )
      );
      showToast(`${bug.externalKey} re-verified & CLOSED in ${bug.tracker}!`);
    } catch (err) {
      setBugError(
        err instanceof Error ? err.message : "Bug re-verification failed."
      );
    } finally {
      setVerifyingBugId(null);
    }
  };

  const failedPlaywrightCases =
    playwrightRun?.caseResults.filter((r) => r.status === "failed") || [];
  const openBugCount = bugs.filter((b) => b.status !== "Closed").length;

  const pipelineSteps: {
    stage: AgentStage;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
    accent: string;
    done: boolean;
  }[] = [
    {
      stage: 1,
      label: "1. Requirements",
      subtitle: analysis ? `${analysis.findings.length} findings` : "questions.md",
      icon: <FileSearch className="h-4 w-4" />,
      accent: "#A855F7",
      done: Boolean(analysis?.productApproved),
    },
    {
      stage: 2,
      label: "2. Test Cases",
      subtitle:
        testCases.length > 0
          ? `${approvedCases.length}/${testCases.length} approved`
          : "QA Review",
      icon: <FileCode2 className="h-4 w-4" />,
      accent: "#0ECB81",
      done: approvedCases.length > 0,
    },
    {
      stage: 3,
      label: "3. Playwright",
      subtitle: playwrightRun
        ? `${playwrightRun.passed}/${playwrightRun.total} passed`
        : "Trigger Ready",
      icon: <Play className="h-4 w-4" />,
      accent: "#F0B90B",
      done: Boolean(playwrightRun),
    },
    {
      stage: 4,
      label: "4. Bug Agent",
      subtitle:
        bugs.length > 0 ? `${bugs.length} ticket(s)` : "File & Close",
      icon: <Bug className="h-4 w-4" />,
      accent: "#F6465D",
      done: bugs.some((b) => b.status === "Closed"),
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0E11] text-[#EAECEF]">
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        settings={settings}
        serverKeyConfigured={serverKeyConfigured}
        onOpenSettings={() => setSettingsOpen(true)}
        testCaseCount={testCases.length}
        openBugCount={openBugCount}
        onQuickLaunch={() => {
          setActiveTab("workspace");
          setActiveStage(1);
        }}
      />

      <main className="flex-1">
        {activeTab === "overview" && (
          <LandingOverview
            settings={settings}
            serverKeyConfigured={serverKeyConfigured}
            sampleStories={SAMPLE_STORIES}
            onStartWithPrompt={(quickTitle) => {
              const customStory: UserStory = {
                id: `${settings.trackerProjectKey}-${Math.floor(
                  1000 + Math.random() * 8999
                )}`,
                title: quickTitle,
                tracker: settings.trackerProvider,
                sprint: "Current Sprint",
                priority: "P0",
                description: `As a user, I want ${quickTitle}, with full validation, error resilience, and auditability.`,
                acceptanceCriteria: [
                  `Core workflow for "${quickTitle}" completes cleanly on happy path.`,
                  "Invalid or boundary inputs are blocked with clear inline error feedback.",
                  "Security and concurrency edge cases are handled safely on server and client.",
                ],
                technicalContext:
                  "Modern web frontend + REST/GraphQL API + staging Playwright suite.",
              };
              resetDownstreamForNewStory(customStory);
              setActiveTab("workspace");
              setActiveStage(1);
              handleRunRequirementsAnalysis(customStory);
            }}
            onSelectPresetAndLaunch={(preset) => {
              resetDownstreamForNewStory(preset);
              setActiveTab("workspace");
              setActiveStage(1);
              handleRunRequirementsAnalysis(preset);
            }}
            onJumpToStage={(stage) => {
              setActiveTab("workspace");
              setActiveStage(stage);
            }}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}

        {activeTab === "workspace" && (
          <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
            {/* Workspace Header + 4-Stage Pipeline Stepper */}
            <div className="bn-card p-4 sm:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#F0B90B]" />
                    <h1 className="text-lg font-bold text-[#EAECEF]">
                      AI QA Agent Command Center
                    </h1>
                    <span className="font-mono-num rounded bg-[#0B0E11] border border-[#2B3139] px-2 py-0.5 text-xs text-[#F0B90B]">
                      {story.id}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#848E9C]">
                    4 agents. 3 human touchpoints. Story to closed bug.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="bn-btn-secondary rounded-lg px-3 py-1.5 text-xs"
                >
                  Engine:{" "}
                  <span className="font-mono-num text-[#F0B90B]">
                    {settings.geminiApiKey.trim() || serverKeyConfigured
                      ? `Live • ${settings.geminiModel}`
                      : "Demo Mode (Set Key)"}
                  </span>
                </button>
              </div>

              {/* 4-Stage Horizontal Stepper */}
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {pipelineSteps.map((step) => {
                  const isCurrent = activeStage === step.stage;
                  return (
                    <button
                      key={step.stage}
                      type="button"
                      onClick={() => setActiveStage(step.stage)}
                      className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition-all ${
                        isCurrent
                          ? "border-[#F0B90B] bg-[#1E2329] shadow-[0_0_20px_rgba(240,185,11,0.08)]"
                          : "border-[#2B3139] bg-[#0B0E11] hover:border-[#474D57]"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#0B0E11]"
                          style={{
                            backgroundColor: isCurrent
                              ? step.accent
                              : "#2B3139",
                            color: isCurrent ? "#0B0E11" : step.accent,
                          }}
                        >
                          {step.icon}
                        </div>
                        <div>
                          <div className="text-xs font-bold text-[#EAECEF]">
                            {step.label}
                          </div>
                          <div className="font-mono-num text-[11px] text-[#848E9C]">
                            {step.subtitle}
                          </div>
                        </div>
                      </div>
                      {step.done && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0ECB81]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Stage Content */}
            {activeStage === 1 && (
              <Stage1Requirements
                story={story}
                sampleStories={SAMPLE_STORIES}
                onStoryChange={resetDownstreamForNewStory}
                analysis={analysis}
                isAnalyzing={isAnalyzingReq}
                error={reqError}
                onRunAnalysis={() => handleRunRequirementsAnalysis()}
                onUpdateAnswer={handleUpdateQuestionAnswer}
                onAutoFillAnswers={handleAutoFillAnswers}
                onApproveClarifications={handleApproveClarifications}
              />
            )}

            {activeStage === 2 && (
              <Stage2TestCases
                story={story}
                analysis={analysis}
                testCases={testCases}
                testCasesMeta={testCasesMeta}
                isGenerating={isGeneratingCases}
                error={casesError}
                onGenerateTestCases={handleGenerateTestCases}
                onUpdateStatus={handleUpdateTestCaseStatus}
                onApproveAll={handleApproveAllCases}
                onProceedToPlaywright={() => setActiveStage(3)}
              />
            )}

            {activeStage === 3 && (
              <Stage3Playwright
                story={story}
                settings={settings}
                approvedCases={approvedCases}
                spec={playwrightSpec}
                runResult={playwrightRun}
                isGeneratingSpec={isGeneratingSpec}
                isRunningTests={isRunningPlaywright}
                error={pwError}
                onGenerateSpec={handleGeneratePlaywrightSpec}
                onTriggerRun={handleTriggerPlaywrightRun}
                onSendFailureToBugAgent={(failedCase) => {
                  setActiveStage(4);
                  handleCreateBug({ failedResult: failedCase });
                }}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            )}

            {activeStage === 4 && (
              <Stage4Bugs
                story={story}
                settings={settings}
                failedPlaywrightCases={failedPlaywrightCases}
                bugs={bugs}
                isCreatingBug={isCreatingBug}
                verifyingBugId={verifyingBugId}
                error={bugError}
                onCreateBugFromFailure={(fc) =>
                  handleCreateBug({ failedResult: fc })
                }
                onCreateBugFromManualLog={(log) =>
                  handleCreateBug({ manualErrorLog: log })
                }
                onMarkDevResolved={handleMarkDevResolved}
                onReverifyAndClose={handleReverifyAndClose}
              />
            )}
          </div>
        )}

        {activeTab === "playwright" && (
          <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-[#EAECEF]">
                  Playwright Automation Agent Hub
                </h1>
                <p className="text-xs text-[#848E9C]">
                  Compile TypeScript Playwright specs from approved test cases
                  and trigger staging runs or Phase 2 CI webhooks.
                </p>
              </div>
              {approvedCases.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("workspace");
                    setActiveStage(2);
                  }}
                  className="bn-btn-primary rounded-lg px-4 py-2 text-xs"
                >
                  Go to Stage 2 to Approve Test Cases
                </button>
              )}
            </div>

            <Stage3Playwright
              story={story}
              settings={settings}
              approvedCases={approvedCases}
              spec={playwrightSpec}
              runResult={playwrightRun}
              isGeneratingSpec={isGeneratingSpec}
              isRunningTests={isRunningPlaywright}
              error={pwError}
              onGenerateSpec={handleGeneratePlaywrightSpec}
              onTriggerRun={handleTriggerPlaywrightRun}
              onSendFailureToBugAgent={(failedCase) => {
                setActiveTab("bugs");
                handleCreateBug({ failedResult: failedCase });
              }}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          </div>
        )}

        {activeTab === "bugs" && (
          <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
            <div>
              <h1 className="text-xl font-bold text-[#EAECEF]">
                Bug Agent & Closed-Loop Verification Console
              </h1>
              <p className="text-xs text-[#848E9C]">
                File failures to {settings.trackerProvider}, track Developer
                fixes, and run Gemini Bug Agent re-verification to close tickets.
              </p>
            </div>
            <Stage4Bugs
              story={story}
              settings={settings}
              failedPlaywrightCases={failedPlaywrightCases}
              bugs={bugs}
              isCreatingBug={isCreatingBug}
              verifyingBugId={verifyingBugId}
              error={bugError}
              onCreateBugFromFailure={(fc) =>
                handleCreateBug({ failedResult: fc })
              }
              onCreateBugFromManualLog={(log) =>
                handleCreateBug({ manualErrorLog: log })
              }
              onMarkDevResolved={handleMarkDevResolved}
              onReverifyAndClose={handleReverifyAndClose}
            />
          </div>
        )}
      </main>

      {/* FOOTER */}
      <footer className="border-t border-[#2B3139] bg-[#0B0E11] py-6">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-3 px-4 text-xs text-[#5E6673] sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#EAECEF]">
              QA<span className="text-[#F0B90B]">.AI</span>
            </span>
            <span>•</span>
            <span>Gemini AI QA Agent Portal</span>
          </div>
          <div>
            4 agents • 3 human touchpoints • Story to closed bug (Azure DevOps /
            Jira + Playwright Ready)
          </div>
        </div>
      </footer>

      {/* SETTINGS MODAL */}
      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        serverKeyConfigured={serverKeyConfigured}
        onSave={handleSaveSettings}
      />

      {/* TOAST NOTIFICATION */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-lg border border-[#F0B90B]/50 bg-[#1E2329] px-4 py-3 text-xs font-medium text-[#EAECEF] shadow-2xl">
          <CheckCircle2 className="h-4 w-4 text-[#0ECB81]" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
