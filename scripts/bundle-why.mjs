import { spawnSync } from "node:child_process";
import { existsSync, globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync } from "node:zlib";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const webDir = resolve(root, "apps/web");
const distDir = resolve(webDir, "dist");
const reportDir = resolve(webDir, ".size-report");

const PACKAGE_NAME = /^((?:@[^/]+\/)?[^/]+)/;
const PROJECT_ROOT = /^.*\/(apps|packages|services)\//;

const usage = `Explain what fills each built JS chunk, so a size change can be
turned into an optimization decision.

Usage: node scripts/bundle-why.mjs [options]

The command builds with hidden source maps and module stats, prints the top
packages and modules per chunk, and saves the raw stats to
apps/web/.size-report/ for the Rollup Visualizer viewer. The build artifacts
are removed afterwards; run \`pnpm size\` to restore a production build.

Options:
  --top <n>    Packages and modules to show per chunk (default: 10)
  --json       Print a machine-readable report
  --help       Show this message
`;

const argv = process.argv.slice(2);
const asJson = argv.includes("--json");

if (argv.includes("--help") || argv.includes("-h")) {
  console.log(usage);
  process.exit(0);
}

const topIndex = argv.indexOf("--top");
const topCount = topIndex === -1 ? 10 : Number(argv[topIndex + 1]);

if (!Number.isInteger(topCount) || topCount < 1) {
  console.error("bundle-why: --top expects a positive integer");
  process.exit(1);
}

const build = spawnSync("pnpm", ["--filter", "@app/web", "build"], {
  cwd: root,
  encoding: "utf8",
  env: { ...process.env, BUNDLE_ANALYZE: "1" },
  shell: process.platform === "win32",
});

if (build.status !== 0) {
  process.stdout.write(build.stdout ?? "");
  process.stderr.write(build.stderr ?? "");
  process.exit(build.status ?? 1);
}

const statsFiles = globSync("*/bundle-stats.json", { cwd: distDir });

if (statsFiles.length === 0) {
  console.error("bundle-why: the build produced no bundle stats");
  process.exit(1);
}

mkdirSync(reportDir, { recursive: true });

const outputs = [];

for (const statsFile of statsFiles) {
  const stats = JSON.parse(readFileSync(join(distDir, statsFile), "utf8"));
  const outputName = basename(dirname(statsFile));
  const reportFile = join(reportDir, `${outputName}.json`);

  writeFileSync(reportFile, `${JSON.stringify(stats)}\n`);

  const chunks = new Map();

  for (const meta of Object.values(stats.nodeMetas ?? {})) {
    for (const [chunkName, partUid] of Object.entries(meta.moduleParts ?? {})) {
      const part = stats.nodeParts?.[partUid];
      if (!part) {
        continue;
      }

      if (!chunks.has(chunkName)) {
        chunks.set(chunkName, new Map());
      }

      const modules = chunks.get(chunkName);
      modules.set(meta.id, (modules.get(meta.id) ?? 0) + part.renderedLength);
    }
  }

  const report = Array.from(chunks.entries(), ([chunkName, modules]) =>
    summarizeChunk(outputName, chunkName, modules, join(distDir, outputName, chunkName)),
  ).toSorted((left, right) => right.attributed - left.attributed);

  outputs.push({ output: outputName, report: reportFile, chunks: report });
}

if (asJson) {
  console.log(JSON.stringify({ outputs }, null, 2));
} else {
  printReport(outputs);
}

cleanArtifacts();

if (!asJson) {
  console.log(
    `\nRaw stats: ${reportDir.replace(`${root}/`, "")}/ — open them with ` +
      "https://btd.github.io/rollup-plugin-visualizer/",
  );
}

function summarizeChunk(outputName, chunkName, modules, file) {
  const attributed = [...modules.values()].reduce((sum, size) => sum + size, 0);
  const contents = existsSync(file) ? readFileSync(file) : undefined;

  const packageSizes = new Map();

  for (const [id, size] of modules) {
    const name = packageOf(id);
    packageSizes.set(name, (packageSizes.get(name) ?? 0) + size);
  }

  return {
    output: outputName,
    chunk: chunkName,
    minified: contents?.length ?? 0,
    brotli: contents ? brotliCompressSync(contents).length : 0,
    attributed,
    packages: rank(packageSizes, attributed),
    modules: rank(
      new Map(Array.from(modules, ([id, size]) => [shortModuleName(id), size])),
      attributed,
    ),
  };
}

function rank(sizes, total) {
  return [...sizes]
    .toSorted((left, right) => right[1] - left[1])
    .slice(0, topCount)
    .map(([name, size]) => ({
      name,
      size,
      share: total === 0 ? 0 : Number(((size / total) * 100).toFixed(1)),
    }));
}

// pnpm keeps packages under node_modules/.pnpm/<name>@<version>/node_modules/,
// so the package name is the segment after the last node_modules marker.
function packageOf(id) {
  if (!id.includes("/node_modules/")) {
    return id.startsWith("/") ? "project" : "virtual";
  }

  const afterLastMarker = id.split("/node_modules/").at(-1) ?? "";
  return afterLastMarker.match(PACKAGE_NAME)?.[1] ?? "unknown";
}

function shortModuleName(id) {
  if (!id.includes("/node_modules/")) {
    const projectPath = id.replace(PROJECT_ROOT, "$1/");
    return projectPath.startsWith("/") ? id : projectPath;
  }

  // Drop the pnpm version directory; keep the package name so a module line
  // reads as `tailwind-merge/dist/bundle-mjs.mjs`.
  return id.split("/node_modules/").at(-1) ?? id;
}

function printReport(results) {
  console.log("\nBundle attribution (analysis build; minified bytes from hidden source maps)\n");

  for (const { output, chunks } of results) {
    for (const chunk of chunks) {
      console.log(
        `${output} · ${chunk.chunk}\n` +
          `  chunk: ${formatSize(chunk.minified)} minified · ` +
          `${formatSize(chunk.brotli)} brotli · ` +
          `${formatSize(chunk.attributed)} attributed to modules\n`,
      );

      console.log("  packages");
      for (const entry of chunk.packages) {
        console.log(
          `    ${String(entry.share).padStart(5)}%  ${formatSize(entry.size).padStart(10)}  ${entry.name}`,
        );
      }

      console.log("  modules");
      for (const entry of chunk.modules) {
        console.log(
          `    ${String(entry.share).padStart(5)}%  ${formatSize(entry.size).padStart(10)}  ${entry.name}`,
        );
      }

      console.log("");
    }
  }
}

function formatSize(bytes) {
  if (bytes < 1000) {
    return `${bytes} B`;
  }

  return `${(bytes / 1000).toFixed(2)} kB`;
}

function cleanArtifacts() {
  for (const outputDir of globSync("*/", { cwd: distDir })) {
    const absolute = join(distDir, outputDir);

    for (const file of globSync("**/*.map", { cwd: absolute })) {
      rmSync(join(absolute, file));
    }

    rmSync(join(absolute, "bundle-stats.json"), { force: true });
    rmSync(join(absolute, "bundle-stats.md"), { force: true });
  }
}
