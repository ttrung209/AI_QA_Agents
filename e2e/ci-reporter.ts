import { mkdirSync, writeFileSync } from "node:fs";
import { relative } from "node:path";
import type { Reporter, TestCase, TestResult } from "@playwright/test/reporter";
import type { CiCase, CiResult } from "../src/lib/ci-cases";

export default class CiReporter implements Reporter {
  private results: CiResult[] = [];

  onTestEnd(test: TestCase, result: TestResult) {
    const caseMap = process.env.CASE_MAP
      ? JSON.parse(Buffer.from(process.env.CASE_MAP, "base64").toString("utf8")) as Array<{ id: string }>
      : [];
    const key = caseMap.find(({ id }) => test.title.includes(id))?.id as CiCase | undefined
      ?? test.title.match(/^@(requirement|provider) /)?.[1] as CiCase | undefined;
    if (!key) return;
    const trace = result.attachments.find(({ name, path }) => name === "trace" && path);
    this.results.push({
      key,
      profile: test.parent.project()?.name ?? "",
      status: result.status === "passed" ? "passed" : result.status === "skipped" || result.status === "interrupted" ? "skipped" : "failed",
      durationMs: result.duration,
      error: result.error?.message?.replace(/\x1b\[[0-9;]*m/g, "").slice(0, 4000),
      tracePath: trace?.path ? relative("test-results", trace.path) : undefined,
    });
  }

  onEnd() {
    mkdirSync("test-results", { recursive: true });
    writeFileSync("test-results/cases.json", JSON.stringify(this.results));
  }
}
