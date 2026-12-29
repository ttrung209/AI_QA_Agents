# Enterprise operations acceptance

## Monitoring

`observability/compose.yaml` binds Grafana to 127.0.0.1:3300 and Prometheus
to 127.0.0.1:9090. Each service is limited to 256 MB RAM and 0.35 CPU.
Prometheus retains seven days and at most 512 MB of metrics. These are
initial operating defaults; monitor OOMs and disk usage before raising them.
No alert delivery channel is configured: evaluated alert rules alone do not
notify an operator. An owner must select a notification destination.

Activate with the actual protected runtime env file. The script creates
private credentials under /root/qa-observability-secrets and saves the previous
runtime config there before appending QA_METRICS_TOKEN. It does not print
credentials. The containing directory is root-only; individual mounted secret
files are readable by the non-root container process. Never publish that folder.

Use an authorized SSH tunnel from the operator workstation to ports 3300 and
9090. Grafana username is qaadmin. Retrieve the password privately in the root
console, or transfer directly to an approved password manager. Verify both health
endpoints, the qa_workspace scrape target UP and dashboard queries returning
metrics. Anonymous metric access must return 401 after activation. Record actual
resolved image digests. Images are official pinned release tags resolved to
immutable digests on the VPS; this does not replace vulnerability scanning.

## Offsite backup

Choose an independent approved S3-compatible, SFTP or HTTPS restic repository.
Initialize it separately with an independently recoverable password. Keep a
second copy of the recovery password outside the production VPS. Define the
bucket/server, region, credentials, retention, budget and responsible owner
before enabling an automated schedule. Do not send credentials in chat.

`offsite-verified-backup.sh SNAPSHOT PRIVATE_CONFIG` requires an existing verified
quiesced snapshot, a root-owned mode 600 config, and an installed official restic.
The config exports RESTIC_REPOSITORY, RESTIC_PASSWORD_FILE and backend credentials
if applicable. The script uploads only the selected snapshot, checks all remote
data, restores the exact new snapshot into an isolated directory and compares
records and artifacts. It never deletes old snapshots or applies a guessed
retention policy. Full remote verification transfers data and can incur egress
costs. Inspect and securely remove successful restore copies under a documented
retention policy. A local snapshot or an untested remote upload is not a completed
recovery acceptance test.

## Mobile production smoke

`run-authenticated-smoke-v10.sh` checks the running V10 image and exact test
script hash before prompting for private credentials. Login diagnostics print
only status codes and fixed phase names. It runs independent 1440x900 desktop
and 390x844 mobile Chromium contexts, navigates the existing synthetic demo and
logs out. It does not save browser sessions or mutate business records. Actual
device Safari/Android testing is separate. CI fixture results and live production
results must be reported separately.

## Subsequent acceptance milestones

1. Finish live authenticated mobile smoke and monitoring scrape/dashboard health.
2. Provision approved offsite destination, restore drill, then schedule and alerting.
3. Add independent recovery access, backup age monitoring and tested incident runbook.
4. Add enterprise identity and project authorization with tenant isolation tests.
5. Add incremental repository indexing and evaluated neural retrieval.
6. Add scoped agent tools, approval records and trajectory evaluation.
7. Add distributed traces, controlled load workloads and measured SLOs.

Milestones 4–7 are not implemented by these operational scripts.
