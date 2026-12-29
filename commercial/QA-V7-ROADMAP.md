# QA.AI V7 — review-only test maintenance workflow

A bounded evidence workflow starts with an actual failed browser run and exact
case/profile. An authenticated tester identifies the real failed read-only step
from evidence, reviews a sanitized accessibility excerpt, supplies its SHA-256
and attests matching route, profile and expected behavior. The server looks up
the immutable run definition in the selected project. It proposes only a unique,
visible, same-role name whose normalized text is unchanged. It abstains on
ambiguity, different semantics, an already-visible original, missing evidence,
clicks, fills, navigation and predefined fixture scenarios. The original
assertion value and action are preserved. No suite is edited or rerun, no
provider call made and no approval flag set. The excerpt digest is operator
attested; neither provenance nor exact failed step is automatically established
by historical run records.

Review the returned before/after, definition digest and fixture evidence. A
maintainer must separately edit the current suite, review its intent, approve and
run the full staging suite. Reject stale definitions or any behavior change.

This increment is the safe deterministic decision component, not a full autonomous
agent or MCP server. Next: sanitized step-indexed snapshots, evaluated semantic
matching, persisted proposal review, a single authorized read-only MCP tool
registry, trajectory evaluation, and a protected executor only for reviewed
non-production targets. Do not enable external agent access or write tools
before a separate permission, threat model and approval boundary.
