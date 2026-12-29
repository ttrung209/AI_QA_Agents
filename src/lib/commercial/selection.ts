import type {TestDefinition} from "./definitions";

/** Conservative selection is only a recommendation. It never runs or approves tests. */
export function selectByImpact(cases:TestDefinition[],changedPaths:string[]) {
  const approved=cases.filter(test=>test.approved);
  const valid=changedPaths.map(path=>path.trim()).filter(Boolean);
  const stateful=approved.some(test=>test.kind==="api" && (test.method!=="GET" || test.auth || test.extract));
  const matches=(test:TestDefinition,path:string)=>test.affectedPaths?.some(prefix=>path===prefix || path.startsWith(prefix.endsWith("/")?prefix:prefix+"/"));
  // Unknown changes, unmapped tests or stateful chains require the full approved suite.
  if (!valid.length || stateful || valid.some(path=>!approved.some(test=>matches(test,path))) ||
      approved.some(test=>!test.affectedPaths?.length && test.risk!=="critical")) {
    return {mode:"full" as const,caseIds:approved.map(test=>test.id),reason:"Unknown impact or stateful dependencies; full approved suite required."};
  }
  return {mode:"targeted" as const,caseIds:approved.filter(test=>test.risk==="critical" || valid.some(path=>matches(test,path))).map(test=>test.id),
    reason:"Explicit changed-path links plus critical cases. Review before running; a full suite is still required for the release gate."};
}
