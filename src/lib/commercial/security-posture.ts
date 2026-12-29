import { z } from "zod";
type Check={control:string;status:"PASS"|"FAIL"|"UNKNOWN"|"DISABLED";detail:string};
function exactHttps(value:string){
  try {const url=new URL(value);return url.protocol==="https:"&&!url.username&&!url.password&&!url.port&&url.origin===value;}
  catch{return false;}
}
const split=(value:string|undefined)=>value?.split(",").map(v=>v.trim()).filter(Boolean)??[];
export function securityPosture(env:Record<string,string|undefined>){
  const checks:Check[]=[];
  const add=(control:string,status:Check["status"],detail:string)=>checks.push({control,status,detail});
  add("HTTPS public origin",exactHttps(env.QA_PUBLIC_ORIGIN??"")?"PASS":"FAIL","Configuration must use an exact HTTPS origin; external TLS is not independently probed here.");
  const approved=split(env.QA_APPROVED_ORIGINS),writes=split(env.QA_SANDBOX_ORIGINS);
  const allowlistValid=approved.every(exactHttps)&&writes.every(exactHttps)&&writes.every(v=>approved.includes(v));
  add("Approved target policy",!allowlistValid?"FAIL":approved.length?"PASS":"DISABLED",
    "Only exact HTTPS origins are accepted; write origins must be a subset of read origins. Target ownership, DNS and staging isolation still require review.");
  const ci=[env.QA_CI_TOKEN,env.QA_CI_PROJECT_ID,env.QA_CI_ENVIRONMENT_ID,env.QA_CI_SUITE_IDS];
  if(ci.every(v=>!v?.trim()))add("Scoped CI integration","DISABLED","No CI credentials or scope configured.");
  else {
    const uuid=z.string().uuid();
    const suites=split(env.QA_CI_SUITE_IDS);
    const valid=Boolean((env.QA_CI_TOKEN??"").length>=32&&uuid.safeParse(env.QA_CI_PROJECT_ID).success&&uuid.safeParse(env.QA_CI_ENVIRONMENT_ID).success&&suites.length>0&&suites.every(v=>uuid.safeParse(v).success)&&new Set(suites).size===suites.length);
    add("Scoped CI integration",valid?"PASS":"FAIL","Checks presence, format and nonempty scope only. No credential value, identity or target is returned; protected GitHub environment remains an operator control.");
  }
  if(env.QA_SECRET_REFS?.trim()){
    let valid=false;
    try {const parsed=JSON.parse(env.QA_SECRET_REFS);valid=z.record(z.string().uuid(),z.record(z.string().regex(/^[A-Za-z_]\w*$/),z.string().min(1))).safeParse(parsed).success;}catch{/* never echo configuration */}
    add("Credential references",valid?"PASS":"FAIL","Structural validation only. Key material is never returned.");
  } else add("Credential references","DISABLED","No server secret aliases configured.");
  add("Tenant role and identity review","UNKNOWN","Current workspace uses administrator authentication. Independent enterprise RBAC, tenant isolation and SSO require separate implementation and security acceptance.");
  add("Off-host backup and recovery","UNKNOWN","Verify encrypted off-host copy, retention and restore rehearsal in an approved independent environment.");
  add("Supply chain and AI red team","UNKNOWN","Review CI evidence, dependency approval, protected environments and adversarial evaluation. This view does not scan or attest the running host.");
  return {checks,overall:checks.some(c=>c.status==="FAIL")?"FAIL" as const:"UNKNOWN" as const,releaseAllowed:false};
}
