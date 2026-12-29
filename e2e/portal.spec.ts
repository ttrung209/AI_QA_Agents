import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "./assistant-fixture";

async function openProjectRequirements(page: Page, baseURL: string) {
  const origin = new URL(baseURL).origin;
  const post = async (action: string, data: object) => {
    const response = await page.request.post(origin + "/api/commercial/" + action, {
      headers: { origin },
      data,
    });
    expect(response.ok()).toBe(true);
    return response.json();
  };
  const project = await post("project", {
    name: "Requirements smoke " + randomUUID(), description: "", website: "", api: "", status: "active",
  });
  await page.goto("/");
  await page.getByRole("combobox", { name: "Project", exact: true }).selectOption(project.id);
  await openRequirementsTab(page);
}

async function openRequirementsTab(page: Page) {
  const toggle = page.getByRole("button", { name: "Toggle menu" });
  if (await toggle.isVisible()) await toggle.click();
  await page.getByRole("button", { name: "Requirements", exact: true }).click();
}

test("@requirement preserves a saved requirement across the workspace routes", async ({ page, baseURL }) => {
  const requirement = "A signed-in user can change their display name.";
  await openProjectRequirements(page, baseURL!);
  const input = page.getByRole("textbox", { name: "Requirement", exact: true });
  const project = await page.getByRole("combobox", { name: "Project", exact: true }).inputValue();
  await page.getByText("Upload a document",{exact:true}).click();
  await page.getByLabel("Load a text document").setInputFiles({
    name:"requirements.md",mimeType:"text/markdown",buffer:Buffer.from(requirement),
  });
  await expect(input).toHaveValue(requirement);
  await page.getByRole("button", { name: "Save requirement", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Requirement saved to this project.");

  await page.goto("/commercial");
  await page.getByRole("combobox", { name: "Project", exact: true }).selectOption(project);
  await openRequirementsTab(page);
  await expect(input).toHaveValue(requirement);
});

test("@provider clears the temporary key when switching providers", async ({ page, baseURL }) => {
  await openProjectRequirements(page, baseURL!);
  await page.getByRole("textbox", { name: "Requirement", exact: true }).fill("The storefront shows its heading.");
  await page.getByText("AI provider settings", { exact: true }).click();
  const provider = page.getByRole("combobox", { name: "AI provider", exact: true });
  await provider.selectOption("gemini");
  const key = page.getByLabel("AI API key", { exact: true });
  await key.fill("playwright-example-value");
  await provider.selectOption("openai");
  await expect(key).toHaveValue("");
  await expect(page.getByRole("button", { name: "Generate AI draft", exact: true })).toBeDisabled();
});

test("redirects a signed-in admin from the retired assistant URL", async ({ page }) => {
  await page.goto("/assistant");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Legacy assistant & roadmap", exact: true })).toHaveCount(0);
  const toggle=page.getByRole("button",{name:"Toggle menu"});
  if(await toggle.isVisible()) await toggle.click();
  await expect(page.getByRole("navigation", {name:"QA Workspace",exact:true}).getByRole("button")).toHaveCount(5);
  await expect(page.getByRole("button",{name:"Architecture",exact:true})).toBeHidden();
  await page.getByText("Settings & tools",{exact:true}).click();
  await page.getByRole("button",{name:"Architecture",exact:true}).click();
  const diagram=page.getByRole("img",{name:/Hosted demo architecture/});
  await expect(diagram).toBeVisible();
  expect(await diagram.evaluate(image=>(image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  if(await toggle.isVisible()) await toggle.click();
  await page.getByRole("button",{name:"MCP setup",exact:true}).click();
  await expect(page.getByText("Playwright MCP in Codex",{exact:true})).toBeVisible();
});

test("V2 quality panels render on the active viewport and fail closed without a run", async ({page,baseURL})=>{
  await openProjectRequirements(page,baseURL!);
  await expect(page.getByRole("heading",{name:"Requirement traceability"})).toBeVisible();
  const toggle=page.getByRole("button",{name:"Toggle menu"});
  if(await toggle.isVisible())await toggle.click();
  await page.getByRole("button",{name:"Reports",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Release quality gate"})).toBeVisible();
  await expect(page.getByRole("button",{name:"Evaluate release"})).toBeDisabled();
  await expect(page.getByRole("heading",{name:"AI quality & generation history"})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Performance regression evidence"})).toBeVisible();
  await page.getByText("Compare build timings",{exact:true}).click();
  await expect(page.getByRole("button",{name:"Compare performance",exact:true})).toBeDisabled();
  await page.getByText("Security & release readiness",{exact:true}).click();
  await page.getByRole("button",{name:"Check security posture",exact:true}).click();
  await expect(page.getByText("Off-host backup and recovery",{exact:true})).toBeVisible();
  await expect(page.getByText("Overall readiness",{exact:true})).toBeVisible();

  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  if(await toggle.isVisible())await toggle.click();
  await page.getByRole("button",{name:"Results",exact:true}).click();
  await page.getByRole("button",{name:"Defects",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Failure intelligence"})).toBeVisible();
  await expect(page.getByRole("heading",{name:"Flaky test candidates"})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test("V3 curated knowledge and local synthetic contract examples work responsively",async({page,baseURL})=>{
  await openProjectRequirements(page,baseURL!);
  await expect(page.getByRole("heading",{name:"Repository knowledge"})).toBeVisible();
  await page.getByText("Add repository snapshot",{exact:true}).click();
  const manifest=page.getByLabel("Snapshot manifest (JSON)",{exact:true});
  await manifest.fill(JSON.stringify({revision:"a".repeat(40),files:[{path:"src/stock.ts",source:"export const stock = 10;"}]}));
  await expect(page.getByRole("button",{name:"Save snapshot",exact:true})).toBeDisabled();
  await page.getByLabel(/I reviewed the source for credentials/).check();
  await page.getByRole("button",{name:"Save snapshot",exact:true}).click();
  await expect(page.getByText("1 files indexed")).toBeVisible();
  await page.getByLabel("Search repository",{exact:true}).fill("stock");
  await page.getByRole("button",{name:"Find source evidence"}).click();
  await expect(page.getByText(/src\/stock.ts:1–1/)).toBeVisible();
  await expect(page.getByRole("button",{name:"Draft evidence-linked answer with AI"})).toBeDisabled();
  await page.getByText("Evaluate retrieval against reviewed source paths",{exact:true}).click();
  await page.getByLabel("Reviewed query set (JSON)",{exact:true}).fill(JSON.stringify([{query:"inventory",expectedPaths:["src/stock.ts"]}]));
  await page.getByRole("button",{name:"Compare retrieval at k=6",exact:true}).click();
  await expect(page.getByText("0.0% → 100.0%",{exact:true})).toBeVisible();

  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const toggle=page.getByRole("button",{name:"Toggle menu"});
  if(await toggle.isVisible())await toggle.click();
  await page.getByRole("button",{name:"Tests",exact:true}).click();
  await page.getByRole("button",{name:"API",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Synthetic data & contract lab"})).toBeVisible();
  await page.getByText("Generate boundary examples",{exact:true}).click();
  await page.getByRole("button",{name:"Generate validated examples"}).click();
  await expect(page.getByText("Lower boundary",{exact:true})).toBeVisible();
  await expect(page.getByText("Upper boundary",{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test("V5 reviewed evaluation requires attestation and shows fail-closed evidence responsively",async({page,baseURL})=>{
  await openProjectRequirements(page,baseURL!);
  const toggle=page.getByRole("button",{name:"Toggle menu"});
  if(await toggle.isVisible())await toggle.click();
  await page.getByRole("button",{name:"Reports",exact:true}).click();
  await page.getByText("Reviewed golden datasets & model promotion evidence",{exact:true}).click();
  await page.getByText("Create an immutable reviewed dataset",{exact:true}).click();
  await page.getByLabel("Golden case manifest (JSON)",{exact:true}).fill(JSON.stringify({
    version:"reviewed-ui-v1",cases:[{caseId:"safe-01",category:"security",critical:true,caseDigest:"a".repeat(64)}],
  }));
  await expect(page.getByRole("button",{name:"Save reviewed dataset"})).toBeDisabled();
  await page.getByLabel(/I reviewed every case/).check();
  await page.getByRole("button",{name:"Save reviewed dataset"}).click();
  await expect(page.getByText("Immutable reviewed dataset saved.")).toBeVisible();
  await page.getByLabel("Baseline, candidate, judge versions and paired ratings (JSON)",{exact:true}).fill(JSON.stringify({
    baseline:"base@1",candidate:"candidate@2",judge:"judge@1",
    ratings:[{caseId:"safe-01",baseline:{humanPass:true,judgePass:true},candidate:{humanPass:true,judgePass:true}}],
  }));
  await expect(page.getByRole("button",{name:"Calculate evidence"})).toBeDisabled();
  await page.getByLabel(/I reviewed the baseline and candidate outputs/).check();
  await page.getByRole("button",{name:"Calculate evidence"}).click();
  await expect(page.getByText("Comparison recorded. No model settings were changed.")).toBeVisible();
  await page.getByText("candidate@2",{exact:true}).click();
  await expect(page.getByText("Insufficient reviewed cases.")).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
