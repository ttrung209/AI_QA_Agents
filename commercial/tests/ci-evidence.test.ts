import assert from "node:assert/strict";
import test from "node:test";
import { runQualityCI, renderSummary } from "../ops/quality-ci.mjs";

const buildRef = "a".repeat(40);
const requestId = "ci-fixture-1";
const token = "synthetic-not-a-real-token-" + "x".repeat(32);
const env = { NODE_ENV: "test" as const, QA_WORKSPACE_URL: "https://qa.example.invalid", QA_CI_TOKEN: token, QA_BUILD_REF: buildRef, QA_CI_REQUEST_ID: requestId };
const runIds = ["00000000-0000-4000-8000-000000000001", "00000000-0000-4000-8000-000000000002"];
const queued = { buildRef, runIds };
const gate = (status = "PASS", patch = {}) => ({ buildRef, status, demo: false, releaseAllowed: status === "PASS", openHighSeverityDefects: 0,
  checks: runIds.map(runId => ({ runId, status, label: "Confidential suite", detail: "Untrusted provider detail" })), ...patch });
function fixture(responses: unknown[], overrideEnv = env) {
  const calls: unknown[] = []; let time = 0;
  const fetcher: typeof fetch = async (url, init) => {
    assert.equal(String(url), "https://qa.example.invalid/api/quality-ci");
    assert.equal(init?.redirect, "error");
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer " + token);
    calls.push(JSON.parse(String(init?.body)));
    const value = responses.shift();
    return value instanceof Response ? value : Response.json(value ?? gate("UNKNOWN"));
  };
  return { calls, run: () => runQualityCI({ env: overrideEnv, fetcher, clock: () => time,
    sleep: async ms => { time += ms; }, timeoutMs: 30, pollMs: 10, log: () => {} }) };
}
test("evidence gate accepts only the exact queued runs, builds and policy", async () => {
  const runner = fixture([queued, gate("UNKNOWN"), gate()]);
  const { evidence, exitCode } = await runner.run();
  assert.equal(exitCode, 0); assert.equal(evidence.outcome, "PASS"); assert.equal(evidence.releaseAllowed, true);
  assert.deepEqual(evidence.runIds, runIds); assert.equal(runner.calls.length, 3);
  assert.equal(JSON.stringify(evidence).includes(token), false);
  assert.equal(JSON.stringify(evidence).includes("Confidential suite"), false);
  assert.equal(renderSummary(evidence).includes("Untrusted provider detail"), false);
  assert.match(renderSummary(evidence), /Release allowed \| Yes/);
});
test("rejects stale or ambiguous evidence even when server reports PASS", async () => {
  for (const returned of [
    gate("PASS", { buildRef: "other" }), gate("PASS", { demo: true }), gate("PASS", { releaseAllowed: false }),
    gate("PASS", { openHighSeverityDefects: 1 }), gate("PASS", { checks: [{ runId: runIds[0], status: "PASS" }] }),
    gate("PASS", { checks: [{ runId: runIds[0], status: "PASS" }, { runId: runIds[0], status: "PASS" }] }),
    gate("PASS", { checks: [{ runId: runIds[0], status: "PASS" }, { runId: runIds[1], status: "FAIL" }] }),
  ]) {
    const { evidence, exitCode } = await fixture([queued, returned]).run();
    assert.equal(exitCode, 1); assert.equal(evidence.releaseAllowed, false); assert.equal(evidence.outcome, "EVIDENCE_INVALID");
  }
});
test("invalid queue evidence, blocked and failed gates or timeout cannot allow release", async () => {
  for (const [responses, outcome] of [
    [{ buildRef, runIds: [runIds[0], runIds[0]] }, "EVIDENCE_INVALID"],
    [[queued, gate("FAIL")], "GATE_FAILED"],
    [[queued, gate("BLOCKED", { checks: runIds.map(runId => ({ runId, status: "BLOCKED", detail: "Latest execution: Timed Out" })) })], "EXECUTION_BLOCKED"],
    [[queued], "EVIDENCE_TIMEOUT"],
  ] as const) {
    const result = await fixture(Array.isArray(responses) ? [...responses] : [responses]).run();
    assert.equal(result.exitCode, 1); assert.equal(result.evidence.outcome, outcome); assert.equal(result.evidence.releaseAllowed, false);
  }
});
test("malformed responses, HTTP failures and insecure URLs fail without echoing secrets", async () => {
  const secretResponse = new Response("::warning::" + token, { status: 503 });
  const failure = await fixture([secretResponse]).run();
  assert.equal(failure.evidence.outcome, "QUEUE_REJECTED"); assert.equal(JSON.stringify(failure).includes(token), false);
  for (const value of ["http://qa.example.invalid", "https://user:password@qa.example.invalid", "https://qa.example.invalid/path", "https://qa.example.invalid/?token=x"]) {
    const runner = fixture([], { ...env, QA_WORKSPACE_URL: value });
    const result = await runner.run();
    assert.equal(result.exitCode, 2); assert.equal(result.evidence.outcome, "CONFIG_INVALID"); assert.equal(runner.calls.length, 0);
  }
});
