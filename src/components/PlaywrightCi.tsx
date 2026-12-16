"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Download, ExternalLink, Loader2, Play } from "lucide-react";
import { ciCases, type CiCase, type CiResult } from "@/lib/ci-cases";
import type { PlaywrightSpec, TestCase } from "@/types/qa";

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
  results?: CiResult[];
}

function label(status: string, conclusion?: string | null) {
  if (status !== "completed") return status === "in_progress" ? "Running" : "Queued";
  if (conclusion === "success") return "Passed";
  if (conclusion === "failure") return "Failed";
  return (conclusion || "completed").replaceAll("_", " ");
}

export function PlaywrightCi({ approvedCases, spec, onDraft }: {
  approvedCases: TestCase[];
  spec: PlaywrightSpec | null;
  onDraft: (testCase: TestCase, result: CiResult, runUrl: string) => void;
}) {
  const [bindings, setBindings] = useState<Partial<Record<CiCase, string>>>({});
  const [submitted, setSubmitted] = useState<Partial<Record<CiCase, TestCase>>>({});
  const keys = Object.keys(ciCases) as CiCase[];
  const selected = spec
    ? approvedCases.map(({ id }) => id)
    : keys.filter((key) => approvedCases.some(({ id }) => id === bindings[key]));
  const duplicate = selected.length === 2 && bindings[selected[0]] === bindings[selected[1]];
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
    if (starting || (run && !finished) || !selected.length || duplicate) return;
    setStarting(true);
    setError("");
    try {
      const res = await fetch("/api/playwright-ci", {
        method: "POST",
        headers: { Authorization: `Bearer ${token.trim()}`, "Content-Type": "application/json" },
        body: JSON.stringify(spec ? {
          specCode: spec.code,
          caseMap: approvedCases.map(({ id, title }) => ({ id, title })),
          stagingUrl: "https://qaagent.minhstudy.com",
        } : { cases: selected.length === 2 ? "both" : selected[0] }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start the run.");
      setSubmitted(Object.fromEntries(selected.map((key) => [
        key, approvedCases.find(({ id }) => id === bindings[key]),
      ])));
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
          Link approved cases to reviewed Playwright tests. GitHub Actions runs them against an isolated staging build.
        </p>
      </div>
      <form onSubmit={startRun} className="flex flex-wrap items-end gap-3">
        {!spec && keys.map((key) => (
          <label key={key} className="w-full text-sm">
            {ciCases[key as keyof typeof ciCases]}
            <select className="bn-input ml-3 rounded-lg px-2 py-1"
              value={selected.includes(key) ? bindings[key] : ""}
              disabled={starting || Boolean(run && !finished)}
              onChange={(event) => setBindings({ ...bindings, [key]: event.target.value })}>
              <option value="">Select matching approved case</option>
              {approvedCases.map(({ id, title }) => <option key={id} value={id}>{id} · {title}</option>)}
            </select>
          </label>
        ))}
        {spec && <p className="w-full text-sm text-[#0ECB81]">Generated approved spec ready. {approvedCases.length} case(s) will run in CI.</p>}
        {!approvedCases.length && <p className="w-full text-sm">Approve a test case and generate its spec first.</p>}
        {duplicate && <p className="w-full text-sm">Select a different case for each script.</p>}
        <label className="min-w-0 flex-[1_1_240px] text-sm">
          GitHub access token
          <input type="password" autoComplete="off" spellCheck={false} required value={token}
            disabled={starting || Boolean(run && !finished && !error)}
            onChange={(event) => setToken(event.target.value)}
            className="bn-input mt-1.5 block w-full rounded-lg px-3 py-2" />
        </label>
        <button type="submit" disabled={starting || !token.trim() || !selected.length || duplicate || Boolean(run && !finished)}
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
          {finished && !run.results?.length && <p>No case report was published. Check the workflow jobs.</p>}
          {run.results?.map((result) => {
            const testCase = submitted[result.key];
            if (!testCase) return null;
            return (
              <div key={`${result.key}-${result.profile}`} className="space-y-2 rounded-lg bg-white/5 p-3 text-sm">
                <strong>{testCase.id} · {testCase.title} · {result.profile} · {result.status}</strong>
                {result.error && <pre className="whitespace-pre-wrap break-words">{result.error}</pre>}
                {result.traceUrl && <p><a href={result.traceUrl} className="underline" target="_blank" rel="noreferrer">Download trace bundle</a> · <code>{result.tracePath}</code></p>}
                {result.status === "failed" && result.error && (
                  <button type="button" className="bn-btn-primary rounded px-3 py-1"
                    onClick={() => onDraft(testCase, result, run.url)}>Draft bug from failure</button>
                )}
              </div>
            );
          })}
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
