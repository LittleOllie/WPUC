#!/usr/bin/env node
import * as esbuild from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const outdir = join(root, "site/dist");
const watch = process.argv.includes("--watch");

function writeBuildStamp() {
  const stamp = String(Date.now());
  writeFileSync(join(root, "site/build-stamp.js"), `export const BUILD_STAMP = "${stamp}";\n`);
  writeFileSync(
    join(root, "site/build-stamp-inline.js"),
    `window.__FG_BUILD_STAMP__="${stamp}";\n`,
  );
  const indexPath = join(root, "site/index.html");
  let html = readFileSync(indexPath, "utf8");
  const next = html.replace(
    /build-stamp-inline\.js\?v=\d+/,
    `build-stamp-inline.js?v=${stamp}`,
  );
  if (next !== html) {
    writeFileSync(indexPath, next);
  }
  return stamp;
}

mkdirSync(outdir, { recursive: true });

const ctx = await esbuild.context({
  entryPoints: [join(root, "site/src/js/app.js")],
  bundle: true,
  format: "esm",
  platform: "browser",
  target: ["es2020"],
  outfile: join(outdir, "app.js"),
  sourcemap: true,
  minify: !watch,
  logLevel: "info",
});

if (watch) {
  await ctx.rebuild();
  const stamp = writeBuildStamp();
  console.log("Built site/dist/app.js", `(stamp ${stamp})`);
  await ctx.watch();
  console.log("Watching site/src/js → site/dist/app.js");
} else {
  await ctx.rebuild();
  await ctx.dispose();
  const stamp = writeBuildStamp();
  console.log("Built site/dist/app.js", `(stamp ${stamp})`);
}
