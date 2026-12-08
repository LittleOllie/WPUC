import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(__dirname, "../docs/screenshots/flexgrid-live-verify");
const base = "http://127.0.0.1:8790/?disclaimer=1&fgDebug=1";
const WALLET = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";
const MAYC = "0x60e4d786628fea47c9b2b6116b74a7b6d2d765e";

async function main() {
  await mkdir(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.locator("#disclaimerContinue").click({ timeout: 8000 }).catch(() => {});
  await page.locator(".fg-wallet-row-input").first().fill(WALLET);
  await page.locator("#fgContinueWallet").click();
  await page.waitForSelector("#fg-pane-pick:not([hidden])", { timeout: 12000 });
  await page.locator("details.fg-contract-details").evaluate((el) => {
    el.open = true;
  });
  await page.locator("#scopedContractInput").fill(MAYC);
  await page.locator("#fgContractApply").click();
  await page.waitForFunction(
    () => /[1-9]\d* collection/.test(document.getElementById("fgPickCount")?.textContent || ""),
    { timeout: 10000 }
  );
  await page.waitForFunction(() => {
    const b = document.getElementById("fgMakeFlexGrid");
    return b && !b.disabled;
  }, { timeout: 8000 });
  await page.locator("#fgMakeFlexGrid").click();
  await page.waitForSelector("#gridStageWrapper:not([hidden])", { timeout: 90000 });
  await page.waitForTimeout(4000);
  const tiles = await page.locator(".gridTile img, .nftTile img, [data-grid-tile] img").count();
  const meta = await page.locator("#fgFlexMeta").textContent().catch(() => "");
  await page.screenshot({ path: path.join(out, "live-mayc-flex.png"), fullPage: true });
  console.log(JSON.stringify({ tiles, meta: meta?.trim() }));
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});