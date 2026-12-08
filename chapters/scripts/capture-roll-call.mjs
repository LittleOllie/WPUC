/**
 * QA captures for Roll Call + sticker flight. Needs labs :5199 + chapters :5202.
 * Usage: node scripts/capture-roll-call.mjs
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, '../docs/screenshots/roll-call');
const baseUrl = 'http://127.0.0.1:5202/?discovery=two';

async function begin(page) {
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.getByPlaceholder(/Ethereum wallet/i).fill('0x0000000000000000000000000000000000000001');
  await page.getByRole('button', { name: "LET'S EXPLORE!" }).click();
}

async function snap(page, name) {
  await page.screenshot({ path: path.join(outDir, name), fullPage: true });
}

async function captureDesktop(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, recordVideo: { dir: outDir, size: { width: 1280, height: 900 } } });
  await begin(page);
  await snap(page, '01-calling-start.png');
  await page.waitForTimeout(1800);
  await snap(page, '02-calling-here.png');
  await page.waitForTimeout(5200);
  await snap(page, '03-sheet-intro.png');
  await page.waitForTimeout(500);
  await snap(page, '04-transform.png');
  await page.waitForTimeout(900);
  await snap(page, '05-stickers-in-flight.png');
  await page.waitForTimeout(1100);
  await snap(page, '06-pack-landing.png');
  await page.waitForTimeout(1800);
  await snap(page, '07-results.png');
  const video = page.video();
  await page.close();
  if (video) {
    await video.saveAs(path.join(outDir, 'roll-call-desktop.webm'));
  }
}

async function captureMobile(browser) {
  const page = await browser.newPage({ ...devices['iPhone 13'] });
  await begin(page);
  await page.waitForTimeout(3500);
  await page.screenshot({ path: path.join(outDir, 'mobile-calling.png'), fullPage: true });
  await page.waitForTimeout(7000);
  await page.screenshot({ path: path.join(outDir, 'mobile-flight.png'), fullPage: true });
  await page.waitForTimeout(4500);
  await page.screenshot({ path: path.join(outDir, 'mobile-results.png'), fullPage: true });
  await page.close();
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const browser = await chromium.launch();
  await captureDesktop(browser);
  await captureMobile(browser);
  await browser.close();
  console.log('Saved roll-call screenshots to', outDir);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});