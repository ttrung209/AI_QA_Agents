import { createHash } from "node:crypto";
import { all, get, now, write } from "./db";
import type { TestDefinition } from "./definitions";

export const hash = (value: string) => createHash("sha256").update(value).digest("hex");

/** Paragraphs are candidate requirements, not a claim of semantic completeness. */
export function requirementBlocks(source: string) {
  return [...new Set(source.split(/\n\s*\n/).map(part => part.trim()).filter(Boolean))]
    .map(text => ({ id: "REQ-" + hash(text).slice(0,12), text }));
}

export function rememberRequirement(projectId: string, source: string) {
  const digest = hash(source);
  if (source) write("INSERT OR IGNORE INTO requirement_revisions VALUES (?,?,?,?)",projectId,digest,source,now());
  return digest;
}

export function linkedDrafts(source: string, cases: TestDefinition[]): TestDefinition[] {
  const version = hash(source);
  const blocks = requirementBlocks(source);
  return cases.map(test => {
    const links = test.sourceEvidence ? blocks.filter(block => block.text.includes(test.sourceEvidence!)).map(block => block.id) : [];
    return {...test, sourceVersion:version, requirementIds:links};
  });
}

export function traceability(projectId: string) {
  const source = get<{source:string}>("SELECT source FROM project_requirements WHERE project_id=?",projectId)?.source ?? "";
  const sourceVersion = hash(source);
  const cases = all<{id:string; name:string; cases:string}>("SELECT id,name,cases FROM suites WHERE project_id=?",projectId)
    .flatMap(suite => (JSON.parse(suite.cases) as TestDefinition[]).map(test=>({test,suiteId:suite.id,suiteName:suite.name})));
  const requirements = requirementBlocks(source).map(block => {
    const links = cases.filter(({test}) => test.sourceVersion===sourceVersion &&
      test.requirementIds?.includes(block.id) && test.sourceEvidence && block.text.includes(test.sourceEvidence))
      .map(({test,suiteId,suiteName})=>({id:test.id,name:test.name,kind:test.kind,approved:test.approved,suiteId,suiteName}));
    return {...block,links,covered:links.some(test=>test.approved)};
  });
  return {sourceVersion, requirements, revisions:all<{digest:string;created:number}>(
    "SELECT digest,created FROM requirement_revisions WHERE project_id=? ORDER BY created DESC LIMIT 20",projectId),
    staleCases:cases.filter(({test})=>test.sourceVersion && test.sourceVersion!==sourceVersion).length,
    approvedLinked:requirements.filter(req=>req.covered).length};
}
