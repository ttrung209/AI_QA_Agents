"use client";

import { CheckCircle2, Circle, ArrowRight, ExternalLink } from "lucide-react";

const completed = [
  "Requirement → clarification → test case → QA approval",
  "Playwright tests chạy thật trên GitHub Actions",
  "Desktop/mobile jobs chạy song song trên staging",
  "Case report, trace artifact và CI link theo từng case",
  "Bug draft từ assertion, expected result và trace evidence",
];

const nextSteps = [
  ["Generated spec execution", "Cho spec vừa sinh từ approved case chạy thật trong CI"],
  ["Persistence", "Lưu project, requirement version, approval, run, trace, bug và retest"],
  ["Evals", "Xây golden dataset 30–50 requirement, rubric, baseline và regression score"],
  ["Agent QA", "Đánh giá tool selection, arguments, retries, side effects và escalation"],
  ["Security and MCP", "Test prompt injection, PII, excessive agency, permissions và audit log"],
];

export function ProgressRoadmap() {
  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <section className="bn-card overflow-hidden p-6 sm:p-8">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#ffcb36]">Reference page</p>
          <h1 className="mt-2 text-2xl font-bold text-[#EAECEF] sm:text-3xl">QA.AI Progress & Roadmap</h1>
          <p className="mt-3 text-sm leading-6 text-[#b6bec9]">
            Trang theo dõi cách QA.AI chuyển từ AI-assisted QA automation MVP thành AI-native QA platform.
          </p>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-[#0b0e11] p-4"><div className="text-2xl font-bold text-[#0ECB81]">75–85%</div><div className="text-xs text-[#848E9C]">0–30 ngày</div></div>
          <div className="rounded-xl bg-[#0b0e11] p-4"><div className="text-2xl font-bold text-[#ffcb36]">35–45%</div><div className="text-xs text-[#848E9C]">31–90 ngày</div></div>
          <div className="rounded-xl bg-[#0b0e11] p-4"><div className="text-2xl font-bold text-[#848E9C]">Next</div><div className="text-xs text-[#848E9C]">Evals, persistence, security</div></div>
        </div>
      </section>

      <section className="bn-card p-6">
        <h2 className="text-lg font-semibold text-[#EAECEF]">What we have done</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {completed.map((item) => <div key={item} className="flex gap-3 rounded-lg bg-[#0b0e11] p-3 text-sm text-[#cbd2da]"><CheckCircle2 className="mt-0.5 shrink-0 text-[#0ECB81]" size={17} />{item}</div>)}
        </div>
        <div className="mt-5 rounded-lg border border-[#0ECB81]/20 bg-[#0ECB81]/5 p-4 text-sm text-[#cbd2da]">
          <strong className="text-[#0ECB81]">Current MVP flow</strong>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#EAECEF]">
            {["Requirement", "Approved case", "GitHub Actions", "Result + trace", "Bug draft"].map((item, i) => <span key={item} className="flex items-center gap-2">{item}{i < 4 && <ArrowRight size={13} className="text-[#848E9C]" />}</span>)}
          </div>
        </div>
      </section>

      <section className="bn-card p-6">
        <h2 className="text-lg font-semibold text-[#EAECEF]">What needs to be done</h2>
        <div className="mt-4 space-y-3">
          {nextSteps.map(([title, detail], index) => <div key={title} className="flex gap-3 rounded-lg border border-white/10 p-4"><Circle className="mt-0.5 shrink-0 text-[#ffcb36]" size={17} /><div><div className="text-sm font-semibold text-[#EAECEF]">{index + 1}. {title}</div><div className="mt-1 text-sm text-[#9ba5b1]">{detail}</div></div></div>)}
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-4">
        {[
          ["0–30 days", "Nền móng", "Hoàn thiện risk matrix, test strategy, metrics và persistence."],
          ["31–90 days", "Ship PoC", "Chạy generated spec, mapping theo project/case ID và eval dataset."],
          ["3–6 months", "Production quality", "Trace grading, red-team, PII, approval gate và dashboard."],
          ["6–12 months", "Platform leadership", "MCP, specialist agents, governance và release decisions."],
        ].map(([period, title, detail]) => <div key={period} className="bn-card p-5"><div className="text-xs font-semibold uppercase tracking-wide text-[#ffcb36]">{period}</div><h3 className="mt-2 font-semibold text-[#EAECEF]">{title}</h3><p className="mt-2 text-sm leading-6 text-[#9ba5b1]">{detail}</p></div>)}
      </section>

      <section className="bn-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div><h2 className="font-semibold text-[#EAECEF]">Detailed reference</h2><p className="mt-1 text-sm text-[#9ba5b1]">Mở guide đầy đủ về năng lực Senior QA, AI và lộ trình 12 tháng.</p></div>
        <a href="file:///Users/trungle/Documents/Codex/2026-12-16/nghien-cuu-bai-viet-nay-ap/outputs/sr-qa-ai-native-guide.html" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-[#ffcb36] px-4 py-2 text-sm font-semibold text-[#0b0e11]">Open guide <ExternalLink size={15} /></a>
      </section>
    </div>
  );
}
