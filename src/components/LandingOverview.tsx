"use client";

import { useEffect, useRef } from "react";
import {
  ArrowRight, ArrowUpRight, Bug, ChevronDown, CircleHelp, ClipboardCheck,
  FileSearch, Sparkles, Terminal,
} from "lucide-react";
import { AgentStage } from "@/types/qa";

interface LandingOverviewProps {
  requirement: string;
  onEdit: (text: string) => void;
  onAnalyze: () => void;
  onJumpToStage: (stage: AgentStage) => void;
  onOpenSettings: () => void;
}

const stages = [
  { stage: 1, name: "Requirements", icon: FileSearch, color: "text-violet-300 bg-violet-400/12", detail: "Find gaps and clarify requirements." },
  { stage: 2, name: "Test cases", icon: ClipboardCheck, color: "text-emerald-300 bg-emerald-400/12", detail: "Generate and review test cases." },
  { stage: 3, name: "Playwright", icon: Terminal, color: "text-sky-300 bg-sky-400/12", detail: "Create specs and simulate runs." },
  { stage: 4, name: "Bugs", icon: Bug, color: "text-rose-300 bg-rose-400/12", detail: "Draft reports and track fixes." },
] as const;

// Draw a static mesh at the display's resolution, only when its size changes.
function Wave() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    const observer = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = element;
      const scale = Math.min(window.devicePixelRatio, 2);
      element.width = width * scale;
      element.height = height * scale;
      context.scale(scale, scale);
      context.fillStyle = "#ffc337";
      for (let column = 0; column < width; column += 6) {
        const x = column / width;
        const edge = Math.abs(2 * x - 1);
        if (edge < 0.32) continue;
        for (let row = 0; row < 44; row++) {
          const t = row / 43;
          const y = 0.52 + 0.16 * Math.sin(11 * x + 2 * t) + (t - 0.5) * 0.36;
          context.globalAlpha = (edge - 0.32) * (1 - t * 0.88);
          context.fillRect(column, y * height, 1.6, 1.6);
        }
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full opacity-20 md:opacity-100" />;
}

export function LandingOverview({
  requirement, onEdit, onAnalyze, onJumpToStage, onOpenSettings,
}: LandingOverviewProps) {
  return (
    <>
      <section className="relative bg-[radial-gradient(ellipse_at_top,#28231766,transparent_65%)] px-4 pt-12 pb-12 sm:pt-20 sm:pb-18">
        <Wave />
        <div className="relative mx-auto max-w-[760px] text-center">
          <h1 className="text-[clamp(1.9rem,5vw,3.5rem)] leading-tight font-semibold tracking-[-0.055em]">
            What are we <span className="text-[#ffcb36]">testing?</span>
          </h1>
          <p className="mt-3 text-sm text-[#abb2bc] sm:text-base">Enter a requirement to uncover gaps and generate test cases.</p>
          <form className="mt-8 rounded-2xl border border-[#41454b] bg-[#191c21] p-3.5 text-left shadow-xl focus-within:border-[#ffcb36]/70"
            onSubmit={(event) => {
              event.preventDefault();
              if (requirement.trim()) onAnalyze();
            }}>
            <textarea aria-label="Requirement" placeholder="Type or paste your requirement…"
              value={requirement} onChange={event => onEdit(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              className="block min-h-21 w-full resize-y px-2 py-1.5 text-base outline-none placeholder:text-[#949ca8]" />
            <div className="mt-2 flex items-center justify-between gap-2">
              <button type="button" onClick={() => onJumpToStage(1)} className="flex items-center gap-1.5 px-1 text-xs text-[#b9c0ca] hover:text-white sm:px-2 sm:text-sm">
                <FileSearch size={16} /> Add details
              </button>
              <button disabled={!requirement.trim()} className="flex items-center gap-2 rounded-xl bg-[#ffcb36] px-4 py-3 text-sm font-semibold text-black hover:bg-[#ffda70] disabled:cursor-not-allowed disabled:opacity-80 sm:px-5">
                <Sparkles size={16} /> Analyze
              </button>
            </div>
          </form>
        </div>
      </section>
      <section className="mx-auto max-w-[1120px] px-4 pb-12 sm:px-8">
        <h2 className="mb-4 text-lg font-semibold tracking-tight">QA workflow</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {stages.map(({ stage, name, icon: Icon, color, detail }) => (
            <button key={stage} onClick={() => onJumpToStage(stage)}
              className="group grid grid-cols-[auto_1fr_auto] items-center gap-x-4 rounded-2xl border border-white/10 bg-[#15181d] p-4 text-left transition-colors hover:border-white/25 hover:bg-[#1c2026] sm:p-5 lg:grid-cols-[1fr_auto]">
              <span className={`row-span-2 grid size-10 place-items-center rounded-xl lg:row-span-1 ${color}`}><Icon size={21} /></span>
              <ArrowUpRight size={17} className="col-start-3 row-span-2 text-[#929aa5] group-hover:text-white lg:col-start-2 lg:row-span-1" />
              <span className="col-start-2 row-start-1 font-semibold lg:col-span-2 lg:row-start-2 lg:mt-5">{name}</span>
              <span className="mt-1 text-[13px] leading-5 text-[#a2aab5] lg:col-span-2">{detail}</span>
            </button>
          ))}
        </div>
        <details className="mt-7 border-t border-white/10 text-sm leading-6 text-[#aab1bc]">
          <summary className="flex cursor-pointer items-center gap-2 py-5 hover:text-white">
            <CircleHelp size={16} /> How to use QA.AI <ChevronDown size={16} className="ml-auto" />
          </summary>
          <div className="max-w-3xl space-y-3">
            <p>Choose Add details to add acceptance criteria. Answer the product questions, approve the clarifications, then review the generated cases. Only approved cases go into the Playwright spec.</p>
            <p>Demo mode uses sample responses. Add an AI API key to generate content from your requirement. Playwright results are simulated, even when a webhook dispatches a run.</p>
            <p>Bug reports and review decisions stay in this tab until you reload. Copy reports to keep them.</p>
            <button onClick={onOpenSettings} className="flex items-center gap-2 text-[#ffcb36]">Open settings <ArrowRight size={15} /></button>
          </div>
        </details>
      </section>
    </>
  );
}
