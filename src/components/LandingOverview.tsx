"use client";

import React, { useState } from "react";
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowRight,
  Bot,
  Bug,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileSearch,
  GitBranch,
  Layers,
  Play,
  ShieldCheck,
  Sparkles,
  Terminal,
  UserCheck,
  Users,
  Wrench,
} from "lucide-react";
import { AgentStage, PortalSettings, UserStory } from "@/types/qa";

interface LandingOverviewProps {
  settings: PortalSettings;
  serverKeyConfigured: boolean;
  sampleStories: UserStory[];
  onStartWithPrompt: (quickTitle: string) => void;
  onSelectPresetAndLaunch: (story: UserStory) => void;
  onJumpToStage: (stage: AgentStage) => void;
  onOpenSettings: () => void;
}

interface AgentBlueprint {
  stage: AgentStage;
  number: string;
  name: string;
  code: string;
  accentHex: string;
  borderClass: string;
  badgeBgClass: string;
  badgeTextClass: string;
  summary: string;
  outputs: string[];
  humanRole: string;
  humanAction: string;
  humanFlowLabels: [string, string];
  systemTitle?: string;
  systemSubtitle?: string;
  systemTag?: string;
  systemFlowLabel?: string;
  guidelineChecklist: string[];
  phaseNote?: string;
}

const AGENT_BLUEPRINTS: AgentBlueprint[] = [
  {
    stage: 1,
    number: "1",
    name: "Requirements Analysis Agent",
    code: "REQ-AGENT",
    accentHex: "#A855F7",
    borderClass: "border-l-[#A855F7]",
    badgeBgClass: "bg-[#A855F7]/15",
    badgeTextClass: "text-[#C084FC]",
    summary:
      "Reviews the user story and acceptance criteria for gaps, ambiguities, and contradictions before a single test is written.",
    outputs: ["questions.md"],
    humanRole: "Product Team",
    humanAction: "Answers questions.md",
    humanFlowLabels: ["asks", "answers"],
    systemTitle: "User Story",
    systemSubtitle: "Acceptance criteria",
    systemTag: "AZURE DEVOPS / JIRA",
    systemFlowLabel: "read",
    guidelineChecklist: [
      "Load or paste your User Story & Acceptance Criteria from Jira or Azure DevOps.",
      "Gemini scores testability readiness (0–100) and flags Critical Gaps, Ambiguities, and Contradictions.",
      "Share or answer the generated questions.md with the Product Team to lock unambiguous rules.",
    ],
  },
  {
    stage: 2,
    number: "2",
    name: "Test Case Writer Agent",
    code: "TC-WRITER",
    accentHex: "#0ECB81",
    borderClass: "border-l-[#0ECB81]",
    badgeBgClass: "bg-[#0ECB81]/15",
    badgeTextClass: "text-[#0ECB81]",
    summary:
      "Writes positive, negative, security, and edge test cases directly from the clarified story and Product answers.",
    outputs: ["test cases"],
    humanRole: "QA Engineer",
    humanAction: "Reviews test cases",
    humanFlowLabels: ["review", "approved"],
    guidelineChecklist: [
      "Ingests both the User Story and resolved Product Team clarifications automatically.",
      "Produces structured P0/P1/P2 Positive, Negative, Edge, and Security test cases with test data.",
      "QA Engineer reviews, edits, and approves cases before handing off to Playwright automation.",
    ],
  },
  {
    stage: 3,
    number: "3",
    name: "Playwright Automation Agent",
    code: "PW-RUNNER",
    accentHex: "#F0B90B",
    borderClass: "border-l-[#F0B90B]",
    badgeBgClass: "bg-[#F0B90B]/15",
    badgeTextClass: "text-[#F0B90B]",
    summary:
      "Turns approved test cases into resilient TypeScript Playwright scripts and triggers test runs against staging.",
    outputs: ["Playwright tests", "run results"],
    humanRole: "Automated Gate",
    humanAction: "Zero-touch execution on staging",
    humanFlowLabels: ["trigger", "telemetry"],
    systemTitle: "Test Runner",
    systemSubtitle: "Runs on staging",
    systemTag: "PLAYWRIGHT",
    systemFlowLabel: "run / results",
    guidelineChecklist: [
      "Converts approved QA cases into clean @playwright/test TypeScript specs with resilient locators.",
      "Includes built-in Staging Dry-Run Simulator today + pluggable Webhook Trigger for live Playwright execution (Phase 2).",
      "Streams structured pass/fail telemetry and failure traces straight into the Bug Agent.",
    ],
    phaseNote: "Trigger UI & Spec Generator active now • Live Runner Webhook ready for Phase 2 connection",
  },
  {
    stage: 4,
    number: "4",
    name: "Bug Agent",
    code: "BUG-AGENT",
    accentHex: "#F6465D",
    borderClass: "border-l-[#F6465D]",
    badgeBgClass: "bg-[#F6465D]/15",
    badgeTextClass: "text-[#F6465D]",
    summary:
      "Files failures with root-cause hypotheses, re-verifies developer fixes, posts audit comments, and closes the ticket.",
    outputs: ["bug", "re-verify", "close"],
    humanRole: "Developer",
    humanAction: "Fixes, marks Resolved",
    humanFlowLabels: ["bug", "fixed"],
    systemTitle: "Bugs",
    systemSubtitle: "Create, comment, close",
    systemTag: "AZURE DEVOPS / JIRA",
    systemFlowLabel: "write",
    guidelineChecklist: [
      "Transforms Playwright failure traces or manual error logs into developer-ready Jira/ADO bug tickets.",
      "Developer resolves the issue and marks it Resolved with a commit/PR note.",
      "Bug Agent re-verifies the fix, posts an audit comment, and transitions the ticket to CLOSED.",
    ],
  },
];

const FAQS = [
  {
    q: "How does Gemini AI power the 4 QA agents?",
    a: "Each stage invokes a specialized Google Gemini prompt via Next.js server routes using the official @google/genai SDK with strict JSON schemas. You can choose gemini-2.5-flash for speed or gemini-2.5-pro for deep edge-case reasoning—or test immediately using built-in Demo Mode without an API key.",
  },
  {
    q: "Why are there 3 human touchpoints in an autonomous AI pipeline?",
    a: "Full autonomy without governance leads to testing the wrong requirements or spamming trackers with noisy bugs. The 3 human touchpoints (Product Team answering questions.md, QA Engineer approving test cases, and Developer marking bugs resolved) keep accountability crisp while Gemini handles 90% of the drafting and analysis.",
  },
  {
    q: "How will the Playwright Automation Agent connect to our real test runner later?",
    a: "Stage 3 already generates production TypeScript @playwright/test specs and calls POST /api/agents/playwright/trigger. Right now it runs a realistic staging dry-run simulator; when you're ready for Phase 2, simply set your CI or local runner webhook URL in Portal Settings to dispatch live Playwright executions.",
  },
  {
    q: "Does this support both Jira and Azure DevOps?",
    a: "Yes. You can switch your active tracker between Jira and Azure DevOps in Settings or per story. Ticket keys, bug payloads, reproduction steps, and closing comments automatically format for your chosen platform.",
  },
];

export function LandingOverview({
  settings,
  serverKeyConfigured,
  sampleStories,
  onStartWithPrompt,
  onSelectPresetAndLaunch,
  onJumpToStage,
  onOpenSettings,
}: LandingOverviewProps) {
  const [quickInput, setQuickInput] = useState("");
  const [selectedStage, setSelectedStage] = useState<AgentStage>(1);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const activeBlueprint =
    AGENT_BLUEPRINTS.find((a) => a.stage === selectedStage) || AGENT_BLUEPRINTS[0];

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (quickInput.trim()) {
      onStartWithPrompt(quickInput.trim());
    } else {
      onJumpToStage(1);
    }
  };

  return (
    <div className="space-y-16 pb-20">
      {/* HERO SECTION — BINANCE.COM INSTITUTIONAL LAYOUT */}
      <section className="bn-hero-grid border-b border-[#2B3139]">
        <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            {/* Left Hero Column */}
            <div className="space-y-7 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#F0B90B]/30 bg-[#F0B90B]/10 px-3.5 py-1.5 text-xs font-semibold text-[#F0B90B]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>GEMINI AI POWERED • 4 AGENTS • 3 HUMAN TOUCHPOINTS</span>
              </div>

              <div className="space-y-4">
                <h1 className="text-4xl font-bold leading-[1.1] tracking-tight text-[#EAECEF] sm:text-5xl lg:text-[54px]">
                  <span className="text-[#F0B90B]">AI QA Agents</span> Built for
                  Zero-Defect Releases.
                </h1>
                <p className="max-w-2xl text-base leading-relaxed text-[#848E9C] sm:text-lg">
                  Take any Azure DevOps or Jira user story from ambiguous
                  requirements to verified closed bugs. Powered by Google Gemini
                  AI with structured human review gates and Playwright
                  automation triggers.
                </p>
              </div>

              {/* Binance-style Quick Launch Input Bar */}
              <form
                onSubmit={handleQuickSubmit}
                className="flex max-w-xl flex-col gap-3 sm:flex-row"
              >
                <input
                  type="text"
                  value={quickInput}
                  onChange={(e) => setQuickInput(e.target.value)}
                  placeholder="Paste a User Story title or Jira ID (e.g. Checkout 2FA flow)..."
                  className="bn-input flex-1 px-4 py-3.5 text-sm"
                />
                <button
                  type="submit"
                  className="bn-btn-primary flex items-center justify-center gap-2 whitespace-nowrap rounded-lg px-6 py-3.5 text-sm"
                >
                  <span>Analyze with Gemini</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              {/* Quick Preset Chips */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[#848E9C]">Try a sample story:</span>
                {sampleStories.map((story) => (
                  <button
                    key={story.id}
                    onClick={() => onSelectPresetAndLaunch(story)}
                    className="rounded-md border border-[#2B3139] bg-[#181A20] px-2.5 py-1 font-medium text-[#B7BDC6] transition-colors hover:border-[#F0B90B]/60 hover:text-[#F0B90B]"
                  >
                    <span className="font-mono-num mr-1.5 text-[#F0B90B]">
                      {story.id}
                    </span>
                    {story.title.slice(0, 28)}…
                  </button>
                ))}
              </div>

              {/* KPI Ticker Row */}
              <div className="grid grid-cols-2 gap-4 border-t border-[#2B3139] pt-6 sm:grid-cols-4">
                <div>
                  <div className="font-mono-num text-2xl font-bold text-[#EAECEF]">
                    4 Agents
                  </div>
                  <div className="text-xs text-[#848E9C]">
                    End-to-End QA Pipeline
                  </div>
                </div>
                <div>
                  <div className="font-mono-num text-2xl font-bold text-[#F0B90B]">
                    3 Gates
                  </div>
                  <div className="text-xs text-[#848E9C]">
                    Human-in-the-Loop Control
                  </div>
                </div>
                <div>
                  <div className="font-mono-num text-2xl font-bold text-[#0ECB81]">
                    94.8%
                  </div>
                  <div className="text-xs text-[#848E9C]">
                    Ambiguity Detection Rate
                  </div>
                </div>
                <div>
                  <div className="font-mono-num text-2xl font-bold text-[#EAECEF]">
                    Phase 2
                  </div>
                  <div className="text-xs text-[#848E9C]">
                    Playwright Runner Hook
                  </div>
                </div>
              </div>
            </div>

            {/* Right Hero Column — Binance "Market Ticker" Styled Agent Fleet Card */}
            <div className="lg:col-span-5">
              <div className="bn-card overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#2B3139] bg-[#1E2329] px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <Bot className="h-4 w-4 text-[#F0B90B]" />
                    <span className="text-sm font-semibold text-[#EAECEF]">
                      Active QA Agent Fleet
                    </span>
                  </div>
                  <button
                    onClick={onOpenSettings}
                    className="font-mono-num flex items-center gap-1.5 rounded bg-[#0B0E11] px-2.5 py-1 text-[11px] font-medium text-[#0ECB81] hover:text-[#F0B90B]"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-[#0ECB81]" />
                    {settings.geminiApiKey.trim() || serverKeyConfigured
                      ? `LIVE • ${settings.geminiModel}`
                      : "DEMO READY"}
                  </button>
                </div>

                <div className="divide-y divide-[#2B3139]">
                  {AGENT_BLUEPRINTS.map((agent) => (
                    <button
                      key={agent.stage}
                      onClick={() => onJumpToStage(agent.stage)}
                      className="group flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-[#1E2329]"
                    >
                      <div className="flex items-center gap-3.5">
                        <div
                          className="font-mono-num flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold text-[#0B0E11]"
                          style={{ backgroundColor: agent.accentHex }}
                        >
                          0{agent.number}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-[#EAECEF] group-hover:text-[#F0B90B]">
                              {agent.name}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span className="font-mono-num text-[11px] text-[#848E9C]">
                              {agent.code}
                            </span>
                            <span className="text-[#474D57]">•</span>
                            {agent.outputs.map((out) => (
                              <span
                                key={out}
                                className="font-mono-num rounded bg-[#0B0E11] px-1.5 py-0.5 text-[10px] text-[#B7BDC6]"
                              >
                                {out}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`hidden rounded px-2 py-0.5 text-[10px] font-semibold sm:inline-block ${
                            agent.stage === 3
                              ? "bg-[#F0B90B]/15 text-[#F0B90B]"
                              : "bg-[#0ECB81]/15 text-[#0ECB81]"
                          }`}
                        >
                          {agent.stage === 3 ? "TRIGGER READY" : "ONLINE"}
                        </span>
                        <ChevronRight className="h-4 w-4 text-[#5E6673] transition-transform group-hover:translate-x-0.5 group-hover:text-[#F0B90B]" />
                      </div>
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between border-t border-[#2B3139] bg-[#14171C] px-5 py-3 text-xs text-[#848E9C]">
                  <span>Tracker Sync: {settings.trackerProvider}</span>
                  <button
                    onClick={() => onJumpToStage(1)}
                    className="font-semibold text-[#F0B90B] hover:underline"
                  >
                    Open Command Center →
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* INTERACTIVE ARCHITECTURE BLUEPRINT — FAITHFUL TO REFERENCE DIAGRAM */}
      <section className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wider text-[#F0B90B] uppercase">
              <Layers className="h-4 w-4" />
              <span>Interactive Architecture Guideline</span>
            </div>
            <h2 className="text-2xl font-bold text-[#EAECEF] sm:text-3xl">
              AI QA Agent Architecture
            </h2>
            <p className="mt-1 text-sm text-[#848E9C]">
              Gemini AI agents take a user story to a closed bug in Azure DevOps
              or Jira. Click any agent stage below to inspect its workflow
              guideline.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#848E9C]">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm border border-[#A855F7] bg-[#A855F7]/20" />
              Gemini Agent
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm border border-dashed border-[#848E9C]" />
              Human Step
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm border border-[#38BDF8] bg-[#38BDF8]/15" />
              Azure DevOps / Jira
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm border border-[#F0B90B] bg-[#F0B90B]/15" />
              Playwright Tool
            </span>
          </div>
        </div>

        {/* 3-Column Visual Diagram Board */}
        <div className="bn-card p-5 sm:p-7">
          {/* Column Headers */}
          <div className="mb-5 hidden grid-cols-12 gap-4 text-center text-[11px] font-bold tracking-[0.14em] text-[#848E9C] uppercase lg:grid">
            <div className="col-span-3">People (3 Human Touchpoints)</div>
            <div className="col-span-6">Gemini AI Agents</div>
            <div className="col-span-3">Systems & Tools</div>
          </div>

          <div className="space-y-4">
            {AGENT_BLUEPRINTS.map((agent, idx) => {
              const isSelected = selectedStage === agent.stage;
              const hasHumanStep = agent.stage !== 3;
              const hasSystemStep = Boolean(agent.systemTitle);

              return (
                <div key={agent.stage} className="space-y-3">
                  <div className="grid items-center gap-4 lg:grid-cols-12">
                    {/* LEFT COLUMN: PEOPLE */}
                    <div className="lg:col-span-3">
                      {hasHumanStep ? (
                        <div className="flex items-center gap-2">
                          <div
                            className={`flex-1 rounded-xl border border-dashed p-3.5 transition-colors ${
                              isSelected
                                ? "border-[#F0B90B]/70 bg-[#1E2329]"
                                : "border-[#474D57] bg-[#14171C]"
                            }`}
                          >
                            <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-[#848E9C] uppercase">
                              <Users className="h-3 w-3" />
                              <span>HUMAN</span>
                            </div>
                            <div className="mt-1 text-sm font-semibold text-[#EAECEF]">
                              {agent.humanRole}
                            </div>
                            <div className="text-xs text-[#848E9C]">
                              {agent.humanAction}
                            </div>
                          </div>

                          <div className="hidden flex-col items-center gap-0.5 text-[10px] font-mono-num text-[#848E9C] lg:flex">
                            <span style={{ color: agent.accentHex }}>
                              {agent.humanFlowLabels[0]}
                            </span>
                            <ArrowLeftRight
                              className="h-3.5 w-3.5"
                              style={{ color: agent.accentHex }}
                            />
                            <span className="text-[#EAECEF]">
                              {agent.humanFlowLabels[1]}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="hidden items-center justify-center rounded-xl border border-dashed border-[#2B3139] bg-[#0B0E11]/60 p-3.5 text-center text-xs text-[#5E6673] lg:flex">
                          Fully automated staging execution
                        </div>
                      )}
                    </div>

                    {/* CENTER COLUMN: GEMINI AGENT CARD */}
                    <div className="lg:col-span-6">
                      <button
                        type="button"
                        onClick={() => setSelectedStage(agent.stage)}
                        className={`w-full rounded-xl border border-l-4 p-4 text-left transition-all ${
                          agent.borderClass
                        } ${
                          isSelected
                            ? "border-t-[#F0B90B]/60 border-r-[#F0B90B]/60 border-b-[#F0B90B]/60 bg-[#1E2329] shadow-[0_0_24px_rgba(240,185,11,0.08)]"
                            : "border-t-[#2B3139] border-r-[#2B3139] border-b-[#2B3139] bg-[#14171C] hover:bg-[#1E2329]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span
                              className="font-mono-num flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-[#0B0E11]"
                              style={{ backgroundColor: agent.accentHex }}
                            >
                              {agent.number}
                            </span>
                            <div>
                              <h3 className="text-sm font-bold text-[#EAECEF] sm:text-base">
                                {agent.name}
                              </h3>
                              <p className="mt-0.5 text-xs text-[#848E9C]">
                                {agent.summary}
                              </p>
                            </div>
                          </div>
                          {agent.stage === 3 && (
                            <span className="shrink-0 rounded bg-[#F0B90B]/15 px-2 py-0.5 text-[10px] font-semibold text-[#F0B90B]">
                              FUTURE RUNNER HOOK
                            </span>
                          )}
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pl-10">
                          <div className="flex flex-wrap gap-1.5">
                            {agent.outputs.map((out) => (
                              <span
                                key={out}
                                className={`font-mono-num rounded px-2 py-0.5 text-[11px] font-medium ${agent.badgeBgClass} ${agent.badgeTextClass}`}
                              >
                                {out}
                              </span>
                            ))}
                          </div>
                          <span className="text-[11px] font-medium text-[#F0B90B]">
                            {isSelected ? "Selected Guideline ↓" : "Inspect →"}
                          </span>
                        </div>
                      </button>
                    </div>

                    {/* RIGHT COLUMN: SYSTEMS & TOOLS */}
                    <div className="lg:col-span-3">
                      {hasSystemStep ? (
                        <div className="flex items-center gap-2">
                          <div className="hidden flex-col items-center gap-0.5 text-[10px] font-mono-num text-[#38BDF8] lg:flex">
                            <span>{agent.systemFlowLabel}</span>
                            <ArrowLeftRight className="h-3.5 w-3.5" />
                          </div>

                          <div
                            className={`flex-1 rounded-xl border p-3.5 ${
                              agent.stage === 3
                                ? "border-[#F0B90B]/40 bg-[#F0B90B]/5"
                                : "border-[#38BDF8]/35 bg-[#38BDF8]/5"
                            }`}
                          >
                            <div
                              className={`text-[10px] font-bold tracking-wider uppercase ${
                                agent.stage === 3
                                  ? "text-[#F0B90B]"
                                  : "text-[#38BDF8]"
                              }`}
                            >
                              {agent.systemTag}
                            </div>
                            <div className="mt-1 text-sm font-semibold text-[#EAECEF]">
                              {agent.systemTitle}
                            </div>
                            <div className="text-xs text-[#848E9C]">
                              {agent.systemSubtitle}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="hidden items-center justify-center rounded-xl border border-dashed border-[#2B3139] bg-[#0B0E11]/60 p-3.5 text-center text-xs text-[#5E6673] lg:flex">
                          Outputs verified suite to Stage 3
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Connector arrow between agents */}
                  {idx < AGENT_BLUEPRINTS.length - 1 && (
                    <div className="hidden justify-center lg:flex">
                      <ArrowDown className="h-4 w-4 text-[#474D57]" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Selected Agent Interactive Guideline Drawer */}
          <div className="mt-6 rounded-xl border border-[#F0B90B]/35 bg-[#0B0E11] p-5">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className="font-mono-num rounded px-2 py-0.5 text-xs font-bold text-[#0B0E11]"
                    style={{ backgroundColor: activeBlueprint.accentHex }}
                  >
                    STAGE 0{activeBlueprint.number}
                  </span>
                  <h4 className="text-base font-bold text-[#EAECEF]">
                    {activeBlueprint.name} — Playbook & Operating Guide
                  </h4>
                </div>
                {activeBlueprint.phaseNote && (
                  <p className="text-xs font-medium text-[#F0B90B]">
                    {activeBlueprint.phaseNote}
                  </p>
                )}
              </div>

              <button
                onClick={() => onJumpToStage(activeBlueprint.stage)}
                className="bn-btn-primary inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs sm:text-sm"
              >
                <span>Open Stage {activeBlueprint.number} Workspace</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid gap-3 md:grid-cols-3">
              {activeBlueprint.guidelineChecklist.map((item, index) => (
                <div
                  key={index}
                  className="flex items-start gap-2.5 rounded-lg border border-[#2B3139] bg-[#181A20] p-3.5"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0ECB81]" />
                  <p className="text-xs leading-relaxed text-[#B7BDC6]">
                    {item}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Bottom Tagline matching diagram */}
          <div className="mt-6 text-center">
            <p className="text-base font-bold tracking-tight text-[#EAECEF] sm:text-lg">
              4 agents. 3 human touchpoints.{" "}
              <span className="text-[#F0B90B]">Story to closed bug.</span>
            </p>
            <p className="mt-1 text-xs text-[#848E9C]">
              Powered by Google Gemini AI • Azure DevOps / Jira • Playwright
              Automation Ready
            </p>
          </div>
        </div>
      </section>

      {/* 4-STEP OPERATIONAL GUIDELINE (BINANCE "GET STARTED" SECTION) */}
      <section className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-[#EAECEF] sm:text-3xl">
            How to Run Your QA Pipeline in 4 Steps
          </h2>
          <p className="mt-1 text-sm text-[#848E9C]">
            Follow this standard operating guide to maximize test coverage and
            defect precision.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: "01",
              icon: <FileSearch className="h-5 w-5 text-[#C084FC]" />,
              title: "Ingest & Clarify Story",
              desc: "Import a Jira/Azure DevOps story or paste acceptance criteria. Gemini generates questions.md so Product resolves edge ambiguities early.",
            },
            {
              step: "02",
              icon: <UserCheck className="h-5 w-5 text-[#0ECB81]" />,
              title: "Generate & Approve Cases",
              desc: "Turn clarified rules into Positive, Negative, Edge, and Security test cases. QA Engineers review and approve each case with 1 click.",
            },
            {
              step: "03",
              icon: <Terminal className="h-5 w-5 text-[#F0B90B]" />,
              title: "Trigger Playwright Agent",
              desc: "Compile approved cases into TypeScript @playwright/test specs and execute dry-run telemetry today—or hook your live CI runner in Phase 2.",
            },
            {
              step: "04",
              icon: <Bug className="h-5 w-5 text-[#F6465D]" />,
              title: "File, Re-Verify & Close",
              desc: "Bug Agent drafts developer-ready tickets with root-cause hypotheses, verifies the resolved PR fix, comments, and closes the bug.",
            },
          ].map((card) => (
            <div
              key={card.step}
              className="bn-card flex flex-col justify-between p-5 transition-colors hover:border-[#474D57]"
            >
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0B0E11] border border-[#2B3139]">
                    {card.icon}
                  </div>
                  <span className="font-mono-num text-2xl font-bold text-[#2B3139]">
                    {card.step}
                  </span>
                </div>
                <h3 className="text-base font-semibold text-[#EAECEF]">
                  {card.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[#848E9C]">
                  {card.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ENTERPRISE CAPABILITIES STRIP + FAQ ACCORDION */}
      <section className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <h2 className="text-2xl font-bold text-[#EAECEF]">
              Built for Modern Engineering Teams
            </h2>
            <p className="text-sm leading-relaxed text-[#848E9C]">
              Institutional-grade precision meets agentic velocity. Keep every
              artifact versioned, auditable, and exportable.
            </p>
            <div className="space-y-3 pt-2">
              {[
                {
                  icon: <ShieldCheck className="h-4 w-4 text-[#0ECB81]" />,
                  title: "Zero-Lock-In API Security",
                  text: "Bring your own Gemini API key via .env.local or browser settings.",
                },
                {
                  icon: <FileCode2 className="h-4 w-4 text-[#F0B90B]" />,
                  title: "Exportable Artifacts",
                  text: "Download questions.md, CSV/JSON test suites, Playwright .spec.ts files, and Jira/ADO bug payloads.",
                },
                {
                  icon: <GitBranch className="h-4 w-4 text-[#38BDF8]" />,
                  title: "Pluggable Playwright Trigger",
                  text: "Designed cleanly for Phase 2 live Playwright runner webhooks & local CLI execution.",
                },
                {
                  icon: <Wrench className="h-4 w-4 text-[#C084FC]" />,
                  title: "Closed-Loop Verification",
                  text: "Full ticket lifecycle from Filed → Resolved by Dev → AI Re-Verified → Closed.",
                },
              ].map((feat) => (
                <div
                  key={feat.title}
                  className="flex items-start gap-3 rounded-lg border border-[#2B3139] bg-[#181A20] p-3.5"
                >
                  <div className="mt-0.5">{feat.icon}</div>
                  <div>
                    <div className="text-sm font-semibold text-[#EAECEF]">
                      {feat.title}
                    </div>
                    <div className="text-xs text-[#848E9C]">{feat.text}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* FAQ Accordion */}
          <div className="lg:col-span-7">
            <div className="bn-card divide-y divide-[#2B3139] overflow-hidden">
              <div className="bg-[#1E2329] px-6 py-4">
                <h3 className="text-base font-semibold text-[#EAECEF]">
                  Frequently Asked Questions
                </h3>
              </div>
              {FAQS.map((faq, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={idx}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left transition-colors hover:bg-[#1E2329]/70"
                    >
                      <span className="text-sm font-medium text-[#EAECEF]">
                        {faq.q}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[#848E9C] transition-transform ${
                          isOpen ? "rotate-180 text-[#F0B90B]" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="bg-[#0B0E11]/50 px-6 pb-4 text-xs leading-relaxed text-[#848E9C]">
                        {faq.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
