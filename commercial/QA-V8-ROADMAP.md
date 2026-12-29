# QA.AI V8 — performance regression evidence

The Reports panel compares case duration samples from two exact builds in the
same project, current suite and environment. Only matching full-suite snapshots
and required profiles count as comparable; failures are reported separately and
timing percentiles use successful samples. Explicit missing evidence, skipped
checks, changed definitions/environments and synthetic demos cannot pass a
production release decision. This is a read-only historical diagnostic; it
does not generate load, contact an environment, spend provider tokens or
authorize release.

The proposed policy uses nearest-rank p50/p95/p99, minimum 20 successful timings
per build/profile for p95 and 100 for p99; regression if p95 rises by both >20%
and >50 ms, or the failure rate increases. The latest 100 runs per build are
examined. This is a heuristic, not a statistical significance test. Case
duration includes automation overhead and is NOT network latency, user-perceived
latency, throughput, resource saturation, or an SLO. Use a controlled load
environment for those measurements.

Future acceptance: approved isolated load environment and workload budget;
Locust/k6, OpenTelemetry trace context, Prometheus/Grafana or approved
observability backend, SLO/error-budget policy, correlated RCA, confidence
intervals, scale sampling and test-safe retention. Do not start stress/chaos
testing against production or a third party without an explicit target and
budget.
