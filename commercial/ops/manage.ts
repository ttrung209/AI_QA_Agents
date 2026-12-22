import { chmod, cp, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import { bootstrapAdmin } from "../../src/lib/commercial/auth";
import { db } from "../../src/lib/commercial/db";

async function main() {
  process.umask(0o077);
  const [command, argument] = process.argv.slice(2);
  if (command === "bootstrap") {
    if (!argument || process.stdin.isTTY) throw new Error("Pass admin email as an argument and pipe a password to stdin.");
    let secret = "";
    for await (const chunk of process.stdin.setEncoding("utf8")) {
      secret += chunk;
      if (secret.length > 260) throw new Error("Bootstrap password input is too large.");
    }
    await bootstrapAdmin(argument, secret.trim());
    console.log("Admin bootstrap complete. Existing accounts were preserved.");
    return;
  }
  if (command !== "backup" || !argument) throw new Error("Use bootstrap EMAIL or backup DESTINATION_DIRECTORY.");
  const target = resolve(argument);
  await mkdir(target, { mode: 0o700 });
  const snapshot = resolve(target, "workspace.sqlite");
  await backup(db(), snapshot);
  await chmod(snapshot, 0o600);
  const copy = new DatabaseSync(snapshot, { readOnly: true });
  try {
    const result = copy.prepare("PRAGMA integrity_check").get();
    if (result?.integrity_check !== "ok") throw new Error("Backup integrity check failed.");
  } finally {
    copy.close();
  }
  const artifacts = resolve(process.env.QA_ARTIFACT_DIR || ".commercial/artifacts");
  await cp(artifacts, resolve(target, "artifacts"), { recursive: true, errorOnExist: true, force: false })
    .catch((error: NodeJS.ErrnoException) => { if (error.code !== "ENOENT") throw error; });
  console.log("Database backup verified.");
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Commercial operation failed.");
  process.exitCode = 1;
});
