/**
 * Regression: manual picker previews → grid tiles should reuse resolved URLs (preview fixture).
 * Not a substitute for Long Lost + live API — run with wrangler on :8790 and `?preview=large`.
 */
import { chromium } from "playwright";

const base = "http://127.0.0.1:8790/?preview=large&disclaimer=1";

async function waitFor(selector, page, ms = 20000) {
  await page.waitForSelector(selector, { timeout: ms });
}

async function countManualPreviews(page) {
  return page.evaluate(() => {
    const tiles = [...document.querySelectorAll("#manualSelectionGrid .manual-nft-tile img")];
    const ok = tiles.filter((img) => {
      const w = img.naturalWidth || 0;
      const h = img.naturalHeight || 0;
      return w >= 4 && h >= 4;
    }).length;
    const err = document.querySelectorAll(".manual-nft-tile--error").length;
    return { total: tiles.length, ok, err };
  });
}

async function countGridTiles(page) {
  return page.evaluate(() => {
    const tiles = [...document.querySelectorAll(".tile[data-kind='nft']")];
    const loaded = tiles.filter((t) => t.classList.contains("isLoaded")).length;
    const missing = tiles.filter((t) => t.classList.contains("isMissing")).length;
    const pending = tiles.length - loaded - missing;
    return { total: tiles.length, loaded, missing, pending };
  });
}

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Continue" }).click({ timeout: 8000 }).catch(() => {});
  await page.locator('[data-chain="eth"]').click({ timeout: 8000 });
  await page.locator("#chainNextBtn").click({ timeout: 8000 });
  await page.fill("#walletInput", "0x0000000000000000000000000000000000000001");
  await page.getByRole("button", { name: "FIND MY NFTs" }).click();
  await waitFor(".collection-row, .flexgrid-collection-card", page, 25000);
  await page.waitForTimeout(800);

  const manualBtn = page.getByRole("button", { name: /Select manually|Manual/i }).first();
  if (await manualBtn.count()) {
    await manualBtn.click().catch(() => {});
  } else {
    await page.locator(".collection-row, .flexgrid-collection-card").first().click();
    await page.getByRole("button", { name: /Select manually|Manual/i }).first().click({ timeout: 5000 }).catch(() => {});
  }

  await waitFor("#manualSelectionGrid", page, 15000);
  await page.waitForTimeout(6000);
  const manual1 = await countManualPreviews(page);

  const pick = page.locator("#manualSelectionGrid .manual-nft-tile").first();
  if (await pick.count()) await pick.click();
  const pick2 = page.locator("#manualSelectionGrid .manual-nft-tile").nth(1);
  if (await pick2.count()) await pick2.click();

  await page.getByRole("button", { name: /Build|Create|Done|Confirm/i }).first().click({ timeout: 8000 }).catch(() => {});
  await page.getByRole("button", { name: "CREATE MY GRID" }).click({ timeout: 8000 }).catch(() => {});
  await waitFor(".tile[data-kind='nft']", page, 20000);
  await page.waitForTimeout(5000);
  const grid1 = await countGridTiles(page);

  await browser.close();

  const report = {
    manualPreviews: manual1,
    gridTiles: grid1,
    pass: grid1.missing === 0 && grid1.loaded >= Math.min(2, manual1.ok),
  };
  console.log(JSON.stringify(report, null, 2));
  if (!report.pass) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});