import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const port = Number(process.env.QA_LOCAL_PORT || "3210");
if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  console.error("Set QA_LOCAL_PORT to an integer between 1024 and 65535.");
  process.exit(1);
}

process.umask(0o077);
const cwd = fileURLToPath(new URL("../../", import.meta.url));
const host = "127.0.0.1";
const origin = `http://${host}:${port}`;
const env = { ...process.env, QA_PUBLIC_ORIGIN: origin };
const options = { cwd, env, stdio: "inherit" };

const services = [
  ["Workspace", spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", host, "-p", String(port)], options)],
  ["Worker", spawn(process.execPath, ["--import", "tsx", "commercial/worker.ts"], options)],
];

let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const [, child] of services) {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
  }
}

for (const [name, child] of services) {
  child.once("error", error => {
    console.error(`${name}: ${error.message}`);
    stop(1);
  });
  child.once("exit", (code, signal) => {
    if (!stopping) console.error(`${name} stopped (${code ?? signal}).`);
    stop(code || 1);
  });
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
console.log(`QA Workspace and worker starting at ${origin}`);
