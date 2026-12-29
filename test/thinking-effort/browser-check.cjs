// Real Chromium + real Apollo in-memory transport. No server or provider calls.
const { chromium } = require('playwright');
const { build } = require('esbuild');
const assert = require('node:assert/strict');
(async () => {
  const bundle = await build({ entryPoints: ['test/thinking-effort/browser-fixture.tsx'], bundle: true, write: false,
    platform: 'browser', define: { 'process.env.NODE_ENV': '"production"' } });
  const browser = await chromium.launch({ headless: true, args: ['--disable-background-networking'] });
  try {
    const context = await browser.newContext();
    await context.route('**/*', route => route.abort('blockedbyclient'));
    const page = await context.newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    for (const width of [320, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.setContent('<html lang="en"><head><title>Thinking QA</title></head><body><div id="root"></div></body></html>');
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      await page.getByText('Effective thinking — persona', { exact: true }).waitFor();
      const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
      assert(fits, `horizontal overflow at ${width}px`);
      const effort = page.getByRole('combobox', { name: 'Effort', exact: true });
      await effort.focus(); await page.keyboard.press('Enter');
      await page.getByRole('option', { name: 'low', exact: true }).waitFor();
      await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
      assert.equal(await effort.textContent(), 'low');
      await page.keyboard.press('Tab'); await page.keyboard.press('Enter');
      await page.getByText('Saved for this conversation. Applies to the next turn.', { exact: true }).waitFor();
      await page.getByText('Effort: low — conversation', { exact: true }).waitFor();
      const reset = page.getByRole('button', { name: 'Reset thinking settings', exact: true });
      await reset.focus(); await page.keyboard.press('Enter');
      await page.getByText('Effective thinking — persona', { exact: true }).waitFor();
      assert.equal(await effort.textContent(), 'Use default');
      assert(await page.getByRole('status').count() > 0);
      console.log(`PASS ${width}px: no overflow, keyboard select/apply/reset, Apollo refresh, labelled controls, live status`);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
