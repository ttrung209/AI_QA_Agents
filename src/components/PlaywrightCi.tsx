"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Download, ExternalLink, Loader2, Play } from "lucide-react";

interface RunState {
  id: number;
  url: string;
  status: string;
  conclusion?: string | null;
  jobs?: Array<{
    name: string;
    status: string;
    conclusion: string | null;
    testStatus?: string;
    testConclusion?: string | null;
  }>;
  traces?: Array<{ name: string; url: string }>;
}

function label(status: string, conclusion?: string | null) {
  if (status !== "completed") return status === "in_progress" ? "Running" : "Queued";
  if (conclusion === "success") return "Passed";
  if (conclusion === "failure") return "Failed";
  return (conclusion || "completed").replaceAll("_", " ");
}

export function PlaywrightCi() {
  const [token, setToken] = useState("");
  const [run, setRun] = useState<RunState | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const runId = run?.id;
  const finished = run?.status === "completed";

  useEffect(() => {
    if (!runId || finished) return;

    const controller = new AbortController();
    let timer: number;
    async function poll() {
      try {
        const res = await fetch(`/api/playwright-ci?id=${runId}`, {
          headers: { Authorization: `Bearer ${token.trim()}` },
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not read the run.");
        if (controller.signal.aborted) return;
        setRun(data);
        setError("");
        if (data.status !== "completed") timer = window.setTimeout(poll, 5000);
      } catch (failure) {
        if (!controller.signal.aborted) {
          setError(failure instanceof Error ? failure.message : "Could not read the run.");
        }
      }
    }
    void poll();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [runId, finished, refresh, token]);

  async function startRun(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (starting || (run && !finished)) return;
    setStarting(true);
    setError("");
    try {
      const res = await fetch("/api/playwright-ci", {
        method: "POST",
        headers: { Authorization: `Bearer ${token.trim()}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start the run.");
      setRun({ ...data, status: "queued" });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not start the run.");
    } finally {
      setStarting(false);
    }
  }

  return (
    <section className="bn-card space-y-4 p-4 sm:p-6" aria-labelledby="ci-heading">
      <div>
        <h2 id="ci-heading" className="text-lg font-semibold">Run Playwright on GitHub Actions</h2>
        <p className="mt-1 text-sm text-[#b6bec9]">
          Run the checked-in QA Agent smoke suite in Chromium at desktop and mobile sizes.
        </p>
      </div>
      <form onSubmit={startRun} className="flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-[1_1_240px] text-sm">
          GitHub access token
          <input type="password" autoComplete="off" spellCheck={false} required value={token}
            disabled={starting || Boolean(run && !finished && !error)}
            onChange={(event) => setToken(event.target.value)}
            className="bn-input mt-1.5 block w-full rounded-lg px-3 py-2" />
        </label>
        <button type="submit" disabled={starting || !token.trim() || Boolean(run && !finished)}
          className="bn-btn-primary inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm">
          {starting ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
          {starting ? "Starting…" : "Run Playwright"}
        </button>
      </form>
      <p className="text-xs text-[#aab2bd]">
        Use a fine-grained token for <strong>AI_QA_Agents</strong> with <strong>Actions: Read and write</strong>.
        The token is kept in this tab while the page is open.{" "}
        <a className="inline-flex items-center gap-1 text-[#ffcb36] underline"
          href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">
          Create token <ArrowUpRight size={13} />
        </a>
      </p>
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-[#f6465d]/10 p-3 text-sm text-[#ffacb7]">
          {error}
          {run && !finished && (
            <>
              <button type="button" className="underline" onClick={() => setRefresh((value) => value + 1)}>Retry status</button>
              <button type="button" className="underline" onClick={() => { setRun(null); setError(""); }}>Dismiss run</button>
            </>
          )}
        </div>
      )}
      {run && (
        <div className="space-y-3 border-t border-white/10 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <strong role="status">{label(run.status, run.conclusion)} · Run #{run.id}</strong>
            <a href={run.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#ffcb36] underline">
              Open in GitHub <ExternalLink size={14} />
            </a>
          </div>
          {run.jobs?.map((job) => (
            <div key={job.name} className="flex justify-between gap-3 rounded-lg bg-white/5 px-3 py-2 text-sm">
              <span className="capitalize">{job.name}</span>
              <span>{job.testConclusion === "success" || job.testConclusion === "failure"
                ? label("completed", job.testConclusion)
                : job.status === "completed" ? `Tests did not finish (${label(job.status, job.conclusion)})`
                : label(job.testStatus || job.status)}</span>
            </div>
          ))}
          {run.traces?.map((trace) => (
            <a key={trace.url} href={trace.url} target="_blank" rel="noreferrer"
              className="mr-4 inline-flex items-center gap-2 text-sm text-[#ffcb36] underline">
              <Download size={15} /> Trace · {trace.name.replace("playwright-", "")}
            </a>
          ))}
          {finished && (
            <p className="text-xs text-[#aab2bd]">
              {run.traces?.length ? "Sign in to GitHub to download the bundle, then open its trace.zip in Playwright Trace Viewer. Traces are kept for 7 days." : "No trace was uploaded for this run."}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
