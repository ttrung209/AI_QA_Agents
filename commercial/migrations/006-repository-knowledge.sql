-- A curated, project-scoped repository snapshot, never a live filesystem or network mount.
CREATE TABLE repository_snapshots (
  project_id TEXT PRIMARY KEY REFERENCES projects(id), revision TEXT NOT NULL, created INTEGER NOT NULL
);
CREATE TABLE repository_files (
  project_id TEXT NOT NULL REFERENCES repository_snapshots(project_id) ON DELETE CASCADE,
  path TEXT NOT NULL, source TEXT NOT NULL,
  PRIMARY KEY(project_id,path)
);
CREATE TABLE ai_request_usage (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id),
  created INTEGER NOT NULL, operation TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL,
  outcome TEXT NOT NULL, duration_ms INTEGER NOT NULL, input_tokens INTEGER,
  output_tokens INTEGER, total_tokens INTEGER, estimated_usd REAL
);
CREATE INDEX ai_usage_by_project ON ai_request_usage(project_id,created DESC);
