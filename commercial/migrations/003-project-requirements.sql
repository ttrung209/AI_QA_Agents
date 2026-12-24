CREATE TABLE IF NOT EXISTS project_requirements (
  project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  source TEXT NOT NULL
);
