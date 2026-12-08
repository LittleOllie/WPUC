#!/usr/bin/env node
/**
 * Capture Paste / Pick / Flex / Options screenshots.
 * Fixture: FG_FIXTURE=1 (default). Live: FG_LIVE=1&FG_WALLET=0x…
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const outDir = join(root, "site/qa-screens");
mkdirSync(outDir, { recursive: true });

const base = process.env.FG_BASE || "http://127.0.0.1:8790";
const fixture = process.env.FG_LIVE !== "1";
const wallet = process.env.FG_WALLET || "";
const qs = fixture
  ? "disclaimer=1&preview=small&testWallet=1"
  : `disclaimer=1${wallet ? `&testWallet=${encodeURIComponent(wallet)}` : ""}`;
const url = `${base}/?${qs}`;

async function dismissAndWaitPaste(page) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.evaluate(() => window.flexgridDismissDisclaimer?.());
  if (fixture) {
    await page.waitForSelector("#fgContinueWallet:not([disabled])", { timeout: 20000 });
  } else {
    await page.waitForSelector("#fgContinueWallet", { timeout: 20000 });
    if (wallet) {
      await page.locator(".fg-wallet-row-input").first().fill(wallet);
    }
    await page.waitForSelector("#fgContinueWallet:not([disabled])", { timeout: 20000 });
  }
}

async function goToPick(page) {
  await page.click("#fgContinueWallet");
  await page.waitForSelector("#fg-pane-pick:not([hidden])", { timeout: 20000 });
}

async function waitSelectedTileOwned(page, tileIndex, timeout = 120000) {
  await page.waitForFunction(
    (idx) => {
      const t = document.querySelectorAll(".fg-gallery-tile")[idx];
      if (!t?.classList.contains("is-selected")) return false;
      if (t.querySelector(".fg-gallery-owned--pending")) return false;
      const o = t.querySelector(".fg-gallery-owned");
      return !!o && !o.classList.contains("fg-gallery-owned--warn");
    },
    tileIndex,
    { timeout },
  );
}

async function pickOwnedFeatured(page, count = 2) {
  await goToPick(page);
  await page.waitForSelector(".fg-gallery-tile", { timeout: 20000 });
  const tiles = page.locator(".fg-gallery-tile");
  const total = await tiles.count();
  let picked = 0;
  for (let i = 0; i < total && picked < count; i++) {
    await tiles.nth(i).click();
    try {
      await waitSelectedTileOwned(page, i, fixture ? 30000 : 120000);
      picked += 1;
    } catch {
      await tiles.nth(i).click();
    }
  }
  if (picked < 1) throw new Error("No owned featured collections for this wallet");
  await page.waitForFunction(() => !document.getElementById("fgMakeFlexGrid").disabled, { timeout: 30000 });
}

async function pickFeaturedTiles(page, count = 3) {
  await goToPick(page);
  await page.waitForSelector(".fg-gallery-tile", { timeout: 20000 });
  const tiles = page.locator(".fg-gallery-tile");
  const n = Math.min(count, await tiles.count());
  for (let i = 0; i < n; i++) await tiles.nth(i).click();
}

async function pickCollectionsOnWalletTab(page, count = 1) {
  await goToPick(page);
  await page.click('[data-fg-pick-tab="wallet"]');
  await page.waitForFunction(
    () => document.querySelectorAll("#fgPickGallery .fg-gallery-tile").length > 0,
    { timeout: 120000 },
  );
  const tiles = page.locator("#fgPickGallery .fg-gallery-tile");
  const n = Math.min(count, await tiles.count());
  for (let i = 0; i < n; i++) await tiles.nth(i).click();
  await page.waitForFunction(() => !document.getElementById("fgMakeFlexGrid").disabled, { timeout: 30000 });
}

async function makeFlexAndWait(page) {
  await page.waitForFunction(() => !document.getElementById("fgMakeFlexGrid").disabled, { timeout: 60000 });
  await page.click("#fgMakeFlexGrid");
  await page.waitForFunction(
    () => {
      const flow = document.body.dataset.fgFlow;
      const n = document.querySelectorAll("#grid .tile").length;
      const stage = document.getElementById("gridStageWrapper");
      const shown = stage && getComputedStyle(stage).display !== "none";
      return flow === "flex" && n > 0 && shown;
    },
    { timeout: fixture ? 120000 : 300000 },
  );
  await page.waitForTimeout(500);
}

async function captureLoading(page) {
  await goToPick(page);
  if (fixture) {
    await page.waitForFunction(
      () => document.querySelectorAll(".fg-gallery-owned--pending").length === 0,
      { timeout: 30000 },
    );
    const owned = page.locator(".fg-gallery-tile").filter({
      has: page.locator(".fg-gallery-owned:not(.fg-gallery-owned--warn):not(.fg-gallery-owned--pending)"),
    });
    if ((await owned.count()) > 0) await owned.first().click();
    else await page.locator(".fg-gallery-tile").first().click();
  } else {
    await page.waitForFunction(
      () => {
        const pending = document.querySelectorAll(".fg-gallery-owned--pending").length;
        return pending === 0 && document.querySelectorAll(".fg-gallery-tile").length > 0;
      },
      { timeout: 120000 },
    );
    const owned = page.locator(".fg-gallery-tile").filter({
      has: page.locator(".fg-gallery-owned:not(.fg-gallery-owned--warn):not(.fg-gallery-owned--pending)"),
    });
    await owned.first().click();
  }
  await page.waitForFunction(() => !document.getElementById("fgMakeFlexGrid").disabled, { timeout: 15000 });
  await page.click("#fgMakeFlexGrid");
  await page.waitForSelector("#fg-pane-loading:not([hidden])", { timeout: 15000 });
  await page.waitForTimeout(600);
}

async function flexPickForCapture(page) {
  try {
    await pickOwnedFeatured(page, 2);
  } catch (_) {
    if (fixture) await pickCollectionsOnWalletTab(page, 2);
    else throw _;
  }
}

const shots = [
  { name: "mobile-paste", w: 390, h: 844, fn: async () => {} },
  { name: "mobile-pick", w: 390, h: 844, fn: async (page) => pickFeaturedTiles(page, 3) },
  { name: "mobile-loading", w: 390, h: 844, fn: captureLoading },
  {
    name: "mobile-flex",
    w: 390,
    h: 844,
    fn: async (page) => {
      await flexPickForCapture(page);
      await makeFlexAndWait(page);
    },
  },
  {
    name: "mobile-options",
    w: 390,
    h: 844,
    fn: async (page) => {
      await flexPickForCapture(page);
      await makeFlexAndWait(page);
      await page.click("#fgOptionsBtn");
      await page.waitForSelector("#fgEditSheet:not([hidden])", { timeout: 8000 });
    },
  },
  { name: "desktop-pick", w: 1440, h: 900, fn: async (page) => pickFeaturedTiles(page, 4) },
  {
    name: "desktop-flex",
    w: 1440,
    h: 900,
    fn: async (page) => {
      await flexPickForCapture(page);
      await makeFlexAndWait(page);
    },
  },
  {
    name: "mobile-gif",
    w: 390,
    h: 844,
    fn: async (page) => {
      await flexPickForCapture(page);
      await makeFlexAndWait(page);
      await page.click("#fgGifBtn", { timeout: 10000 });
      await page.waitForFunction(
        () => {
          const m = document.getElementById("gridGifOptionsModal");
          return m && !m.classList.contains("hidden") && m.getAttribute("aria-hidden") !== "true";
        },
        { timeout: 10000 },
      );
    },
  },
];

const browser = await chromium.launch();
for (const shot of shots) {
  const context = await browser.newContext({ viewport: { width: shot.w, height: shot.h } });
  const page = await context.newPage();
  await dismissAndWaitPaste(page);
  await shot.fn(page);
  const path = join(outDir, `${shot.name}.png`);
  await page.screenshot({ path, fullPage: true });
  console.log("wrote", path);
  await context.close();
}
await browser.close();