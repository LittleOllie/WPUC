/**
 * Dev-only QA captures. Requires: chapters dev (:5202), Labs static (:5199).
 * Usage: npx playwright install chromium && node scripts/capture-marble-run.mjs
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, '../docs/screenshots');
const baseUrl = 'http://127.0.0.1:5202/?marble=two';

async function runMarbleFlow(page) {
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.getByPlaceholder(/Ethereum wallet/i).fill('0x0000000000000000000000000000000000000001');
  await page.getByRole('button', { name: "LET'S EXPLORE!" }).click();
  await page.locator('.ch-marble-run').waitFor({ state: 'visible', timeout: 12_000 });
  const roll = page.getByRole('button', { name: "LET'S ROLL!" });
  await roll.waitFor({ state: 'visible', timeout: 10_000 });
  await roll.click();
  await page.waitForTimeout(3500);
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const browser = await chromium.launch();

  const desktopContext = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    recordVideo: { dir: outDir, size: { width: 1280, height: 900 } },
  });
  const desktop = await desktopContext.newPage();
  await runMarbleFlow(desktop);
  await desktop.screenshot({ path: path.join(outDir, 'marble-run-desktop-racing.png'), fullPage: true });
  await desktopContext.close();

  const mobileContext = await browser.newContext({
    ...devices['iPhone 13'],
    recordVideo: { dir: outDir },
  });
  const mobile = await mobileContext.newPage();
  await runMarbleFlow(mobile);
  await mobile.screenshot({ path: path.join(outDir, 'marble-run-mobile-racing.png'), fullPage: true });
  await mobileContext.close();

  await browser.close();
  console.log('Saved screenshots to', outDir);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});