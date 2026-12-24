import { expect, test } from "./assistant-fixture";

test("links an approved case to CI evidence and drafts a bug", async ({ page }) => {
  const error = "Expected the requirement to survive navigation";
  await page.route("**/api/agents/test-cases", (route) => route.fulfill({ json: {
    testCases: [{
      id: "TC-STAGING", title: "Retain the requirement across navigation",
      category: "Positive", priority: "P1", status: "Pending",
      preconditions: "", steps: ["Enter a requirement and navigate home"],
      testData: "", expectedResult: "The requirement remains visible",
    }],
  } }));
  await page.route("**/api/playwright-ci**", async (route) => {
    const url = "https://github.com/ttrung209/AI_QA_Agents/actions/runs/99";
    if (route.request().method() === "POST") {
      expect(route.request().postDataJSON()).toEqual({ cases: "requirement" });
      await route.fulfill({ status: 202, json: { id: 99, url } });
      return;
    }
    await route.fulfill({ json: {
      id: 99, url, status: "completed", conclusion: "failure",
      results: [{
        key: "requirement", profile: "desktop", status: "failed", durationMs: 900,
        error, traceUrl: `${url}/artifacts/1`, tracePath: "requirement/trace.zip",
      }],
    } });
  });
  await page.goto("/assistant");
  await page.getByRole("textbox", { name: "Requirement", exact: true }).fill("Save the requirement.");
  await page.getByRole("button", { name: "Add details" }).click();
  await page.getByRole("button", { name: /Test Cases/ }).first().click();
  await page.getByRole("button", { name: "Generate Test Cases with AI" }).first().click();
  await page.getByRole("button", { name: "Approve All" }).click();
  await page.getByRole("button", { name: "Send Approved Cases to Playwright Agent" }).click();
  await page.getByRole("button", { name: "Run Playwright on GitHub Actions" }).click();
  await page.getByLabel("Preserve a manually entered requirement").selectOption("TC-STAGING");
  await page.getByLabel("GitHub access token").fill("example-token");
  await page.getByRole("button", { name: "Run Playwright", exact: true }).click();
  await expect(page.getByText("TC-STAGING · Retain the requirement across navigation · desktop · failed")).toBeVisible();
  await expect(page.getByRole("link", { name: "Download trace bundle" })).toHaveAttribute("href", /runs\/99\/artifacts\/1$/);
  await page.getByRole("button", { name: "Draft bug from failure" }).click();
  await expect(page.getByText("[desktop] Retain the requirement across navigation").first()).toBeVisible();
});
