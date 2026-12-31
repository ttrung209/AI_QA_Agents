CREATE TABLE ai_credentials (
 actor_id TEXT NOT NULL REFERENCES users(id), provider TEXT NOT NULL,
 encrypted TEXT NOT NULL, updated INTEGER NOT NULL,
 PRIMARY KEY(actor_id,provider)
);
CREATE TABLE ai_draft_jobs (
 id TEXT PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES users(id), project_id TEXT NOT NULL REFERENCES projects(id),
 source TEXT NOT NULL, kind TEXT NOT NULL, skill TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL,
 encrypted_key TEXT, status TEXT NOT NULL, result TEXT, error TEXT,
 created INTEGER NOT NULL, started INTEGER, finished INTEGER
);
CREATE UNIQUE INDEX ai_draft_one_active ON ai_draft_jobs(actor_id,project_id) WHERE status IN ('queued','generating','validating');
CREATE INDEX ai_draft_history ON ai_draft_jobs(actor_id,project_id,created DESC);
