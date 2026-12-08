import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, "../docs/screenshots/flexgrid-product-phase-a");
const base = "http://127.0.0.1:8790/?preview=small&disclaimer=1";

async function main() {
  await mkdir(outDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Continue" }).click({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outDir, "desktop-01-wallets.png"), fullPage: true });

  await page.locator("#fgWalletRows .fg-wallet-row-input").first().fill("0x0000000000000000000000000000000000000001");
  await page.getByRole("button", { name: "Let's go" }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(outDir, "desktop-02-find.png"), fullPage: true });

  const mobile = await browser.newPage({ ...devices["iPhone 13"] });
  await mobile.goto(base, { waitUntil: "domcontentloaded" });
  await mobile.getByRole("button", { name: "Continue" }).click().catch(() => {});
  await mobile.waitForTimeout(300);
  await mobile.screenshot({ path: path.join(outDir, "mobile-01-wallets.png"), fullPage: true });
  await browser.close();
  console.log("Screenshots:", outDir);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});