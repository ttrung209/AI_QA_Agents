import assert from "node:assert/strict";
import test from "node:test";
import {securityPosture} from "../../src/lib/commercial/security-posture";
test("posture never returns credential, origins or target scope and never authorizes release",()=>{
  const secret="this-is-synthetic-secret-token-123456789";
  const result=securityPosture({QA_PUBLIC_ORIGIN:"https://qa.example",QA_APPROVED_ORIGINS:"https://staging.example",QA_SANDBOX_ORIGINS:"https://staging.example",
    QA_CI_TOKEN:secret,QA_CI_PROJECT_ID:"00000000-0000-4000-8000-000000000001",QA_CI_ENVIRONMENT_ID:"00000000-0000-4000-8000-000000000002",QA_CI_SUITE_IDS:"00000000-0000-4000-8000-000000000003"});
  assert.equal(result.overall,"UNKNOWN");assert.equal(result.releaseAllowed,false);
  assert.ok(!JSON.stringify(result).includes(secret));assert.ok(!JSON.stringify(result).includes("staging.example"));
});
test("invalid HTTPS, write origin policy or partial CI configuration fail",()=>{
  const result=securityPosture({QA_PUBLIC_ORIGIN:"http://qa.example",QA_APPROVED_ORIGINS:"https://staging.example",QA_SANDBOX_ORIGINS:"https://other.example",QA_CI_TOKEN:"partial"});
  assert.equal(result.overall,"FAIL");assert.equal(result.checks.filter(c=>c.status==="FAIL").length,3);
});
