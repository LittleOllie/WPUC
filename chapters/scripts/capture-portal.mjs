/**
 * QA captures for Community Portal. Needs :5199 + :5202.
 * Usage: node scripts/capture-portal.mjs
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, '../docs/screenshots/portal');
const baseUrl = 'http://127.0.0.1:5202/?discovery=two';

async function explore(page) {
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.getByPlaceholder(/Ethereum wallet/i).fill('0x0000000000000000000000000000000000000001');
  await page.getByRole('button', { name: "LET'S EXPLORE!" }).click();
}

async function snap(page, name) {
  await page.screenshot({ path: path.join(outDir, name), fullPage: true });
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const browser = await chromium.launch();

  const desktop = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await explore(desktop);
  await desktop.screenshot({ path: path.join(outDir, '00-landing.png'), fullPage: true });
  await desktop.waitForTimeout(200);
  await snap(desktop, '01-activate.png');
  await desktop.waitForTimeout(450);
  await snap(desktop, '02-portal-open.png');
  await desktop.waitForTimeout(700);
  await snap(desktop, '03-orbit.png');
  await desktop.waitForTimeout(2200);
  await snap(desktop, '04-results.png');

  const mobile = await browser.newPage({ ...devices['iPhone 13'] });
  await explore(mobile);
  await mobile.waitForTimeout(800);
  await mobile.screenshot({ path: path.join(outDir, 'mobile-orbit.png'), fullPage: true });
  await mobile.waitForTimeout(3200);
  await mobile.screenshot({ path: path.join(outDir, 'mobile-results.png'), fullPage: true });

  await browser.close();
  console.log('Saved portal screenshots to', outDir);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});