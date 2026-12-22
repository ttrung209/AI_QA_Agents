CREATE TABLE worker_health (
  id INTEGER PRIMARY KEY CHECK(id=1),
  last_seen INTEGER NOT NULL
);
