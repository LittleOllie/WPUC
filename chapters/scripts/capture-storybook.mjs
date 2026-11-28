/**
 * Storybook stage captures. Needs :5199 + :5202.
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, '../docs/screenshots/storybook');
const baseUrl = 'http://127.0.0.1:5202/?discovery=two';

async function explore(page) {
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.getByPlaceholder(/Ethereum wallet/i).fill('0x0000000000000000000000000000000000000001');
  await page.getByRole('button', { name: "LET'S EXPLORE!" }).click();
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  await explore(page);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(outDir, '01-activating.png'), fullPage: true });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(outDir, '02-book-closed.png'), fullPage: true });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(outDir, '03-orbit.png'), fullPage: true });
  await page.waitForTimeout(2200);
  await page.screenshot({ path: path.join(outDir, '04-book-ready.png'), fullPage: true });
  await page.getByRole('button', { name: 'OPEN MY STORY' }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(outDir, '05-opening.png'), fullPage: true });
  await page.waitForTimeout(2200);
  await page.screenshot({ path: path.join(outDir, '06-results.png'), fullPage: true });

  const mobile = await browser.newPage({ ...devices['iPhone 13'] });
  await explore(mobile);
  await mobile.waitForTimeout(3200);
  await mobile.screenshot({ path: path.join(outDir, 'mobile-ready.png'), fullPage: true });
  await mobile.getByRole('button', { name: 'OPEN MY STORY' }).click();
  await mobile.waitForTimeout(3500);
  await mobile.screenshot({ path: path.join(outDir, 'mobile-results.png'), fullPage: true });

  await browser.close();
  console.log('Saved', outDir);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});