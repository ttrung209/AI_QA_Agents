import { NextResponse } from "next/server";

const repository = "ttrung209/AI_QA_Agents";
const workflow = "qa-playwright.yml";
const apiRoot = `https://api.github.com/repos/${repository}/actions`;
const webRoot = `https://github.com/${repository}/actions/runs`;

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
    redirect: "error",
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
    const dispatch = await githubRequest(`/workflows/${workflow}/dispatches`, authorization, {
      method: "POST",
      body: JSON.stringify({ ref: "main" }),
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
    if (run.path?.split("@")[0] !== `.github/workflows/${workflow}` || run.head_branch !== "main") {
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
    return response({
      id: run.id,
      url: `${webRoot}/${id}`,
      status: run.status,
      conclusion: run.conclusion,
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
