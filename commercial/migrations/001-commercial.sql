CREATE TABLE customers (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, logo TEXT NOT NULL, contact TEXT NOT NULL,
  email TEXT NOT NULL, country TEXT NOT NULL, timezone TEXT NOT NULL,
  status TEXT NOT NULL, notes TEXT NOT NULL, demo INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','customer'))
);
CREATE TABLE sessions (
  hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  expires INTEGER NOT NULL
);
CREATE TABLE invitations (
  hash TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), email TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE TABLE projects (
  id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id),
  name TEXT NOT NULL, description TEXT NOT NULL, website TEXT NOT NULL, api TEXT NOT NULL,
  status TEXT NOT NULL, created TEXT NOT NULL, min_pass_rate INTEGER NOT NULL DEFAULT 95,
  specification TEXT NOT NULL DEFAULT ''
);
CREATE TABLE memberships (
  project_id TEXT NOT NULL REFERENCES projects(id), user_id TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY (project_id,user_id)
);
CREATE TABLE environments (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), name TEXT NOT NULL,
  kind TEXT NOT NULL, api TEXT NOT NULL, website TEXT NOT NULL, variables TEXT NOT NULL,
  allow_writes INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE suites (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id),
  name TEXT NOT NULL, kind TEXT NOT NULL, tag TEXT NOT NULL, cases TEXT NOT NULL
);
CREATE TABLE schedules (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id),
  environment_id TEXT NOT NULL REFERENCES environments(id), suite_id TEXT NOT NULL REFERENCES suites(id),
  name TEXT NOT NULL, cron TEXT NOT NULL, timezone TEXT NOT NULL, enabled INTEGER NOT NULL,
  retries INTEGER NOT NULL, timeout INTEGER NOT NULL, report INTEGER NOT NULL,
  next_at INTEGER NOT NULL, last_at INTEGER
);
CREATE TABLE runs (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id),
  environment_id TEXT NOT NULL REFERENCES environments(id), suite_id TEXT NOT NULL REFERENCES suites(id),
  schedule_id TEXT REFERENCES schedules(id), slot INTEGER, attempt INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL, status TEXT NOT NULL, demo INTEGER NOT NULL, snapshot TEXT NOT NULL,
  created INTEGER NOT NULL, started INTEGER, finished INTEGER, workflow_id TEXT,
  results TEXT NOT NULL DEFAULT '[]', error TEXT,
  UNIQUE(schedule_id,slot,attempt)
);
CREATE INDEX runs_by_project ON runs(project_id,created DESC);
CREATE INDEX runs_pending ON runs(status,created);
CREATE TABLE reports (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), title TEXT NOT NULL,
  status TEXT NOT NULL, created INTEGER NOT NULL, snapshot TEXT NOT NULL, pdf BLOB
);
CREATE TABLE defects (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id),
  run_id TEXT NOT NULL REFERENCES runs(id), case_id TEXT NOT NULL, title TEXT NOT NULL,
  severity TEXT NOT NULL, classification TEXT NOT NULL, approved INTEGER NOT NULL, status TEXT NOT NULL,
  UNIQUE(run_id,case_id)
);
CREATE TABLE audit (
  id INTEGER PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL,
  project_id TEXT REFERENCES projects(id), recorded INTEGER NOT NULL
);
CREATE TABLE workspace_imports (
  project_id TEXT NOT NULL REFERENCES projects(id), digest TEXT NOT NULL, snapshot TEXT NOT NULL,
  created INTEGER NOT NULL, PRIMARY KEY(project_id,digest)
);
CREATE TABLE ai_cache (
  project_id TEXT NOT NULL REFERENCES projects(id), digest TEXT NOT NULL, cases TEXT NOT NULL,
  PRIMARY KEY(project_id,digest)
);
CREATE TABLE auth_attempts (
  bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL
);
