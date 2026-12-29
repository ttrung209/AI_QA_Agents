-- Additive migration: existing suites, runs, reports and defects remain intact.
ALTER TABLE runs ADD COLUMN build_ref TEXT NOT NULL DEFAULT '';
CREATE INDEX runs_by_build ON runs(project_id, environment_id, build_ref, suite_id, created DESC);
CREATE TABLE requirement_revisions (
  project_id TEXT NOT NULL REFERENCES projects(id), digest TEXT NOT NULL,
  source TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(project_id,digest)
);
CREATE TABLE ai_generation_events (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id),
  created INTEGER NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL,
  prompt_version TEXT NOT NULL, source_digest TEXT NOT NULL, kind TEXT NOT NULL,
  skill TEXT NOT NULL, outcome TEXT NOT NULL, duration_ms INTEGER NOT NULL,
  drafts INTEGER NOT NULL, grounded INTEGER NOT NULL, gaps INTEGER NOT NULL
);
CREATE INDEX ai_events_by_project ON ai_generation_events(project_id,created DESC);
CREATE TABLE correlated_defects (
  project_id TEXT NOT NULL REFERENCES projects(id),
  fingerprint TEXT NOT NULL, defect_id TEXT NOT NULL REFERENCES defects(id),
  PRIMARY KEY(project_id,fingerprint)
);
CREATE TABLE defect_evidence (
  defect_id TEXT NOT NULL REFERENCES defects(id), run_id TEXT NOT NULL REFERENCES runs(id),
  case_id TEXT NOT NULL, profile TEXT NOT NULL,
  PRIMARY KEY(defect_id,run_id,case_id,profile)
);
CREATE TABLE ci_requests (
  project_id TEXT NOT NULL REFERENCES projects(id), request_key TEXT NOT NULL,
  run_id TEXT NOT NULL REFERENCES runs(id), PRIMARY KEY(project_id,request_key)
);
CREATE TABLE ai_eval_runs (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id),
  created INTEGER NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL,
  prompt_version TEXT NOT NULL, dataset_version TEXT NOT NULL,
  results TEXT NOT NULL, duration_ms INTEGER NOT NULL
);
