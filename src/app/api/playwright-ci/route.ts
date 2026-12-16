import { NextResponse } from "next/server";
import { strFromU8, unzipSync } from "fflate";
import type { CiResult } from "@/lib/ci-cases";

const repository = "ttrung209/AI_QA_Agents";
const workflow = "qa-playwright.yml";
const workflowRef = process.env.QA_PLAYWRIGHT_REF || "main";
const apiRoot = `https://api.github.com/repos/${repository}/actions`;
const webRoot = `https://github.com/${repository}/actions/runs`;
const MAX_SPEC_BYTES = 60_000;
const repositoryApi = `https://api.github.com/repos/${repository}`;

function response(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function githubRequest(path: string, authorization: string, init?: RequestInit) {
  return fetch(apiRoot + path, {
    ...init,
    headers: {
      Authorization: authorization,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2026-03-10",
    },
    cache: "no-store",
    redirect: "manual",
    signal: AbortSignal.timeout(10_000),
  });
}

function repositoryRequest(path: string, authorization: string, init?: RequestInit) {
  return fetch(repositoryApi + path, {
    ...init,
    headers: {
      Authorization: authorization,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2026-03-10",
    },
    cache: "no-store",
    redirect: "manual",
    signal: AbortSignal.timeout(10_000),
  });
}

function githubError(status: number, message: string) {
  if (status === 401) return response({ error: "GitHub rejected the token. Check that it is valid." }, 401);
  if (status === 403 || status === 404) {
    return response({ error: "Check the token's repository access and Actions permission. GitHub may also be rate limiting this request." }, status);
  }
  return response({ error: message }, 502);
}

function bearer(request: Request) {
  const authorization = request.headers.get("authorization") || "";
  return /^Bearer [a-zA-Z0-9_]{20,255}$/.test(authorization) ? authorization : null;
}

export async function POST(request: Request) {
  const authorization = bearer(request);
  if (!authorization) return response({ error: "Enter a GitHub access token." }, 401);

  try {
    const body = request.body ? await request.json() as {
      cases?: string;
      specCode?: string;
      caseMap?: Array<{ id: string; title: string }>;
      stagingUrl?: string;
    } : {};
    const { cases = "both", specCode, caseMap, stagingUrl } = body;
    if (!specCode && !["requirement", "provider", "both"].includes(cases)) {
      return response({ error: "Select a reviewed Playwright test." }, 400);
    }
    if (specCode && (!Array.isArray(caseMap) || caseMap.length === 0 || new TextEncoder().encode(specCode).length > MAX_SPEC_BYTES)) {
      return response({ error: "The approved Playwright spec is missing, invalid or too large." }, 400);
    }
    const encoded = (value: string) => Buffer.from(value, "utf8").toString("base64");
    if (specCode && caseMap) {
      const filePath = "/contents/e2e/generated/approved.spec.ts";
      const existing = await repositoryRequest(filePath + "?ref=" + workflowRef, authorization);
      const existingBody = existing.ok ? await existing.json() as { sha?: string } : {};
      const write = await repositoryRequest(filePath, authorization, {
        method: "PUT",
        body: JSON.stringify({
          message: "qa: update approved generated Playwright spec",
          content: encoded(specCode),
          branch: workflowRef,
          ...(existingBody.sha ? { sha: existingBody.sha } : {}),
        }),
      });
      if (!write.ok) return githubError(write.status, "Could not store the approved generated Playwright spec.");
      const mapPath = "/contents/e2e/generated/cases.json";
      const existingMap = await repositoryRequest(mapPath + "?ref=" + workflowRef, authorization);
      const existingMapBody = existingMap.ok ? await existingMap.json() as { sha?: string } : {};
      const writeMap = await repositoryRequest(mapPath, authorization, {
        method: "PUT",
        body: JSON.stringify({
          message: "qa: update generated case mapping",
          content: encoded(JSON.stringify(caseMap)),
          branch: workflowRef,
          ...(existingMapBody.sha ? { sha: existingMapBody.sha } : {}),
        }),
      });
      if (!writeMap.ok) return githubError(writeMap.status, "Could not store the generated case mapping.");
    }
    const dispatch = await githubRequest(`/workflows/${workflow}/dispatches`, authorization, {
      method: "POST",
      body: JSON.stringify({ ref: workflowRef, inputs: {
        cases,
        spec_b64: specCode ? encoded(specCode) : "",
        case_map_b64: caseMap ? encoded(JSON.stringify(caseMap)) : "",
        base_url: stagingUrl || "https://qaagent.minhstudy.com",
      } }),
    });
    if (!dispatch.ok) return githubError(dispatch.status, "GitHub could not start the workflow.");
    const { workflow_run_id: id } = await dispatch.json();
    if (!Number.isSafeInteger(id) || id < 1) {
      return response({ error: "GitHub did not return a run ID. Check Actions before retrying." }, 502);
    }
    return response({ id, url: `${webRoot}/${id}` }, 202);
  } catch {
    return response({ error: "Could not confirm the dispatch. Check GitHub Actions before retrying." }, 502);
  }
}

interface GitHubJob {
  name: string;
  status: string;
  conclusion: string | null;
  steps?: Array<{ name: string; status: string; conclusion: string | null }>;
}

interface GitHubArtifact {
  id: number;
  name: string;
  expired: boolean;
}

async function readCaseReport(artifact: GitHubArtifact, authorization: string): Promise<CiResult[]> {
  const download = await githubRequest(`/artifacts/${artifact.id}/zip`, authorization);
  const location = download.headers.get("location");
  if (download.status !== 302 || !location || new URL(location).protocol !== "https:") {
    throw new Error("Could not download case report.");
  }
  const archive = await fetch(location, { redirect: "error", signal: AbortSignal.timeout(10_000) });
  if (!archive.ok) throw new Error("Could not read case report archive.");
  const files = unzipSync(new Uint8Array(await archive.arrayBuffer()), {
    filter: (file) => file.name === "cases.json" && file.originalSize <= 65536,
  });
  return JSON.parse(strFromU8(files["cases.json"]));
}

export async function GET(request: Request) {
  const authorization = bearer(request);
  if (!authorization) return response({ error: "Enter a GitHub access token." }, 401);

  const id = new URL(request.url).searchParams.get("id");
  if (!id || !/^\d{1,16}$/.test(id)) return response({ error: "Invalid run ID." }, 400);

  try {
    const path = `/runs/${id}`;
    const runResponse = await githubRequest(path, authorization);
    if (!runResponse.ok) return githubError(runResponse.status, "Could not read the workflow status.");
    const run = await runResponse.json();
    if (run.path?.split("@")[0] !== `.github/workflows/${workflow}` || run.head_branch !== workflowRef) {
      return response({ error: "This run does not belong to the QA Agent test suite." }, 404);
    }

    const [jobsResponse, artifactsResponse] = await Promise.all([
      githubRequest(`${path}/attempts/${run.run_attempt}/jobs`, authorization),
      run.status === "completed" ? githubRequest(`${path}/artifacts`, authorization) : null,
    ]);
    if (!jobsResponse.ok) return githubError(jobsResponse.status, "Could not read the test jobs.");
    if (artifactsResponse && !artifactsResponse.ok) {
      return githubError(artifactsResponse.status, "Could not read the trace artifacts.");
    }

    const { jobs } = (await jobsResponse.json()) as { jobs: GitHubJob[] };
    const artifacts = artifactsResponse
      ? ((await artifactsResponse.json()) as { artifacts: GitHubArtifact[] }).artifacts
      : [];
    const results = (await Promise.all(artifacts
      .filter(({ name, expired }) => !expired && ["desktop", "mobile"].some(
        (profile) => name === `cases-${profile}-${run.run_attempt}`,
      ))
      .map((artifact) => readCaseReport(artifact, authorization)))).flat()
      .map((result) => {
        const trace = artifacts.find(({ name, expired }) =>
          !expired && name === `playwright-${result.profile}-${run.run_attempt}`);
        return {
          ...result,
          traceUrl: trace && result.tracePath ? `${webRoot}/${id}/artifacts/${trace.id}` : undefined,
        };
      });
    return response({
      id: run.id,
      url: `${webRoot}/${id}`,
      status: run.status,
      conclusion: run.conclusion,
      results,
      jobs: jobs.map(({ name, status, conclusion, steps }) => {
        const testStep = steps?.find((step) => step.name === "Run browser tests");
        return { name, status, conclusion, testStatus: testStep?.status, testConclusion: testStep?.conclusion };
      }),
      traces: artifacts
        .filter(({ name, expired }) => !expired && /^playwright-(desktop|mobile)(-\d+)?$/.test(name))
        .map(({ id: artifactId, name }) => ({ name, url: `${webRoot}/${id}/artifacts/${artifactId}` })),
    });
  } catch {
    return response({ error: "Could not reach GitHub for the current status. Retry in a moment." }, 502);
  }
}
