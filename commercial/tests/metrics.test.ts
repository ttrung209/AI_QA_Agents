import assert from "node:assert/strict";
import test from "node:test";
import {metricAccess,renderMetrics} from "../../src/lib/commercial/metrics";
test("metrics disabled by default, invalid or duplicated scope token; exact Bearer auth only",()=>{
  const token="A".repeat(48);
  assert.equal(metricAccess({},null),404);
  assert.equal(metricAccess({QA_METRICS_TOKEN:"short"},null),404);
  assert.equal(metricAccess({QA_METRICS_TOKEN:token,QA_CI_TOKEN:token},"Bearer "+token),404);
  assert.equal(metricAccess({QA_METRICS_TOKEN:token},"Bearer "+token),200);
  assert.equal(metricAccess({QA_METRICS_TOKEN:token},"Bearer "+"B".repeat(48)),401);
  assert.equal(metricAccess({QA_METRICS_TOKEN:token},token),401);
});
test("stable bounded metrics distinguish demo/live, omit untrusted labels, and signal missing heartbeat",()=>{
  const data={sampledAt:100000,heartbeat:80000,counts:[{demo:0,status:"Passed",count:2},{demo:1,status:"Failed",count:4},{demo:1,status:"secret\nlabel",count:1}],queue:[{demo:0,oldest:40000}]};
  const metrics=renderMetrics(data);
  assert.match(metrics,/qa_worker_ready 1/);
  assert.match(metrics,/qa_worker_heartbeat_age_seconds 20/);
  assert.match(metrics,/qa_retained_run_records\{scope="live",state="passed"\} 2/);
  assert.match(metrics,/qa_retained_run_records\{scope="demo",state="failed"\} 4/);
  assert.match(metrics,/qa_retained_run_records\{scope="demo",state="other"\} 1/);
  assert.match(metrics,/qa_oldest_queued_run_age_seconds\{scope="live"\} 60/);
  assert.ok(!metrics.includes("secret"));
  const missing=renderMetrics({...data,heartbeat:null});
  assert.match(missing,/qa_worker_ready 0/);
  assert.match(missing,/qa_worker_heartbeat_known 0/);
  assert.doesNotMatch(missing,/^qa_worker_heartbeat_age_seconds [0-9]/m);
  assert.match(renderMetrics({...data,heartbeat:101000}),/qa_worker_ready 0/);
});
