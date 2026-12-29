CREATE TABLE reviewed_eval_datasets (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id),
  version TEXT NOT NULL, digest TEXT NOT NULL, manifest TEXT NOT NULL,
  reviewer TEXT NOT NULL, created INTEGER NOT NULL,
  UNIQUE(project_id,version), UNIQUE(project_id,digest)
);
CREATE TABLE reviewed_eval_comparisons (
  id TEXT PRIMARY KEY, dataset_id TEXT NOT NULL REFERENCES reviewed_eval_datasets(id),
  baseline TEXT NOT NULL, candidate TEXT NOT NULL, judge TEXT NOT NULL,
  ratings TEXT NOT NULL, evidence TEXT NOT NULL, reviewer TEXT NOT NULL, created INTEGER NOT NULL
);
CREATE INDEX reviewed_eval_comparisons_by_dataset ON reviewed_eval_comparisons(dataset_id, created DESC);
