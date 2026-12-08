#!/usr/bin/env node
/**
 * Live Featured ownership + grid + export smoke (no preview fixture).
 * FG_WALLET required. FG_BASE optional (default http://127.0.0.1:8790).
 * FG_SKIP_GIF=1 to skip animation exports.
 */
import { chromium } from "playwright";
import { writeFileSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const base = process.env.FG_BASE || "http://127.0.0.1:8790";
const wallet = process.env.FG_WALLET || "";
const skipGif = process.env.FG_SKIP_GIF === "1";

if (!wallet) {
  console.error("Set FG_WALLET=0x…");
  process.exit(1);
}

const report = {
  wallet,
  base,
  pickMs: 0,
  featuredChecks: null,
  grid: false,
  png: null,
  gif: null,
  mp4: null,
};

function gifSignatureOk(buf) {
  return buf.length > 6 && buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46;
}

async function dismissShareOverlay(page) {
  await page.evaluate(() => {
    document.querySelectorAll(".flexgrid-share-overlay").forEach((el) => el.remove());
  });
}

const browser = await chromium.launch();
const page = await browser.newPage();
const t0 = Date.now();

await page.goto(`${base}/?disclaimer=1`, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.evaluate(() => window.flexgridDismissDisclaimer?.());
await page.locator(".fg-wallet-row-input").first().fill(wallet);
await page.waitForSelector("#fgContinueWallet:not([disabled])", { timeout: 20000 });
await page.click("#fgContinueWallet");
await page.waitForSelector("#fg-pane-pick:not([hidden])", { timeout: 20000 });
report.pickMs = Date.now() - t0;

await page.waitForSelector(".fg-gallery-tile", { timeout: 10000 });
report.featuredTileCount = await page.locator(".fg-gallery-tile").count();

const bearish = page.locator(".fg-gallery-tile", { hasText: "BEARISH" }).first();
if (await bearish.count()) await bearish.click();
else await page.locator(".fg-gallery-tile").first().click();

await page.waitForFunction(
  () => {
    const t = document.querySelector(".fg-gallery-tile.is-selected");
    if (!t) return false;
    if (t.querySelector(".fg-gallery-owned--pending")) return false;
    const o = t.querySelector(".fg-gallery-owned");
    if (!o || o.classList.contains("fg-gallery-owned--failed")) return false;
    return !o.classList.contains("fg-gallery-owned--warn");
  },
  { timeout: 180000 },
);

report.ownershipBadge = await page.evaluate(() => {
  const t = document.querySelector(".fg-gallery-tile.is-selected .fg-gallery-owned");
  return t?.textContent?.trim() || null;
});
report.featuredChecks = await page.evaluate(() => window.__fgFeaturedOwnershipMetrics || null);

await page.click("#fgMakeFlexGrid");
await page.waitForFunction(
  () => document.body.dataset.fgFlow === "flex" && document.querySelectorAll("#grid .tile").length > 0,
  { timeout: 600000 },
);
report.grid = true;
report.gridTiles = await page.evaluate(() => document.querySelectorAll("#grid .tile").length);

await dismissShareOverlay(page);

const pngBtn = page.locator("#fgDownloadBtn");
await pngBtn.click();
const pngDl = await page.waitForEvent("download", { timeout: 120000 }).catch(() => null);
if (pngDl) {
  const pngPath = join(__dirname, "../site/qa-screens/live-verify.png");
  await pngDl.saveAs(pngPath);
  const b = readFileSync(pngPath);
  report.png = { bytes: b.length, ok: b.length > 500 && b[0] === 0x89 };
}

if (!skipGif) {
  await dismissShareOverlay(page);
  await page.click("#fgGifBtn", { force: true });
  const modal = page.locator("#gridGifOptionsModal:not(.hidden)");
  await modal.waitFor({ timeout: 30000 });
  const mimeInfo = await page.evaluate(() => {
    try {
      const prefers = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/webm;codecs=vp9", "video/webm"];
      for (const t of prefers) {
        if (window.MediaRecorder?.isTypeSupported?.(t)) return t;
      }
    } catch (_) {}
    return "";
  });
  report.videoMimeSupported = mimeInfo || null;

  await page.evaluate(() => document.getElementById("gridExportTypeGif")?.click());
  const gifDlP = page.waitForEvent("download", { timeout: 300000 });
  await page.evaluate(() => document.getElementById("gridGifOptionsConfirm")?.click());
  const gifDl = await gifDlP.catch(() => null);
  if (gifDl) {
    const gifPath = join(__dirname, "../site/qa-screens/live-verify.gif");
    await gifDl.saveAs(gifPath);
    const buf = readFileSync(gifPath);
    report.gif = { bytes: buf.length, ok: gifSignatureOk(buf), path: gifPath };
  }

  await dismissShareOverlay(page);
  await page.click("#fgGifBtn", { force: true });
  await page.locator("#gridGifOptionsModal:not(.hidden)").waitFor({ timeout: 30000 });
  const mp4Disabled = await page.locator("#gridExportTypeMp4[disabled]").count();
  if (!mp4Disabled) {
    await page.evaluate(() => document.getElementById("gridExportTypeMp4")?.click());
    const vidP = page.waitForEvent("download", { timeout: 300000 });
    await page.evaluate(() => document.getElementById("gridGifOptionsConfirm")?.click());
    const vidDl = await vidP.catch(() => null);
    if (vidDl) {
      const name = vidDl.suggestedFilename() || "live-verify-video.bin";
      const vidPath = join(__dirname, `../site/qa-screens/${name}`);
      await vidDl.saveAs(vidPath);
      const buf = readFileSync(vidPath);
      const isMp4 =
        name.endsWith(".mp4") &&
        buf.length > 12 &&
        buf[4] === 0x66 &&
        buf[5] === 0x74 &&
        buf[6] === 0x79 &&
        buf[7] === 0x70;
      const isWebm = buf[0] === 0x1a && buf[1] === 0x45;
      report.mp4 = {
        bytes: buf.length,
        ok: isMp4 || isWebm,
        format: isMp4 ? "mp4" : isWebm ? "webm" : "unknown",
        path: vidPath,
      };
    }
  } else {
    report.mp4 = { ok: false, skipped: true, reason: "MP4/WebM not supported in headless browser" };
  }
}

report.totalMs = Date.now() - t0;
const outPath = join(__dirname, "../site/qa-screens/live-verify-report.json");
writeFileSync(outPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();