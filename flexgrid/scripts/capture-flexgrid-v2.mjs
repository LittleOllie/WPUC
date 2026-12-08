import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, "../docs/screenshots/flexgrid-v2");
const base = "http://127.0.0.1:8790/?preview=small&disclaimer=1";

async function snap(page, name) {
  await page.screenshot({ path: path.join(outDir, name), fullPage: true });
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const browser = await chromium.launch();
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await desktop.goto(base, { waitUntil: "networkidle" });
  await desktop.getByRole("button", { name: "Continue" }).click({ timeout: 5000 }).catch(() => {});
  await snap(desktop, "01-welcome.png");
  await desktop.locator('[data-chain="eth"]').click({ timeout: 8000 });
  await desktop.locator("#chainNextBtn").click({ timeout: 8000 });
  await desktop.waitForTimeout(400);
  await snap(desktop, "01b-wallets.png");
  await desktop.fill("#walletInput", "0x0000000000000000000000000000000000000001");
  await desktop.getByRole("button", { name: "FIND MY NFTs" }).click();
  await desktop.waitForTimeout(1800);
  await snap(desktop, "02-loading.png");
  await desktop.waitForTimeout(1200);
  await snap(desktop, "03-collections.png");
  await desktop.getByRole("button", { name: /Select all/i }).click().catch(() => {});
  await desktop.getByRole("button", { name: "CREATE MY GRID" }).click();
  await desktop.waitForTimeout(2500);
  await snap(desktop, "04-editor.png");

  const mobile = await browser.newPage({ ...devices["iPhone 13"] });
  await mobile.goto(base, { waitUntil: "networkidle" });
  await mobile.getByRole("button", { name: "Continue" }).click().catch(() => {});
  await mobile.screenshot({ path: path.join(outDir, "05-mobile-welcome.png"), fullPage: true });
  await browser.close();
  console.log("Saved screenshots to", outDir);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});