/* global document */
// Loads the packaged extension in real Chromium and uses it like a person would, against a running
// LanguageTool and Ollama. Needs Playwright and the servers from docker-compose.yml:
//   docker compose --profile ai up -d && docker exec opengrammar-ollama ollama pull llama3.2:3b
//   npm i --no-save playwright && npx playwright install chromium
//   npm run package && node scripts/e2e.mjs [folder for screenshots]
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const shots = process.argv[2];
const { version } = JSON.parse(readFileSync('manifest.json', 'utf8'));
const dir = mkdtempSync(path.join(tmpdir(), 'opengrammar-'));
execFileSync('unzip', ['-q', `dist/opengrammar-${version}.zip`, '-d', dir]);

const browser = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  headless: true,
  viewport: { width: 1000, height: 640 },
  deviceScaleFactor: 2,
  args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
});
const page = await browser.newPage();
page.on('console', (m) => m.text().includes('OpenGrammar') && console.log('page:', m.text()));
// An https page, because that is where people type. The extension has to reach localhost from there.
await page.route('https://example.com/**', (route) =>
  route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><meta charset="utf-8"><title>New message</title>
      <style>body{font:17px/1.6 system-ui;max-width:820px;margin:32px auto;color:#1f2330}
      textarea{width:100%;box-sizing:border-box;height:380px;padding:14px;border:1px solid #cfd3da;border-radius:10px;font:inherit}</style>
      <h2>New message</h2><textarea id="t"></textarea>`,
  }),
);
await page.goto('https://example.com/');
await page.click('#t');
await page.keyboard.type('Their going to recieve the package tomorow. In order to save time, I think we should call them first.');

const badge = page.locator('.badge');
await badge.waitFor();
await page.waitForFunction(
  () => Number(document.querySelector('opengrammar-root')?.shadowRoot.querySelector('.badge')?.textContent) >= 3,
  null,
  { timeout: 60000 },
);
console.log('suggestions while typing:', await badge.textContent());

await badge.click();
await page.waitForTimeout(1500);
if (shots) {
  mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: path.join(shots, 'screenshot-review.png') });
}
await page.locator('.panel button', { hasText: /^Fix \d+ correctness/ }).click();
const fixed = await page.inputValue('#t');
console.log('after fixing:', fixed);
assert.match(fixed, /receive the package tomorrow/);

await page.click('#t');
await page.keyboard.press('ControlOrMeta+a');
await page.keyboard.press('Alt+Shift+O');
await page.locator('.panel [role=tab], .panel .tab, .panel button', { hasText: /^Rewrite$/ }).first().click();
await page.locator('.chip', { hasText: /^Formal$/ }).click();
const replace = page.locator('.panel button', { hasText: /^Replace$/ });
await replace.waitFor({ timeout: 240000 });
if (shots) await page.screenshot({ path: path.join(shots, 'screenshot-rewrite.png') });
await replace.click();
const rewritten = await page.inputValue('#t');
console.log('after a formal rewrite:', rewritten);
assert.notEqual(rewritten, fixed);
assert.ok(rewritten.length > 20);
await browser.close();
console.log('The extension works in Chromium with LanguageTool and Ollama.');
