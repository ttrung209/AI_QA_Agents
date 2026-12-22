import { get, now, write } from "./db";

export function recordWorkerHealth() {
  write(`INSERT INTO worker_health (id,last_seen) VALUES (1,?)
    ON CONFLICT(id) DO UPDATE SET last_seen=excluded.last_seen`, now());
}

export function workerIsReady() {
  const worker = get<{ last_seen: number }>("SELECT last_seen FROM worker_health WHERE id=1");
  return Boolean(worker && worker.last_seen >= now() - 25_000);
}
