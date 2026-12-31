import { randomUUID } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

const migrations = [
  "001-commercial.sql",
  "002-worker-health.sql",
  "003-project-requirements.sql",
  "004-project-skills.sql",
  "005-quality-intelligence.sql",
  "006-repository-knowledge.sql",
  "007-reviewed-evaluations.sql",
  "008-ai-draft-jobs.sql",
];

const state = globalThis as typeof globalThis & { qaCommercialDb?: DatabaseSync };

export function db() {
  if (state.qaCommercialDb) return state.qaCommercialDb;
  if (process.env.VERCEL && !process.env.QA_DB_PATH) throw new Error("Commercial workspace requires persistent storage.");
  const path = resolve(process.env.QA_DB_PATH || ".commercial/data.sqlite");
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const connection = new DatabaseSync(path);
  chmodSync(path, 0o600);
  connection.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;");
  connection.exec("BEGIN IMMEDIATE");
  try {
    const { user_version } = connection.prepare("PRAGMA user_version").get() as { user_version: number };
    if (user_version > migrations.length) throw new Error("Commercial database schema is newer than this application.");
    for (let version = user_version; version < migrations.length; version++) {
      connection.exec(readFileSync(resolve("commercial/migrations", migrations[version]), "utf8"));
      connection.exec(`PRAGMA user_version=${version + 1}`);
    }
    connection.exec("COMMIT");
  } catch (error) {
    connection.exec("ROLLBACK");
    connection.close();
    throw error;
  }
  state.qaCommercialDb = connection;
  return connection;
}

export const id = randomUUID;
export const now = () => Date.now();

export function all<T>(sql: string, ...values: SQLInputValue[]) {
  return db().prepare(sql).all(...values) as T[];
}
export function get<T>(sql: string, ...values: SQLInputValue[]) {
  return db().prepare(sql).get(...values) as T | undefined;
}
export function write(sql: string, ...values: SQLInputValue[]) {
  return db().prepare(sql).run(...values);
}
export function transaction<T>(callback: () => T): T {
  db().exec("BEGIN IMMEDIATE");
  try {
    const result = callback();
    db().exec("COMMIT");
    return result;
  } catch (error) {
    db().exec("ROLLBACK");
    throw error;
  }
}

export class CommercialError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export function audit(actor: string, action: string, projectId: string | null = null) {
  write("INSERT INTO audit(actor,action,project_id,recorded) VALUES (?,?,?,?)", actor, action, projectId, now());
}
