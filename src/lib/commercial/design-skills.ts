import { z } from "zod";
import { CommercialError, get, id } from "./db";
import { apiCaseSchema, webCaseSchema, type TestDefinition } from "./definitions";

export const designSkillSchema = z.enum(["document-grounded", "functional"]);
export type DesignSkill = z.infer<typeof designSkillSchema>;

export function projectDesignSkill(projectId: string): DesignSkill {
  return get<{ skill: DesignSkill }>("SELECT skill FROM project_design_skills WHERE project_id=?", projectId)?.skill
    ?? "document-grounded";
}

const browserDraft = webCaseSchema.refine(test => "steps" in test &&
  test.steps.every(step => ["goto", "visible", "text"].includes(step.action)));

function mentionsLiteral(evidence: string, value: string | number | boolean | null) {
  const text = String(value);
  const escape = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp("(^|[\\s\"'`(\\[{,:])" + escape + "($|[\\s\"'`)\\]},:;.!?])").test(evidence);
}

function supportsDraft(test: TestDefinition, evidence: string) {
  if (test.kind === "web") {
    if (!("steps" in test)) return false;
    return test.steps.every(step => {
      if (step.action === "goto") return mentionsLiteral(evidence,step.path);
      if (step.action === "visible") return evidence.includes(step.target.name);
      if (step.action === "text") return evidence.includes(step.target.name) && evidence.includes(step.value);
      return false;
    });
  }
  return mentionsLiteral(evidence,test.method) && mentionsLiteral(evidence,test.path) &&
    test.assertions.every(assertion => {
      if ("field" in assertion && !evidence.includes(assertion.field)) return false;
      if ("value" in assertion && (assertion.value === null || ["string","number","boolean"].includes(typeof assertion.value))) {
        return mentionsLiteral(evidence,assertion.value as string | number | boolean | null);
      }
      return true;
    });
}

export function readDesignDraft(raw: unknown, source: string, kind: "api" | "web", skill: DesignSkill) {
  const testcase = kind === "api" ? apiCaseSchema : browserDraft;
  const invalid = () => new CommercialError(502, "The AI provider returned invalid test drafts. Try again with more specific requirements.");
  if (skill === "functional") {
    const parsed = z.object({cases:z.array(testcase).min(1).max(40)}).safeParse(raw);
    if (!parsed.success) throw invalid();
    return {cases:parsed.data.cases.map(test => ({...test,id:id(),approved:false})), gaps:[] as string[]};
  }

  const parsed = z.object({
    cases:z.array(z.object({testcase,evidence:z.string().trim().min(1).max(600)})).max(40),
    gaps:z.array(z.string().trim().min(1).max(600)).max(30),
  }).safeParse(raw);
  if (!parsed.success) throw invalid();

  const cases: TestDefinition[] = [];
  const gaps = [...parsed.data.gaps];
  for (const entry of parsed.data.cases) {
    if (!source.includes(entry.evidence) || !supportsDraft(entry.testcase,entry.evidence)) {
      gaps.push("A draft was withheld because its source excerpt is missing or does not contain the required test details.");
      continue;
    }
    cases.push({...entry.testcase,sourceEvidence:entry.evidence,id:id(),approved:false});
  }
  if (!cases.length && !gaps.length) gaps.push("The document does not provide enough detail for an executable test.");
  return {cases,gaps:[...new Set(gaps)]};
}
