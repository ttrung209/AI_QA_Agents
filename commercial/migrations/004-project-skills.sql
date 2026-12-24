CREATE TABLE IF NOT EXISTS project_design_skills (
  project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  skill TEXT NOT NULL CHECK (skill IN ('document-grounded', 'functional'))
);
