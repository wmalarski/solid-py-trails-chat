// Format and lint the Python files that `vp staged` passes on the command line.
// The full workspace check lives in `pnpm check:py`.
import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const files = process.argv.slice(2);

if (files.length === 0) {
  process.exit(0);
}

// Git hooks inherit the caller's PATH. Editors and other GUI-launched commits
// often miss `~/.local/bin`, where the uv installer puts the binary, so look in
// the usual install locations before giving up.
const findUv = () => {
  const candidates = [
    "uv",
    join(homedir(), ".local", "bin", "uv"),
    join(homedir(), ".cargo", "bin", "uv"),
    "/opt/homebrew/bin/uv",
    "/usr/local/bin/uv",
  ];

  for (const candidate of candidates) {
    const result = spawnSync(candidate, ["--version"], { stdio: "ignore" });
    if (!result.error) {
      return candidate;
    }
  }

  return null;
};

const uv = findUv();

if (uv === null) {
  console.warn(
    "lint-python: could not find `uv`; skipping Python formatting. " +
      "Run `pnpm check:py` once uv is on PATH.",
  );
  process.exit(0);
}

// `--frozen` keeps a commit hook from rewriting uv.lock mid-stash, and makes a
// stale lock fail loudly instead of silently changing the working tree.
const commands = [
  ["ruff", "check", "--fix", ...files],
  ["ruff", "format", ...files],
];

for (const args of commands) {
  const result = spawnSync(uv, ["run", "--frozen", "--project", "services/chat-python", ...args], {
    cwd: root,
    stdio: "inherit",
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}
