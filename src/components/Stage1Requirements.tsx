"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileText,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Users,
  Wand2,
} from "lucide-react";
import {
  RequirementsAnalysisResult,
  TrackerProvider,
  UserStory,
} from "@/types/qa";

interface Stage1RequirementsProps {
  story: UserStory;
  sampleStories: UserStory[];
  onStoryChange: (story: UserStory) => void;
  analysis: RequirementsAnalysisResult | null;
  isAnalyzing: boolean;
  error: string | null;
  onRunAnalysis: () => void;
  onUpdateAnswer: (questionId: string, answer: string) => void;
  onAutoFillAnswers: () => void;
  onApproveClarifications: () => void;
}

export function Stage1Requirements({
  story,
  sampleStories,
  onStoryChange,
  analysis,
  isAnalyzing,
  error,
  onRunAnalysis,
  onUpdateAnswer,
  onAutoFillAnswers,
  onApproveClarifications,
}: Stage1RequirementsProps) {
  const [viewMode, setViewMode] = useState<"interactive" | "markdown">(
    "interactive"
  );
  const [newCriterion, setNewCriterion] = useState("");
  const [copiedMd, setCopiedMd] = useState(false);

  const handleAddCriterion = () => {
    if (!newCriterion.trim()) return;
    onStoryChange({
      ...story,
      acceptanceCriteria: [...story.acceptanceCriteria, newCriterion.trim()],
    });
    setNewCriterion("");
  };

  const handleRemoveCriterion = (idx: number) => {
    onStoryChange({
      ...story,
      acceptanceCriteria: story.acceptanceCriteria.filter((_, i) => i !== idx),
    });
  };

  const buildLiveMarkdown = (): string => {
    if (!analysis) return "";
    const lines = [
      `# questions.md — ${story.id}: ${story.title}`,
      ``,
      `- **Tracker:** ${story.tracker} | **Priority:** ${story.priority}`,
      `- **Readiness Score:** ${analysis.readinessScore}/100`,
      `- **Engine:** ${analysis.modelUsed}`,
      ``,
      `## Summary`,
      analysis.summary,
      ``,
      `## Detected Findings`,
      ...analysis.findings.map(
        (f) => `- **[${f.severity} • ${f.category}] ${f.title}**: ${f.description}`
      ),
      ``,
      `## Product Team Clarifications`,
      ...analysis.questions.flatMap((q, i) => [
        `### ${i + 1}. [${q.category}] ${q.question}`,
        `- **Target Owner:** ${q.targetRole}`,
        `- **Answer:** ${q.answer.trim() ? q.answer.trim() : "_Pending response_"}`,
        ``,
      ]),
    ];
    return lines.join("\n");
  };

  const handleCopyMarkdown = () => {
    navigator.clipboard.writeText(buildLiveMarkdown());
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 1800);
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([buildLiveMarkdown()], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${story.id.toLowerCase()}-questions.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const answeredCount =
    analysis?.questions.filter((q) => q.answer.trim().length > 0).length || 0;
  const totalQuestions = analysis?.questions.length || 0;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* LEFT PANEL: USER STORY INPUT (AZURE DEVOPS / JIRA) */}
      <div className="space-y-4 lg:col-span-5">
        <div className="bn-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#2B3139] bg-[#1E2329] px-5 py-3.5">
            <div>
              <div className="text-[10px] font-bold tracking-wider text-[#38BDF8] uppercase">
                AZURE DEVOPS / JIRA SOURCE
              </div>
              <h3 className="text-sm font-semibold text-[#EAECEF]">
                User Story & Acceptance Criteria
              </h3>
            </div>
            <select
              value={story.tracker}
              onChange={(e) =>
                onStoryChange({
                  ...story,
                  tracker: e.target.value as TrackerProvider,
                })
              }
              className="bn-input px-2.5 py-1 text-xs font-medium"
            >
              <option value="Jira">Jira</option>
              <option value="Azure DevOps">Azure DevOps</option>
            </select>
          </div>

          <div className="space-y-4 p-5">
            {/* Preset Quick Switcher */}
            <div>
              <label className="mb-1.5 block text-[11px] font-medium text-[#848E9C]">
                Load Sample Story Preset
              </label>
              <div className="flex flex-wrap gap-1.5">
                {sampleStories.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onStoryChange(s)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      story.id === s.id
                        ? "border-[#F0B90B] bg-[#F0B90B]/15 text-[#F0B90B]"
                        : "border-[#2B3139] bg-[#0B0E11] text-[#B7BDC6] hover:border-[#474D57]"
                    }`}
                  >
                    <span className="font-mono-num">{s.id}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-xs text-[#848E9C]">
                  Story ID
                </label>
                <input
                  type="text"
                  value={story.id}
                  onChange={(e) =>
                    onStoryChange({ ...story, id: e.target.value })
                  }
                  className="bn-input font-mono-num w-full px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#848E9C]">
                  Priority
                </label>
                <select
                  value={story.priority}
                  onChange={(e) =>
                    onStoryChange({
                      ...story,
                      priority: e.target.value as "P0" | "P1" | "P2",
                    })
                  }
                  className="bn-input w-full px-3 py-2 text-xs"
                >
                  <option value="P0">P0 • Critical</option>
                  <option value="P1">P1 • High</option>
                  <option value="P2">P2 • Normal</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#848E9C]">
                  Sprint
                </label>
                <input
                  type="text"
                  value={story.sprint}
                  onChange={(e) =>
                    onStoryChange({ ...story, sprint: e.target.value })
                  }
                  className="bn-input w-full px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#848E9C]">
                Story Title
              </label>
              <input
                type="text"
                value={story.title}
                onChange={(e) =>
                  onStoryChange({ ...story, title: e.target.value })
                }
                placeholder="Enter user story title..."
                className="bn-input w-full px-3 py-2 text-sm font-medium"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#848E9C]">
                Description
              </label>
              <textarea
                rows={3}
                value={story.description}
                onChange={(e) =>
                  onStoryChange({ ...story, description: e.target.value })
                }
                placeholder="As a user, I want..."
                className="bn-input w-full px-3 py-2 text-xs leading-relaxed"
              />
            </div>

            {/* Acceptance Criteria */}
            <div>
              <label className="mb-1.5 block text-xs text-[#848E9C]">
                Acceptance Criteria ({story.acceptanceCriteria.length})
              </label>
              <div className="space-y-2">
                {story.acceptanceCriteria.map((ac, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 rounded-lg border border-[#2B3139] bg-[#0B0E11] px-3 py-2 text-xs"
                  >
                    <span className="font-mono-num mt-0.5 text-[#F0B90B]">
                      {idx + 1}.
                    </span>
                    <span className="flex-1 text-[#EAECEF]">{ac}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveCriterion(idx)}
                      className="text-[#5E6673] hover:text-[#F6465D]"
                      title="Remove criterion"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={newCriterion}
                  onChange={(e) => setNewCriterion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCriterion();
                    }
                  }}
                  placeholder="Add an acceptance criterion..."
                  className="bn-input flex-1 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddCriterion}
                  className="bn-btn-secondary flex items-center gap-1 rounded-lg px-3 py-2 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#848E9C]">
                Technical Context & Constraints
              </label>
              <textarea
                rows={2}
                value={story.technicalContext}
                onChange={(e) =>
                  onStoryChange({ ...story, technicalContext: e.target.value })
                }
                placeholder="APIs, precision limits, browser targets..."
                className="bn-input w-full px-3 py-2 text-xs"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-[#F6465D]/40 bg-[#F6465D]/10 px-3.5 py-2.5 text-xs text-[#F6465D]">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={onRunAnalysis}
              disabled={isAnalyzing || !story.title.trim()}
              className="bn-btn-primary flex w-full items-center justify-center gap-2 rounded-lg py-3 text-sm"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Gemini Analyzing Requirements...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Run Requirements Analysis Agent</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* RIGHT PANEL: GEMINI FINDINGS + HUMAN TOUCHPOINT #1 (PRODUCT TEAM questions.md) */}
      <div className="space-y-6 lg:col-span-7">
        {!analysis ? (
          <div className="bn-card flex min-h-[460px] flex-col items-center justify-center p-10 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#A855F7]/30 bg-[#A855F7]/10 text-[#C084FC]">
              <FileText className="h-7 w-7" />
            </div>
            <h3 className="text-lg font-bold text-[#EAECEF]">
              Stage 1: Requirements Analysis Agent Ready
            </h3>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-[#848E9C]">
              Review your User Story on the left and click{" "}
              <strong className="text-[#F0B90B]">
                Run Requirements Analysis Agent
              </strong>
              . Gemini AI will inspect for gaps, ambiguities, and contradictions
              and generate <code className="text-[#C084FC]">questions.md</code>{" "}
              for the Product Team.
            </p>
          </div>
        ) : (
          <>
            {/* Score & Summary Header Card */}
            <div className="bn-card border-l-4 border-l-[#A855F7] p-5">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-[#A855F7]/15 px-2 py-0.5 text-[11px] font-semibold text-[#C084FC]">
                      AGENT 01 OUTPUT
                    </span>
                    <span className="font-mono-num rounded bg-[#0B0E11] px-2 py-0.5 text-[11px] text-[#848E9C]">
                      {analysis.mode === "gemini"
                        ? `Gemini • ${analysis.modelUsed}`
                        : analysis.modelUsed}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-[#EAECEF]">
                    {analysis.summary}
                  </p>
                </div>

                {/* Readiness Score Badge */}
                <div className="flex shrink-0 items-center gap-3 rounded-xl border border-[#2B3139] bg-[#0B0E11] px-4 py-3">
                  <div>
                    <div className="text-[10px] font-semibold tracking-wider text-[#848E9C] uppercase">
                      Readiness
                    </div>
                    <div
                      className={`font-mono-num text-2xl font-bold ${
                        analysis.readinessScore >= 80
                          ? "text-[#0ECB81]"
                          : analysis.readinessScore >= 60
                          ? "text-[#F0B90B]"
                          : "text-[#F6465D]"
                      }`}
                    >
                      {analysis.productApproved
                        ? Math.min(98, analysis.readinessScore + 30)
                        : analysis.readinessScore}
                      %
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Findings Grid */}
            <div className="bn-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#2B3139] bg-[#1E2329] px-5 py-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#EAECEF]">
                  <AlertTriangle className="h-4 w-4 text-[#F0B90B]" />
                  <span>
                    Detected Gaps, Ambiguities & Contradictions (
                    {analysis.findings.length})
                  </span>
                </div>
              </div>
              <div className="divide-y divide-[#2B3139]">
                {analysis.findings.map((finding) => {
                  const sevStyle =
                    finding.severity === "Critical"
                      ? "bg-[#F6465D]/15 text-[#F6465D]"
                      : finding.severity === "High"
                      ? "bg-[#F0B90B]/15 text-[#F0B90B]"
                      : "bg-[#38BDF8]/15 text-[#38BDF8]";
                  return (
                    <div key={finding.id} className="space-y-1.5 p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num text-xs font-bold text-[#848E9C]">
                          {finding.id}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${sevStyle}`}
                        >
                          {finding.severity}
                        </span>
                        <span className="rounded bg-[#2B3139] px-2 py-0.5 text-[10px] font-semibold text-[#EAECEF]">
                          {finding.category}
                        </span>
                        <h4 className="text-sm font-semibold text-[#EAECEF]">
                          {finding.title}
                        </h4>
                      </div>
                      <p className="text-xs leading-relaxed text-[#B7BDC6]">
                        {finding.description}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px]">
                        <span className="text-[#848E9C]">
                          <strong className="text-[#EAECEF]">
                            Recommendation:
                          </strong>{" "}
                          {finding.recommendation}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* HUMAN TOUCHPOINT #1: PRODUCT TEAM ANSWERS questions.md */}
            <div className="bn-card overflow-hidden border-dashed border-[#A855F7]/50">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2B3139] bg-[#1E2329] px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#A855F7]/15 text-[#C084FC]">
                    <Users className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#EAECEF]">
                        Human Touchpoint 1: Product Team
                      </span>
                      <span className="font-mono-num rounded bg-[#A855F7]/15 px-2 py-0.5 text-[10px] font-semibold text-[#C084FC]">
                        questions.md
                      </span>
                    </div>
                    <p className="text-[11px] text-[#848E9C]">
                      Answered {answeredCount} of {totalQuestions} clarifying
                      questions
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onAutoFillAnswers}
                    className="bn-btn-secondary flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-[#F0B90B]"
                    title="Populate realistic Product Team answers for rapid testing"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    <span>Auto-Fill Answers</span>
                  </button>

                  <div className="flex rounded-md border border-[#2B3139] bg-[#0B0E11] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setViewMode("interactive")}
                      className={`rounded px-2.5 py-1 ${
                        viewMode === "interactive"
                          ? "bg-[#2B3139] font-semibold text-[#EAECEF]"
                          : "text-[#848E9C]"
                      }`}
                    >
                      Form
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("markdown")}
                      className={`flex items-center gap-1 rounded px-2.5 py-1 ${
                        viewMode === "markdown"
                          ? "bg-[#2B3139] font-semibold text-[#EAECEF]"
                          : "text-[#848E9C]"
                      }`}
                    >
                      <Code2 className="h-3 w-3" />
                      .md
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyMarkdown}
                    className="bn-btn-secondary rounded-md p-1.5"
                    title="Copy questions.md"
                  >
                    {copiedMd ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#0ECB81]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadMarkdown}
                    className="bn-btn-secondary rounded-md p-1.5"
                    title="Download questions.md"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="p-5">
                {viewMode === "markdown" ? (
                  <pre className="font-mono-num max-h-[380px] overflow-auto rounded-lg border border-[#2B3139] bg-[#0B0E11] p-4 text-xs leading-relaxed text-[#B7BDC6]">
                    {buildLiveMarkdown()}
                  </pre>
                ) : (
                  <div className="space-y-4">
                    {analysis.questions.map((q) => (
                      <div
                        key={q.id}
                        className="rounded-lg border border-[#2B3139] bg-[#0B0E11] p-4"
                      >
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num text-xs font-bold text-[#C084FC]">
                              {q.id}
                            </span>
                            <span className="rounded bg-[#1E2329] px-2 py-0.5 text-[10px] font-medium text-[#848E9C]">
                              {q.category} • Owner: {q.targetRole}
                            </span>
                          </div>
                          {q.suggestedAnswer && !q.answer.trim() && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateAnswer(q.id, q.suggestedAnswer || "")
                              }
                              className="text-[11px] font-medium text-[#F0B90B] hover:underline"
                            >
                              Insert Sample Answer
                            </button>
                          )}
                        </div>
                        <p className="mb-2.5 text-xs font-medium text-[#EAECEF]">
                          {q.question}
                        </p>
                        <textarea
                          rows={2}
                          value={q.answer}
                          onChange={(e) => onUpdateAnswer(q.id, e.target.value)}
                          placeholder="Product Team response..."
                          className="bn-input w-full px-3 py-2 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-5 flex flex-col items-center justify-between gap-3 border-t border-[#2B3139] pt-4 sm:flex-row">
                  <div className="text-xs text-[#848E9C]">
                    {analysis.productApproved ? (
                      <span className="flex items-center gap-1.5 font-medium text-[#0ECB81]">
                        <CheckCircle2 className="h-4 w-4" />
                        Clarifications locked & ready for Test Case Writer Agent
                      </span>
                    ) : (
                      "Answer the questions above (or click Auto-Fill) to hand off clarified requirements."
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onApproveClarifications}
                    className="bn-btn-primary flex items-center gap-2 rounded-lg px-5 py-2.5 text-xs sm:text-sm"
                  >
                    <span>Confirm Clarifications & Go to Stage 2</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
