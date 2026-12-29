# QA.AI V5 — reviewed AI evaluation and promotion evidence

This increment adds immutable, per-project golden case manifests and reviewed
paired baseline/candidate results. It retains the existing built-in smoke
evaluation and provider usage history. It does not change provider configuration,
call an external model, or silently promote a candidate.

## Operator workflow
1. Maintain synthetic or sanitized evaluation cases in an approved evidence
   repository; compute SHA-256 over the exact canonical fixture content. Review
   each case independently and include groundedness, relevance, abstention,
   schema, security and tool-policy categories with critical cases.
2. Under AI quality, import a versioned manifest of case IDs, categories,
   severity and SHA-256 digests. Confirm review; the stored manifest is immutable.
3. Run pinned baseline and candidate on exactly the same cases in an isolated
   evaluation environment. Independently review both outputs against a documented
   rubric and run the pinned judge. Import all paired human and judge verdicts.
   Version IDs should include provider/model, prompt and tool configuration
   revisions (use a digest identifier when necessary). Raw documents, responses
   and personal data must stay in the approved evidence repository.
4. Review paired regressions, per-category pass counts and judge confusion matrix.
   PASS is a necessary evidence signal only. Obtain human release approval,
   verify fixture/output provenance externally, and execute a separately
   controlled model change (shadow, canary, rollback).
5. Archive evidence externally according to organizational retention policy.

## Local policy (reviewed-promotion-v1)
20 or more cases; critical security AND tool-policy cases; at least five human
positive and five human negative verdicts across the paired outputs; 90% candidate
human pass rate; 90% judge agreement; at most 10% judge false-accept rate;
zero paired regressions, critical candidate failures and critical false accepts.
Missing coverage is UNKNOWN, blockers are BLOCKED, all checks satisfied is PASS.
An undefined denominator is null, never zero or 100%. A small curated sample
is not a statistically calibrated model benchmark; the thresholds are proposed
defaults, not a claim that a model is safe or accurate on production inputs.

## Boundaries and subsequent work
The authenticated admin submits attestations, not independently verified
cryptographic evidence or a separate reviewer identity. This cannot establish
dataset representativeness or fairness, detect prompt/model drift automatically,
run live multi-provider shadow comparisons, or deploy model registry changes.
Production promotion must remain a separate protected approval; later increments
should add signed eval artifact imports, independent review, cohort metrics and
confidence intervals, scheduled evidence collection, retention and model drift.
