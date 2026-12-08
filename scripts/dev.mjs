import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const children = [
  spawn("pnpm", ["--filter", "@app/web", "dev"], { cwd: root, stdio: "inherit" }),
  spawn("uv", ["run", "--project", "services/chat-python", "pywrangler", "dev"], {
    cwd: root,
    stdio: "inherit",
  }),
];

let shuttingDown = false;

const shutdown = (code) => {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  for (const child of children) {
    child.kill("SIGTERM");
  }
  process.exit(code);
};

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

for (const child of children) {
  child.on("exit", (code) => {
    if (!shuttingDown && code !== 0) {
      shutdown(code ?? 1);
    }
  });
}
