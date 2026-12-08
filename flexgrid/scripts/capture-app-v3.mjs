import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(__dirname, "../docs/screenshots/flexgrid-app-v3");
const base = "http://127.0.0.1:8790/?preview=small&disclaimer=1";

const viewports = [
  { name: "375x812", width: 375, height: 812 },
  { name: "390x844", width: 390, height: 844 },
  { name: "430x932", width: 430, height: 932 },
  { name: "768x1024", width: 768, height: 1024 },
  { name: "1440x900", width: 1440, height: 900 },
];

async function snap(page, file) {
  await page.screenshot({ path: path.join(out, file), fullPage: true });
}

async function main() {
  await mkdir(out, { recursive: true });
  const browser = await chromium.launch();
  for (const vp of viewports) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    await page.goto(base, { waitUntil: "domcontentloaded" });
    await page.locator("#disclaimerContinue").click({ timeout: 6000 }).catch(() => {});
    await snap(page, `${vp.name}-paste.png`);
    await page.locator(".fg-wallet-row-input").first().fill("0x0000000000000000000000000000000000000001");
    await page.locator("#fgContinueWallet").click();
    await page.waitForSelector("#fg-pane-pick:not([hidden])", { timeout: 8000 }).catch(() => {});
    await snap(page, `${vp.name}-pick.png`);
    await page.locator(".fg-gallery-tile").filter({ hasText: "Quirkies" }).first().click();
    await page.locator(".fg-gallery-tile").filter({ hasText: "Quirklings" }).first().click().catch(() => {});
    await page.locator("#fgMakeFlexGrid").click();
    await page.waitForSelector("#gridStageWrapper", { state: "visible", timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1500);
    await snap(page, `${vp.name}-flex.png`);
    await page.close();
  }
  await browser.close();
  console.log("Saved", out);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});