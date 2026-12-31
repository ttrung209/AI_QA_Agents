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
  test.steps.every(step => ["goto", "fill", "click", "visible", "text", "pageText", "url", "attribute", "fieldVisible"].includes(step.action)));

function mentionsLiteral(evidence: string, value: string | number | boolean | null) {
  const text = String(value);
  const escape = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp("(^|[\\s\"'`(\\[{,:])" + escape + "($|[\\s\"'`)\\]},:;.!?])").test(evidence);
}

function supportsDraft(test: TestDefinition, evidence: string) {
  if (test.kind === "web") {
    if (!("steps" in test)) return false;
    return test.steps.every(step => {
      if (step.action === "pageText") return evidence.includes(step.value);
      if (step.action === "fieldVisible") return evidence.includes(step.label);
      if (step.action === "attribute") return evidence.includes(step.label) && evidence.includes(step.name) && evidence.includes(step.value);
      if (step.action === "goto" || step.action === "url") return mentionsLiteral(evidence,step.path);
      if (step.action === "fill") return evidence.includes(step.label) && (step.value==="" || mentionsLiteral(evidence,step.value));
      if (step.action === "click" || step.action === "visible") return evidence.includes(step.target.name);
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
  const invalid = (error:z.ZodError) => {
    // Only report schema paths, never provider values, prompts or credentials.
    const paths=error.issues.slice(0,3).map(issue=>issue.path.map(part=>typeof part==="number"?part+1:String(part).replace(/[^a-zA-Z_]/g,"")).join(".")).join(", ");
    return new CommercialError(502,"AI draft format does not match the runner schema"+(paths?" near "+paths:"")+". No cases were saved. Generate again; if this repeats, report this message.");
  };
  if (skill === "functional") {
    const parsed = z.object({cases:z.array(testcase).min(1).max(40)}).safeParse(raw);
    if (!parsed.success) throw invalid(parsed.error);
    return {cases:parsed.data.cases.map(test => ({...test,id:id(),approved:false})), gaps:[] as string[]};
  }

  const parsed = z.object({
    cases:z.array(z.object({testcase,evidence:z.string().trim().min(1).max(600)})).max(40),
    gaps:z.array(z.string().trim().min(1).max(600)).max(30),
  }).safeParse(raw);
  if (!parsed.success) throw invalid(parsed.error);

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
