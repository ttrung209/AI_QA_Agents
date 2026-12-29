// Trusted release-evidence client. Does not deploy the application or mutate CI policy.
import { appendFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const refPattern = /^[A-Za-z0-9][A-Za-z0-9._/:@-]{0,127}$/;
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const statuses = new Set(["PASS", "FAIL", "BLOCKED", "UNKNOWN"]);
const errors = new Set(["CONFIG_INVALID", "QUEUE_REJECTED", "GATE_REJECTED", "GATE_FAILED", "EXECUTION_BLOCKED", "EVIDENCE_TIMEOUT", "EVIDENCE_INVALID", "EVIDENCE_WRITE_FAILED"]);
function config(env) {
  const { QA_WORKSPACE_URL: base, QA_CI_TOKEN: token, QA_BUILD_REF: buildRef, QA_CI_REQUEST_ID: requestId } = env;
  let url;
  try { url = new URL(base || ""); } catch { throw new Error("CONFIG_INVALID"); }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
      url.pathname !== "/" || !token || token.length < 32 || token.length > 4000 ||
      !refPattern.test(buildRef || "") || !refPattern.test(requestId || "")) throw new Error("CONFIG_INVALID");
  return { endpoint: new URL("/api/quality-ci", url), token, buildRef, requestId };
}
function queueIds(value, buildRef) {
  const ids = value?.runIds;
  if (value?.buildRef !== buildRef || !Array.isArray(ids) || ids.length < 1 || ids.length > 20 ||
      ids.some(id => typeof id !== "string" || !idPattern.test(id)) || new Set(ids).size !== ids.length) {
    throw new Error("EVIDENCE_INVALID");
  }
  return ids;
}
function gateEvidence(gate, buildRef, runIds) {
  if (!gate || gate.buildRef !== buildRef || !statuses.has(gate.status) || gate.demo !== false ||
      typeof gate.releaseAllowed !== "boolean" || !Array.isArray(gate.checks) ||
      gate.checks.length !== runIds.length || gate.checks.some(check => !check || !statuses.has(check.status))) {
    throw new Error("EVIDENCE_INVALID");
  }
  // A server status may be UNKNOWN while runs are not yet visible; keep only safe IDs and status.
  const checks = gate.checks.map(check => ({
    runId: typeof check.runId === "string" && runIds.includes(check.runId) ? check.runId : null,
    status: check.status,
  }));
  const matches = checks.every(check => check.runId !== null) && new Set(checks.map(check => check.runId)).size === runIds.length;
  const releaseAllowed = gate.status === "PASS" && gate.releaseAllowed === true &&
    matches && checks.every(check => check.status === "PASS") && gate.openHighSeverityDefects === 0;
  // Inconsistent PASS fails closed rather than accepting an older successful request/unknown evidence.
  if (gate.status === "PASS" && !releaseAllowed) throw new Error("EVIDENCE_INVALID");
  if (gate.releaseAllowed && !releaseAllowed) throw new Error("EVIDENCE_INVALID");
  return { status: gate.status, releaseAllowed, checks,
    terminalBlocked: gate.status === "BLOCKED" && gate.checks.some(check => typeof check.detail === "string" &&
      /Timed Out|Infrastructure Error|Cancelled/.test(check.detail)) };
}
async function apiCall(fetcher, cfg, action) {
  const errorCode = action === "queue" ? "QUEUE_REJECTED" : "GATE_REJECTED";
  try {
    const res = await fetcher(cfg.endpoint, { method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + cfg.token },
      body: JSON.stringify({ action, buildRef: cfg.buildRef, requestId: cfg.requestId }) });
    if (!res.ok) throw new Error(errorCode);
    // Never log provider/server messages or bodies: they can contain secrets or workflow commands.
    const reader = res.body?.getReader();
    if (!reader) throw new Error(errorCode);
    const chunks = []; let bytes = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 128 * 1024) { await reader.cancel(); throw new Error(errorCode); }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch { throw new Error(errorCode); }
}
/** Dependency injection keeps the state machine testable; only the CLI uses real network. */
export async function runQualityCI({ env = process.env, fetcher = fetch,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), clock = Date.now, timeoutMs = 30 * 60 * 1000,
  pollMs = 10000, log = console.log } = {}) {
  const evidence = { version: 1, buildRef: null, requestId: null, startedAt: new Date(clock()).toISOString(),
    finishedAt: null, runIds: [], gateStatus: "UNKNOWN", checks: [], releaseAllowed: false, outcome: "UNKNOWN" };
  let exitCode = 1;
  try {
    const cfg = config(env);
    evidence.buildRef = cfg.buildRef; evidence.requestId = cfg.requestId;
    evidence.runIds = queueIds(await apiCall(fetcher, cfg, "queue"), cfg.buildRef);
    log("Queued suites:", evidence.runIds.length);
    const deadline = clock() + timeoutMs;
    while (clock() < deadline) {
      const gate = gateEvidence(await apiCall(fetcher, cfg, "gate"), cfg.buildRef, evidence.runIds);
      evidence.gateStatus = gate.status; evidence.checks = gate.checks;
      if (clock() >= deadline) throw new Error("EVIDENCE_TIMEOUT");
      log("Quality gate:", gate.status);
      if (gate.releaseAllowed) {
        evidence.releaseAllowed = true; evidence.outcome = "PASS"; exitCode = 0; break;
      }
      if (gate.status === "FAIL") throw new Error("GATE_FAILED");
      if (gate.terminalBlocked) throw new Error("EXECUTION_BLOCKED");
      await sleep(Math.min(pollMs, Math.max(0, deadline - clock())));
    }
    if (exitCode !== 0) throw new Error("EVIDENCE_TIMEOUT");
  } catch (error) {
    evidence.outcome = errors.has(error?.message) ? error.message : "EVIDENCE_INVALID";
    exitCode = evidence.outcome === "CONFIG_INVALID" ? 2 : 1;
    // If a malformed response follows a partial result, never preserve any release permission.
    evidence.releaseAllowed = false;
  }
  evidence.finishedAt = new Date(clock()).toISOString();
  return { evidence, exitCode };
}
export function renderSummary(evidence) {
  // All values come from a validated allowlist, an ISO timestamp, or bounded IDs.
  const lines = ["## QA.AI — release evidence", "",
    "| Item | Result |", "|---|---|", "| Build reference | " + (evidence.buildRef ?? "Not verified") + " |",
    "| Request | " + (evidence.requestId ?? "Not verified") + " |", "| Required suites | " + evidence.runIds.length + " |",
    "| Gate | " + evidence.gateStatus + " |", "| Outcome | " + evidence.outcome + " |",
    "| Release allowed | " + (evidence.releaseAllowed ? "Yes" : "No") + " |", ""];
  if (evidence.checks.length) lines.push("| Run ID | Status |", "|---|---|",
    ...evidence.checks.map(check => "| " + (check.runId ?? "Missing or mismatched") + " | " + check.status + " |"), "");
  lines.push("Evidence only: the operator must independently attest the tested staging revision. No deployment is performed by this job.", "");
  return lines.join("\n");
}
async function main() {
  const result = await runQualityCI();
  try {
    await writeFile(process.env.QA_CI_EVIDENCE_PATH || "qa-ci-evidence.json", JSON.stringify(result.evidence, null, 2) + "\n", { mode: 0o600 });
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, renderSummary(result.evidence));
  } catch {
    console.error("EVIDENCE_WRITE_FAILED"); process.exitCode = 1; return;
  }
  // Only fixed message codes appear in CI annotations. Never include an untrusted response.
  if (result.exitCode !== 0) console.error("::error title=QA.AI release gate::" + result.evidence.outcome);
  process.exitCode = result.exitCode;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main().catch(() => { console.error("EVIDENCE_INVALID"); process.exitCode = 1; });
}
