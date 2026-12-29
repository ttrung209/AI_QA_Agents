# Enterprise observability increment

The Prometheus-compatible aggregate endpoint is disabled unless a distinct,
random 32–256-character URL-safe QA_METRICS_TOKEN is configured server-side.
It requires the exact Bearer token, rejects reuse of the CI token, returns
no project names/IDs, paths, source, prompts, user identifiers, credentials or
untrusted label values. Never publish the token or use an admin password.
Set the token only under an operator-approved secret distribution policy.
The existing public readiness endpoint is unchanged.

Example collector config and conservative alert rules are provided. The
collector must validate TLS, protect the token file and be reachable only
by authorized operators. These files provision nothing and do not start
scraping. Use promtool check config/rules in the authorized deployment
environment before enabling; no network calls are needed for unit tests.

All record counts are **gauges** of retained records, not request counters,
and demo records are separate. A missing heartbeat does not emit a fabricated
age; readiness is zero. Queue age is diagnostic, not an application SLO.
Database queries are read-only aggregates; for very large datasets introduce
indexed rollups and benchmark scrape overhead. Do not interpret these as
distributed tracing, latency histograms, or an error budget. OpenTelemetry,
collector/Grafana deployment and protected SLOs require infrastructure
acceptance, workload limits and independently validated instrumentation.

Import grafana-dashboard.json into an approved Grafana instance and select the
authorized Prometheus data source; no default external datasource is configured.
The optional bounded-health-smoke.k6.js uses a single VU for 15 seconds against
an explicitly provided disposable loopback target. Its one-second p95 is a
sample smoke threshold, not a production SLO. It neither generates user traffic
nor tests the worker/target throughput. Run only on the isolated fixture, never
against the public deployment. Validate these templates with the installed
collector/Grafana/k6 versions before enabling them.
