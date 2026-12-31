import { z } from "zod";

const name = z.string().trim().min(1).max(140);
const key = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,63}$/);
const field = z.string().min(1).max(256);
const pairs = z.record(z.string().max(128), z.string().max(4096)).refine((obj) => Object.keys(obj).length <= 32);
const basicCase = {
  id: z.string().regex(/^[\w-]{1,72}$/),
  name,
  approved: z.boolean().default(false),
  sourceEvidence: z.string().min(1).max(600).optional(),
  sourceVersion: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  requirementIds: z.array(z.string().regex(/^REQ-[a-f0-9]{12}$/)).max(30).optional(),
  risk: z.enum(["critical","high","normal"]).optional(),
  affectedPaths: z.array(z.string().min(1).max(240)).max(30).optional(),
};

export const assertionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("status"), value: z.number().int().min(100).max(599) }),
  z.object({ kind: z.literal("milliseconds"), value: z.number().int().positive().max(30_000) }),
  z.object({ kind: z.literal("exists"), field }),
  z.object({ kind: z.literal("equals"), field, value: z.json() }),
  z.object({ kind: z.literal("type"), field, value: z.enum(["string","number","boolean","object","array","null"]) }),
  z.object({ kind: z.literal("header"), field, value: z.string().max(4096) }),
  z.object({ kind: z.literal("schema"), value: z.record(z.string(), z.json()) }),
  z.object({ kind: z.literal("rule"), field, operator: z.enum(["gte","lte","contains"]), value: z.union([z.number(),z.string().max(512)]) }),
]);

export const apiCaseSchema = z.object({
  ...basicCase,
  kind: z.literal("api"),
  method: z.enum(["GET","POST","PUT","PATCH","DELETE"]),
  path: z.string().min(1).max(2048),
  query: pairs.optional(),
  headers: pairs.optional(),
  body: z.json().optional(),
  form: pairs.optional(),
  auth: z.discriminatedUnion("type", [
    z.object({ type: z.literal("bearer"), token: z.string().regex(/^\{\{(?:secret|var):[A-Za-z_]\w*\}\}$/) }),
    z.object({ type: z.literal("basic"), username: z.string().regex(/^\{\{secret:[A-Za-z_]\w*\}\}$/), password: z.string().regex(/^\{\{secret:[A-Za-z_]\w*\}\}$/) }),
    z.object({ type: z.literal("apiKey"), header: z.string().regex(/^[\w-]{1,64}$/), value: z.string().regex(/^\{\{secret:[A-Za-z_]\w*\}\}$/) }),
  ]).optional(),
  assertions: z.array(assertionSchema).min(1).max(30),
  extract: z.record(key, field).optional(),
}).strict().refine((test) => test.body === undefined || test.form === undefined, "Choose JSON or form data.");

const locator = z.object({ role:z.enum(["button","link","heading","textbox","checkbox","status","tab","region"]),name:z.string().min(1).max(140) });

const webStep = z.discriminatedUnion("action", [
  z.object({action:z.literal("pageText"),value:z.string().min(1).max(600)}),
  z.object({ action:z.literal("goto"), path:z.string().min(1).max(2048) }),
  z.object({ action:z.literal("url"), path:z.string().min(1).max(2048) }),
  z.object({ action:z.literal("fieldVisible"), label:field }),
  z.object({ action:z.literal("attribute"), label:field, name:z.literal("type"), value:z.string().min(1).max(64) }),
  z.object({ action:z.literal("click"), target:locator }),
  z.object({ action:z.literal("fill"), label:field, value:z.string().max(2048) }),
  z.object({ action:z.literal("visible"), target:locator }),
  z.object({ action:z.literal("text"), target:locator, value:z.string().min(1).max(512) }),
]);

export const webCaseSchema = z.union([
  z.object({ ...basicCase,kind:z.literal("web"),scenario:z.enum(["login","search","details","cart","checkout","order","payment","history","refund","availability"]) }).strict(),
  z.object({ ...basicCase,kind:z.literal("web"),steps:z.array(webStep).min(2).max(35) }).strict().refine((test) =>
    test.steps[0].action === "goto" && test.steps.some((step)=>["visible","text","pageText","url","attribute","fieldVisible"].includes(step.action)),
  "Browser cases must start with navigation and include an assertion."),
]);

export const caseSchema = z.union([apiCaseSchema, webCaseSchema]);
export type TestDefinition = z.infer<typeof caseSchema>;
export type ApiCase = z.infer<typeof apiCaseSchema>;
export type WebCase = z.infer<typeof webCaseSchema>;

export interface Environment {
  id: string;
  project_id: string;
  name: string;
  kind: string;
  api: string;
  website: string;
  variables: string;
  allow_writes: number;
}
export interface RunSnapshot {
  cases: TestDefinition[];
  environment: Environment;
  suiteName: string;
  timeout: number;
  profiles?: ("desktop" | "mobile")[];
}
export interface Result {
  id: string;
  name: string;
  status: "passed" | "failed" | "skipped";
  duration: number;
  profile?: string;
  assertions: { label: string; passed: boolean }[];
  statusCode?: number;
  size?: number;
  headers?: Record<string, string>;
  preview?: unknown;
  artifact?: string;
  trace?: string;
  message?: string;
}
export interface Run {
  id: string;
  project_id: string;
  environment_id: string;
  suite_id: string;
  schedule_id: string | null;
  slot: number | null;
  attempt: number;
  kind: "api" | "web" | "both";
  status: string;
  demo: number;
  snapshot: string;
  created: number;
  started: number | null;
  finished: number | null;
  results: string;
  error: string | null;
  build_ref?: string;
}
