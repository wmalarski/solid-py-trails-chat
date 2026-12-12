import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");

const run = (command, args, cwd = root) => {
  const result = spawnSync(command, args, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32",
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
};

// 1. Build the Solid client and the gateway Worker.
run("pnpm", ["--filter", "@app/web", "build"]);

// 2. Deploy the Python service first. The gateway's CHAT binding target must
//    exist before the entry Worker is uploaded.
run("uv", ["run", "--project", "services/chat-python", "pywrangler", "deploy"]);

// 3. Deploy the public entry Worker last.
run("pnpm", ["exec", "wrangler", "deploy"], resolve(root, "apps/web"));
