"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Bug,
  CheckCircle2,
  FileCode2,
  FileSearch,
  Play,
  Sparkles,
} from "lucide-react";
import { DEFAULT_SETTINGS, emptyRequirement, requirementText, providers } from "@/lib/settings";
import {
  ActiveTab,
  AgentMode,
  ProviderStatus,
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
import { PlaywrightCi } from "./PlaywrightCi";
import { Stage3Playwright } from "./Stage3Playwright";
import { Stage4Bugs } from "./Stage4Bugs";
import { ProgressRoadmap } from "./ProgressRoadmap";
import { QualityEvals } from "./QualityEvals";
import { SeniorQaGuide } from "./SeniorQaGuide";
import { AdvancedQuality } from "./AdvancedQuality";
import { readWorkspace, writeWorkspace } from "@/lib/workspacePersistence";

const SETTINGS_STORAGE_KEY = "qa_ai_portal_settings_v1";

export function QaPortalApp() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");
  const [activeStage, setActiveStage] = useState<AgentStage>(1);
  const [settings, setSettings] = useState<PortalSettings>(DEFAULT_SETTINGS);
  const [status, setStatus] = useState<ProviderStatus>({});
  const serverKeyConfigured = Boolean(status[settings.provider]?.configured);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Core Pipeline State
  const [story, setStory] = useState<UserStory>(emptyRequirement);
  const [analysis, setAnalysis] = useState<RequirementsAnalysisResult | null>(
    null
  );
  const [testCases, setTestCases] = useState<TestCase[]>([]);
  const [testCasesMeta, setTestCasesMeta] = useState<{
    mode: AgentMode;
    modelUsed: string;
  } | null>(null);
  const [playwrightSpec, setPlaywrightSpec] = useState<PlaywrightSpec | null>(
    null
  );
  const [playwrightRun, setPlaywrightRun] =
    useState<PlaywrightRunResult | null>(null);
  const [bugs, setBugs] = useState<BugTicket[]>([]);

  // Async Loading & Error States
  const storyRevision = useRef(0);
  const suiteRevision = useRef(0);
  const analysisRequest = useRef<AbortController | null>(null);
  const [isAnalyzingReq, setIsAnalyzingReq] = useState(false);
  const [reqError, setReqError] = useState<string | null>(null);

  const [isGeneratingCases, setIsGeneratingCases] = useState(false);
  const [casesError, setCasesError] = useState<string | null>(null);

  const [isGeneratingSpec, setIsGeneratingSpec] = useState(false);
  const [isRunningPlaywright, setIsRunningPlaywright] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);

  const [isCreatingBug, setIsCreatingBug] = useState(false);
  const [bugError, setBugError] = useState<string | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const hydratedWorkspace = useRef(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) || "{}");
      const next = { ...DEFAULT_SETTINGS };
      for (const key of Object.keys(next) as (keyof PortalSettings)[]) {
        if (typeof saved[key] === "string") Object.assign(next, { [key]: saved[key] });
      }
      if (!saved.provider) {
        next.apiKey = saved.geminiApiKey || "";
        next.model = saved.geminiModel || "";
      }
      if (Object.hasOwn(providers, next.provider)) setSettings(next);
      const workspace = readWorkspace();
      if (workspace) {
        setStory(workspace.story);
        setAnalysis(workspace.analysis);
        setTestCases(workspace.testCases);
        setTestCasesMeta(workspace.testCasesMeta as typeof testCasesMeta);
        setPlaywrightSpec(workspace.playwrightSpec);
        setPlaywrightRun(workspace.playwrightRun);
        setBugs(workspace.bugs);
      }
      hydratedWorkspace.current = true;
    } catch {
      // Keep defaults when browser storage is unavailable.
    }
    fetch("/api/status")
      .then((response) => response.json())
      .then((data) => setStatus(data.providers || {}))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!hydratedWorkspace.current) return;
    writeWorkspace({
      story,
      analysis,
      testCases,
      testCasesMeta,
      playwrightSpec,
      playwrightRun,
      bugs,
    });
  }, [story, analysis, testCases, testCasesMeta, playwrightSpec, playwrightRun, bugs]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [activeTab, activeStage]);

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
    showToast("Settings saved");
  };

  const buildAiHeaders = (): Record<string, string> => ({
    "Content-Type": "application/json",
    "x-ai-provider": settings.provider,
    "x-ai-model": settings.model.trim(),
    "x-ai-api-key": settings.apiKey.trim(),
  });

  const clearPlaywrightArtifacts = () => {
    suiteRevision.current++;
    setPlaywrightSpec(null);
    setPlaywrightRun(null);
    setPwError(null);
  };

  const resetDownstreamForNewStory = (nextStory: UserStory) => {
    storyRevision.current++;
    clearPlaywrightArtifacts();
    analysisRequest.current?.abort();
    setIsAnalyzingReq(false);
    setStory(nextStory);
    setAnalysis(null);
    setTestCases([]);
    setTestCasesMeta(null);
    setReqError(null);
    setCasesError(null);
  };

  // Stage 1: Requirements Analysis Agent
  const handleRunRequirementsAnalysis = async () => {
    analysisRequest.current?.abort();
    const request = new AbortController();
    analysisRequest.current = request;
    setIsAnalyzingReq(true);
    setReqError(null);
    try {
      const res = await fetch("/api/agents/requirements", {
        method: "POST",
        headers: buildAiHeaders(),
        signal: request.signal,
        body: JSON.stringify({ story }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Requirements analysis failed.");
      }
      if (request.signal.aborted) return;
      setAnalysis(data as RequirementsAnalysisResult);
      showToast(
        `Agent 1 generated ${data.questions?.length || 0} clarifying questions in questions.md`
      );
    } catch (err) {
      if (request.signal.aborted) return;
      setReqError(err instanceof Error ? err.message : "Analysis failed.");
    } finally {
      if (!request.signal.aborted) setIsAnalyzingReq(false);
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
    const revision = storyRevision.current;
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
      if (revision !== storyRevision.current) return;
      clearPlaywrightArtifacts();
      setTestCases(data.testCases || []);
      setTestCasesMeta({
        mode: data.mode || "demo",
        modelUsed: data.modelUsed || settings.model,
      });
      showToast(
        `Agent 2 generated ${data.testCases?.length || 0} test cases for QA review`
      );
    } catch (err) {
      if (revision !== storyRevision.current) return;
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
    if (testCases.find((tc) => tc.id === id)?.status === status) return;
    clearPlaywrightArtifacts();
    setTestCases((prev) =>
      prev.map((tc) => (tc.id === id ? { ...tc, status } : tc))
    );
  };

  const handleApproveAllCases = () => {
    if (testCases.every((tc) => tc.status === "Approved")) return;
    clearPlaywrightArtifacts();
    setTestCases((prev) => prev.map((tc) => ({ ...tc, status: "Approved" })));
    showToast("All test cases approved by QA Engineer");
  };

  // Stage 3: Playwright Automation Agent
  const approvedCases = testCases.filter((tc) => tc.status === "Approved");

  const handleGeneratePlaywrightSpec = async (stagingUrl: string) => {
    const revision = suiteRevision.current;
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
      if (revision !== suiteRevision.current) return;
      setPlaywrightSpec(data as PlaywrightSpec);
      showToast(`Compiled ${data.filename}`);
    } catch (err) {
      if (revision !== suiteRevision.current) return;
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
    const revision = suiteRevision.current;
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
      if (revision !== suiteRevision.current) return;
      setPlaywrightRun(data as PlaywrightRunResult);
      showToast(`Simulation: ${data.passed} passed, ${data.failed} failed`);
    } catch (err) {
      if (revision !== suiteRevision.current) return;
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
      showToast(`Created local report ${created.externalKey}`);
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
    showToast("Fix recorded. Run the test again and record the outcome.");
  };

  const handleRecordRetest = (bugId: string, passed: boolean, evidence: string) => {
    const note = evidence.trim();
    if (!note) return;
    const summary = `QA retest ${passed ? "passed" : "failed"}: ${note}`;
    const timestamp = new Date().toISOString();
    setBugs((prev) => prev.map((bug) =>
      bug.id === bugId && bug.status === "Resolved by Dev"
        ? {
            ...bug,
            status: passed ? "Closed" : "Reopened",
            verificationSummary: summary,
            comments: [...bug.comments, {
              id: crypto.randomUUID(),
              author: "QA Engineer",
              role: "QA Engineer",
              text: summary,
              timestamp,
            }],
          }
        : bug
    ));
    showToast(passed ? "Retest recorded. Report closed." : "Retest recorded. Report reopened.");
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
        ? "Simulation complete"
        : approvedCases.length > 0 ? "Ready to preview" : "Approve a test case",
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
      />

      <main className="flex-1">
        {activeTab === "overview" && (
          <LandingOverview
            requirement={story.description}
            onEdit={(text) => resetDownstreamForNewStory({ ...story, ...requirementText(text) })}
            onAnalyze={() => {
              setActiveTab("workspace");
              setActiveStage(1);
              handleRunRequirementsAnalysis();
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
                      Workspace
                    </h1>
                  </div>
                  <p className="mt-0.5 text-xs text-[#848E9C]">
                    Select a stage to review your requirement and test results.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="bn-btn-secondary rounded-lg px-3 py-1.5 text-xs"
                >
                  Engine:{" "}
                  <span className="font-mono-num text-[#F0B90B]">
                    {settings.apiKey.trim() || serverKeyConfigured
                      ? providers[settings.provider]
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
              <button
                type="button"
                onClick={() => setActiveTab("playwright")}
                className="bn-btn-primary rounded-lg px-4 py-2 text-sm"
              >
                Run Playwright on GitHub Actions
              </button>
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
                failedPlaywrightCases={failedPlaywrightCases}
                bugs={bugs}
                isCreatingBug={isCreatingBug}
                error={bugError}
                onCreateBugFromFailure={(fc) =>
                  handleCreateBug({ failedResult: fc })
                }
                onCreateBugFromManualLog={(log) =>
                  handleCreateBug({ manualErrorLog: log })
                }
                onMarkDevResolved={handleMarkDevResolved}
                onRecordRetest={handleRecordRetest}
              />
            )}
          </div>
        )}

        <div hidden={activeTab !== "playwright"} className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
          <PlaywrightCi approvedCases={approvedCases} spec={playwrightSpec} onDraft={(testCase, result, runUrl) => {
            const id = crypto.randomUUID();
            const draft: BugTicket = {
              id,
              externalKey: `BUG-${id.slice(0, 8)}`,
              title: `[${result.profile}] ${testCase.title}`,
              severity: "S3 Medium",
              priority: testCase.priority,
              status: "Draft",
              sourceTestCaseId: testCase.id,
              environment: `GitHub Actions staging · Chromium · ${result.profile}`,
              rootCauseHypothesis: "Pending investigation",
              reproductionSteps: testCase.steps,
              expectedResult: testCase.expectedResult,
              actualResult: result.error ?? "",
              errorSnippet: result.error ?? "",
              suggestedFixArea: "Review the failed assertion and browser trace.",
              comments: [{
                id,
                author: "QA Engineer",
                role: "QA Engineer",
                text: [runUrl, result.traceUrl, result.tracePath].filter(Boolean).join("\n"),
                timestamp: new Date().toISOString(),
              }],
              createdAt: new Date().toISOString(),
              mode: "evidence",
            };
            setBugs((previous) => [draft, ...previous]);
            setActiveTab("bugs");
          }} />
        </div>

        {activeTab === "playwright" && (
          <div className="mx-auto max-w-[1440px] space-y-6 px-4 pb-8 sm:px-6 lg:px-8">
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
                Bug reports
              </h1>
              <p className="text-xs text-[#848E9C]">
                Reports stay in this tab until you reload. Copy a report to keep it.
              </p>
            </div>
            <Stage4Bugs
              failedPlaywrightCases={failedPlaywrightCases}
              bugs={bugs}
              isCreatingBug={isCreatingBug}
              error={bugError}
              onCreateBugFromFailure={(fc) =>
                handleCreateBug({ failedResult: fc })
              }
              onCreateBugFromManualLog={(log) =>
                handleCreateBug({ manualErrorLog: log })
              }
              onMarkDevResolved={handleMarkDevResolved}
              onRecordRetest={handleRecordRetest}
            />
          </div>
        )}
        {activeTab === "roadmap" && <div className="space-y-6"><ProgressRoadmap /><div className="mx-auto max-w-[1440px] space-y-6 px-4 pb-8 sm:px-6 lg:px-8"><QualityEvals cases={testCases} /><AdvancedQuality cases={testCases} /></div></div>}
        {activeTab === "guide" && <SeniorQaGuide />}
      </main>

      {/* SETTINGS MODAL */}
      {settingsOpen && (
        <SettingsModal
          onClose={() => setSettingsOpen(false)}
          settings={settings}
          status={status}
          onSave={handleSaveSettings}
        />
      )}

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
