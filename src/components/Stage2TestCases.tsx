"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCheck,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  MessageSquareWarning,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import {
  RequirementsAnalysisResult,
  TestCase,
  TestCaseCategory,
  TestCaseReviewStatus,
  UserStory,
} from "@/types/qa";

interface Stage2TestCasesProps {
  story: UserStory;
  analysis: RequirementsAnalysisResult | null;
  testCases: TestCase[];
  testCasesMeta: { mode: "gemini" | "demo"; modelUsed: string } | null;
  isGenerating: boolean;
  error: string | null;
  onGenerateTestCases: (categories: TestCaseCategory[]) => void;
  onUpdateStatus: (id: string, status: TestCaseReviewStatus) => void;
  onApproveAll: () => void;
  onProceedToPlaywright: () => void;
}

const ALL_CATEGORIES: TestCaseCategory[] = [
  "Positive",
  "Negative",
  "Edge",
  "Security",
];

export function Stage2TestCases({
  story,
  analysis,
  testCases,
  testCasesMeta,
  isGenerating,
  error,
  onGenerateTestCases,
  onUpdateStatus,
  onApproveAll,
  onProceedToPlaywright,
}: Stage2TestCasesProps) {
  const [selectedCategories, setSelectedCategories] =
    useState<TestCaseCategory[]>(ALL_CATEGORIES);
  const [filterCategory, setFilterCategory] = useState<
    TestCaseCategory | "All"
  >("All");

  const toggleCategory = (cat: TestCaseCategory) => {
    setSelectedCategories((prev) =>
      prev.includes(cat)
        ? prev.length > 1
          ? prev.filter((c) => c !== cat)
          : prev
        : [...prev, cat]
    );
  };

  const approvedCount = testCases.filter((tc) => tc.status === "Approved").length;
  const answeredClarifications =
    analysis?.questions.filter((q) => q.answer.trim().length > 0).length || 0;

  const filteredCases =
    filterCategory === "All"
      ? testCases
      : testCases.filter((tc) => tc.category === filterCategory);

  const handleExportCsv = () => {
    const header = [
      "ID",
      "Title",
      "Category",
      "Priority",
      "Status",
      "Preconditions",
      "Steps",
      "TestData",
      "ExpectedResult",
    ];
    const rows = testCases.map((tc) =>
      [
        tc.id,
        tc.title,
        tc.category,
        tc.priority,
        tc.status,
        tc.preconditions,
        tc.steps.join(" | "),
        tc.testData,
        tc.expectedResult,
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(",")
    );
    const csv = [header.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${story.id.toLowerCase()}-test-cases.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const categoryBadgeStyle = (cat: TestCaseCategory) => {
    switch (cat) {
      case "Positive":
        return "bg-[#0ECB81]/15 text-[#0ECB81]";
      case "Negative":
        return "bg-[#F6465D]/15 text-[#F6465D]";
      case "Edge":
        return "bg-[#F0B90B]/15 text-[#F0B90B]";
      case "Security":
        return "bg-[#A855F7]/15 text-[#C084FC]";
    }
  };

  return (
    <div className="space-y-6">
      {/* TOP CONTROL BAR */}
      <div className="bn-card border-l-4 border-l-[#0ECB81] p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-[#0ECB81]/15 px-2 py-0.5 text-[11px] font-semibold text-[#0ECB81]">
                AGENT 02 • TEST CASE WRITER
              </span>
              <span className="font-mono-num text-xs text-[#848E9C]">
                {story.id} — {story.title}
              </span>
            </div>
            <p className="text-xs text-[#848E9C]">
              Context loaded:{" "}
              <strong className="text-[#EAECEF]">
                {story.acceptanceCriteria.length} Acceptance Criteria
              </strong>{" "}
              +{" "}
              <strong className="text-[#0ECB81]">
                {answeredClarifications} Product Team Clarifications
              </strong>{" "}
              from <code className="text-[#C084FC]">questions.md</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Coverage Toggles */}
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#2B3139] bg-[#0B0E11] p-1">
              {ALL_CATEGORIES.map((cat) => {
                const active = selectedCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? "bg-[#2B3139] text-[#EAECEF]"
                        : "text-[#5E6673] hover:text-[#848E9C]"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onGenerateTestCases(selectedCategories)}
              disabled={isGenerating}
              className="bn-btn-primary flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Writing Test Cases...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>
                    {testCases.length > 0
                      ? "Regenerate with Gemini"
                      : "Generate Test Cases with Gemini"}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-[#F6465D]/40 bg-[#F6465D]/10 px-3.5 py-2.5 text-xs text-[#F6465D]">
            {error}
          </div>
        )}
      </div>

      {/* EMPTY STATE OR QA REVIEW WORKSPACE */}
      {testCases.length === 0 ? (
        <div className="bn-card flex min-h-[360px] flex-col items-center justify-center p-10 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#0ECB81]/30 bg-[#0ECB81]/10 text-[#0ECB81]">
            <FileSpreadsheet className="h-7 w-7" />
          </div>
          <h3 className="text-lg font-bold text-[#EAECEF]">
            Ready to Generate Positive, Negative & Edge Test Cases
          </h3>
          <p className="mt-2 max-w-md text-xs leading-relaxed text-[#848E9C]">
            Click{" "}
            <strong className="text-[#F0B90B]">
              Generate Test Cases with Gemini
            </strong>{" "}
            above. The Test Case Writer Agent will produce automation-ready test
            scenarios for QA Engineer review.
          </p>
        </div>
      ) : (
        <div className="bn-card overflow-hidden">
          {/* HUMAN TOUCHPOINT #2: QA ENGINEER HEADER */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2B3139] bg-[#1E2329] px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0ECB81]/15 text-[#0ECB81]">
                <UserCheck className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[#EAECEF]">
                    Human Touchpoint 2: QA Engineer Review
                  </span>
                  {testCasesMeta && (
                    <span className="font-mono-num rounded bg-[#0B0E11] px-2 py-0.5 text-[10px] text-[#848E9C]">
                      {testCasesMeta.mode === "gemini"
                        ? `Gemini • ${testCasesMeta.modelUsed}`
                        : testCasesMeta.modelUsed}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#848E9C]">
                  Approve test cases to unlock Stage 3 Playwright Automation
                  Agent ({approvedCount}/{testCases.length} approved)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Filter Tabs */}
              <div className="flex rounded-md border border-[#2B3139] bg-[#0B0E11] p-0.5 text-xs">
                {(["All", ...ALL_CATEGORIES] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFilterCategory(cat)}
                    className={`rounded px-2.5 py-1 transition-colors ${
                      filterCategory === cat
                        ? "bg-[#2B3139] font-semibold text-[#F0B90B]"
                        : "text-[#848E9C] hover:text-[#EAECEF]"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={onApproveAll}
                className="bn-btn-secondary flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs text-[#0ECB81]"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Approve All</span>
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="bn-btn-secondary flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          {/* TEST CASES LIST */}
          <div className="divide-y divide-[#2B3139]">
            {filteredCases.map((tc) => (
              <div
                key={tc.id}
                className={`p-5 transition-colors ${
                  tc.status === "Approved"
                    ? "bg-[#0ECB81]/[0.03]"
                    : tc.status === "Rejected"
                    ? "opacity-60"
                    : "hover:bg-[#1E2329]/40"
                }`}
              >
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                  <div className="flex-1 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num rounded bg-[#0B0E11] border border-[#2B3139] px-2 py-0.5 text-xs font-bold text-[#F0B90B]">
                        {tc.id}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${categoryBadgeStyle(
                          tc.category
                        )}`}
                      >
                        {tc.category}
                      </span>
                      <span className="font-mono-num rounded bg-[#2B3139] px-2 py-0.5 text-[10px] font-semibold text-[#EAECEF]">
                        {tc.priority}
                      </span>
                      <h4 className="text-sm font-semibold text-[#EAECEF]">
                        {tc.title}
                      </h4>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="rounded-lg border border-[#2B3139] bg-[#0B0E11] p-3">
                        <div className="mb-1.5 text-[10px] font-bold tracking-wider text-[#848E9C] uppercase">
                          Execution Steps
                        </div>
                        <ol className="space-y-1 text-xs text-[#B7BDC6]">
                          {tc.steps.map((step, i) => (
                            <li key={i} className="flex gap-2">
                              <span className="font-mono-num text-[#5E6673]">
                                {i + 1}.
                              </span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ol>
                      </div>

                      <div className="space-y-2.5 rounded-lg border border-[#2B3139] bg-[#0B0E11] p-3 text-xs">
                        <div>
                          <span className="text-[10px] font-bold tracking-wider text-[#848E9C] uppercase">
                            Preconditions:
                          </span>
                          <p className="mt-0.5 text-[#B7BDC6]">
                            {tc.preconditions}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold tracking-wider text-[#848E9C] uppercase">
                            Test Data:
                          </span>
                          <p className="font-mono-num mt-0.5 text-[#F0B90B]">
                            {tc.testData}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold tracking-wider text-[#0ECB81] uppercase">
                            Expected Result:
                          </span>
                          <p className="mt-0.5 text-[#EAECEF]">
                            {tc.expectedResult}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* QA Engineer Approval Buttons */}
                  <div className="flex shrink-0 flex-row items-center gap-2 lg:flex-col lg:items-end">
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                        tc.status === "Approved"
                          ? "bg-[#0ECB81]/15 text-[#0ECB81]"
                          : tc.status === "Changes Requested"
                          ? "bg-[#F0B90B]/15 text-[#F0B90B]"
                          : tc.status === "Rejected"
                          ? "bg-[#F6465D]/15 text-[#F6465D]"
                          : "bg-[#2B3139] text-[#848E9C]"
                      }`}
                    >
                      {tc.status}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateStatus(tc.id, "Approved")}
                        className={`flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          tc.status === "Approved"
                            ? "border-[#0ECB81] bg-[#0ECB81] text-[#0B0E11]"
                            : "border-[#2B3139] bg-[#0B0E11] text-[#0ECB81] hover:border-[#0ECB81]"
                        }`}
                        title="Approve test case"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Approve</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onUpdateStatus(tc.id, "Changes Requested")
                        }
                        className="rounded-md border border-[#2B3139] bg-[#0B0E11] p-1.5 text-[#F0B90B] hover:border-[#F0B90B]"
                        title="Request changes"
                      >
                        <MessageSquareWarning className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onUpdateStatus(tc.id, "Rejected")}
                        className="rounded-md border border-[#2B3139] bg-[#0B0E11] p-1.5 text-[#F6465D] hover:border-[#F6465D]"
                        title="Reject test case"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* BOTTOM HANDOFF FOOTER */}
          <div className="flex flex-col items-center justify-between gap-3 border-t border-[#2B3139] bg-[#14171C] px-5 py-4 sm:flex-row">
            <div className="flex items-center gap-2 text-xs">
              <CheckCircle2
                className={`h-4 w-4 ${
                  approvedCount > 0 ? "text-[#0ECB81]" : "text-[#5E6673]"
                }`}
              />
              <span className="text-[#B7BDC6]">
                <strong className="font-mono-num text-[#EAECEF]">
                  {approvedCount}
                </strong>{" "}
                of{" "}
                <strong className="font-mono-num text-[#EAECEF]">
                  {testCases.length}
                </strong>{" "}
                test cases approved for Playwright automation
              </span>
            </div>

            <button
              type="button"
              onClick={onProceedToPlaywright}
              disabled={approvedCount === 0}
              className="bn-btn-primary flex items-center gap-2 rounded-lg px-5 py-2.5 text-xs sm:text-sm"
            >
              <span>Send Approved Cases to Playwright Agent</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
