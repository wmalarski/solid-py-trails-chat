#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Adds components through the Solid UI CLI and then moves the generated files
 * into the folder-per-component layout the package uses.
 *
 * The CLI always writes `src/components/ui/<name>.tsx` because its config has
 * no folder option, so this wrapper is the supported way to add a component.
 */
const packageRoot = fileURLToPath(new URL("..", import.meta.url));
const uiDir = path.join(packageRoot, "src/components/ui");
const args = process.argv.slice(2);

if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
  console.log(
    [
      "Usage: pnpm ui:add <component> [...components] [solidui-cli add options]",
      "",
      "Runs `solidui-cli add` and moves the generated source into",
      "src/components/ui/<component>/, adding its package export.",
    ].join("\n"),
  );
  process.exit(args.length === 0 ? 1 : 0);
}

const cli = spawnSync("pnpm", ["dlx", "solidui-cli@latest", "add", ...args], {
  cwd: packageRoot,
  stdio: "inherit",
});

if (cli.error) {
  throw cli.error;
}

if (cli.status !== 0) {
  process.exit(cli.status ?? 1);
}

const flatFiles = readdirSync(uiDir, { withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => entry.name);

// The CLI only writes component sources, but include collocated stories and
// tests too in case an interrupted run left them at the top level.
const collocatedSource = /\.(?:stories|a11y\.test|test)\.tsx$/u;
const generatedSources = flatFiles.filter(
  (file) => file.endsWith(".tsx") && !collocatedSource.test(file),
);

for (const source of generatedSources) {
  const name = source.slice(0, -".tsx".length);
  const componentDir = path.join(uiDir, name);
  const relatedFiles = flatFiles.filter((file) => file === source || file.startsWith(`${name}.`));

  mkdirSync(componentDir, { recursive: true });

  for (const file of relatedFiles) {
    const destination = path.join(componentDir, file);
    renameSync(path.join(uiDir, file), destination);
    console.log(`Moved src/components/ui/${file} -> src/components/ui/${name}/${file}`);
  }

  const entrypoint = path.join(componentDir, "index.ts");
  if (!existsSync(entrypoint)) {
    writeFileSync(entrypoint, `export * from "./${name}";\n`);
    console.log(`Wrote src/components/ui/${name}/index.ts`);
  }
}

const packageJsonPath = path.join(packageRoot, "package.json");
const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8"));
const componentNames = readdirSync(uiDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

const exportsMap = packageJson.exports ?? {};
for (const name of componentNames) {
  const target = `./src/components/ui/${name}/index.ts`;
  const subpath = `./${name}`;
  exportsMap[subpath] ??= { types: target, default: target };
}

// Keep component subpaths alphabetical, then leave the non-component exports in
// their existing order at the end of the map.
const nonComponentExports = ["./cn", "./icons", "./styles.css"];
const componentExports = Object.keys(exportsMap)
  .filter((subpath) => !nonComponentExports.includes(subpath))
  .sort();
const orderedExports = {};

for (const subpath of componentExports) {
  orderedExports[subpath] = exportsMap[subpath];
}
for (const subpath of nonComponentExports) {
  if (subpath in exportsMap) {
    orderedExports[subpath] = exportsMap[subpath];
  }
}
for (const subpath of Object.keys(exportsMap)) {
  orderedExports[subpath] ??= exportsMap[subpath];
}

packageJson.exports = orderedExports;
writeFileSync(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`);
