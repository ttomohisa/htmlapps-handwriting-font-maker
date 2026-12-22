'use strict';
// End-to-end project compatibility tests. Uses only visible UI, the browser file
// chooser, real downloads, and standard browser APIs; never accesses app state.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

async function choose(page, button, file) {
  const selected = page.waitForEvent('filechooser');
  await page.locator(button).click();
  await (await selected).setFiles(file);
}

async function downloadBytes(page, button, expectedName) {
  const pending = page.waitForEvent('download');
  await page.locator(button).click();
  const download = await pending;
  assert.equal(download.suggestedFilename(), expectedName);
  return fs.readFile(await download.path());
}

async function exerciseProject(browser, url, language, mobile) {
  const context = await browser.newContext({
    locale: language, viewport: mobile ? { width: 320, height: 640 } : { width: 1360, height: 900 },
    hasTouch: mobile, isMobile: mobile, reducedMotion: 'reduce', offline: true
  });
  const page = await context.newPage(), errors = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', req => { if (/^https?:/.test(req.url())) requests.push(req.url()); });
  const tab = step => '#' + (mobile ? 'mobileTab' : 'stepTab') + step;
  const waitForFont = () => page.waitForFunction(() => !document.querySelector('#downloadButton').disabled);
  const file = (name, data) => ({ name, mimeType: 'application/json', buffer: Buffer.from(data) });
  try {
    await page.goto(url);
    await page.locator('#helpButton').waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), language);
    await page.locator('#setHiragana').uncheck();
    if (await page.locator('#startWritingButton').isEnabled()) await page.locator('#startWritingButton').click();
    assert.equal(await page.locator('#setupPanel').isVisible(), true, 'Empty selection cannot start');
    await page.locator('#customTextInput').fill('AA猫😀');
    assert.equal(await page.locator('#selectedCount').innerText(), '2', 'Duplicate and unsupported characters excluded');
    await page.locator('#fontNameInput').fill('Pencil notes');
    await page.locator('#startWritingButton').click();
    await page.locator('#drawCanvas').scrollIntoViewIfNeeded();
    const box = await page.locator('#drawCanvas').boundingBox();
    const point = (x, y) => ({ x: Math.round(box.x + x * box.width), y: Math.round(box.y + y * box.height) });
    const a = point(.23,.52), b = point(.52,.28), c = point(.71,.56);
    if (mobile) {
      const session = await context.newCDPSession(page);
      for (const [type, pos] of [['touchStart', a], ['touchMove', b], ['touchMove', c], ['touchEnd', null]]) {
        await session.send('Input.dispatchTouchEvent', { type, touchPoints: pos ? [pos] : [] });
      }
      await session.detach();
    } else {
      await page.mouse.move(a.x,a.y); await page.mouse.down();
      await page.mouse.move(b.x,b.y,{steps:4}); await page.mouse.move(c.x,c.y,{steps:4}); await page.mouse.up();
    }
    await waitForFont();
    await page.locator('#undoButton').click();
    assert.equal(await page.locator('#downloadButton').isDisabled(), true, 'Last stroke undone invalidates TTF');
    await page.locator('#redoButton').click();
    await page.locator('#clearGlyphButton').click();
    assert.equal(await page.locator('#undoButton').isDisabled(), true);
    await page.locator('#appToastAction').click();
    await waitForFont();
    await page.locator('#nextCharButton').click();
    assert.equal(await page.locator('#currentChar').innerText(), '猫');
    await page.locator('#languageButton').click(); await page.locator('#languageButton').click();
    await page.reload();
    await page.locator('#writePanel').waitFor();
    assert.equal(await page.locator('#currentChar').innerText(), '猫', 'Current glyph and step survive reload');
    assert.equal(await page.locator('html').getAttribute('lang'), language);
    await waitForFont();
    await page.locator(tab('Export')).click();
    assert.equal(await page.locator('#completedMetric').innerText(), '1', 'Ink survives reload');
    assert.equal(await page.locator('#remainingMetric').innerText(), '1');
    await page.locator('#outputFilename').fill('paper-test');
    const ttf = await downloadBytes(page, '#downloadButton', 'paper-test.ttf');
    assert.equal(ttf.readUInt32BE(0), 0x00010000);
    assert.equal(await page.evaluate(async bytes => {
      const font = new FontFace('BrowserTestFont', new Uint8Array(bytes));
      await font.load(); return font.status;
    }, [...ttf]), 'loaded');
    const backup = await downloadBytes(page, '#saveProjectFileButton', 'paper-test.handfont.json');
    const original = JSON.parse(backup);
    assert.equal(original.schemaVersion, 1);
    assert.deepEqual(original.chars, ['A','猫']);
    assert.ok(original.glyphs.A.strokes[0].points.length >= 3);
    assert.equal(original.fontName, 'Pencil notes');
    const readableState = async () => {
      assert.equal(await page.locator('#exportFontName').innerText(), 'Pencil notes');
      assert.equal(await page.locator('#completedMetric').innerText(), '1');
    };
    await choose(page, '#loadProjectButtonExport', file('broken.handfont.json', '{broken'));
    await page.waitForFunction(() => /読み込めません|could not be loaded/i.test(document.querySelector('#appToastMessage').textContent) && document.querySelector('#projectFileInput').value === '');
    await readableState();
    // Earlier schema-1 backups used the same edit format. Version is informational.
    const earlier = { ...original, version:'1.0.0', fontName: 'Restored paper', currentIndex:0 };
    const input = file('earlier.handfont.json', JSON.stringify(earlier));
    await choose(page, '#loadProjectButtonExport', input);
    await page.locator('#appConfirmCancel').click();
    await readableState();
    await choose(page, '#loadProjectButtonExport', input);
    await page.locator('#appConfirmOk').click();
    await page.locator('#writePanel').waitFor();
    assert.equal(await page.locator('#currentChar').innerText(), 'A');
    await waitForFont();
    await page.locator(tab('Export')).click();
    assert.equal(await page.locator('#exportFontName').innerText(), 'Restored paper');
    await page.locator('#outputFilename').fill('restored');
    const roundTrip = JSON.parse(await downloadBytes(page, '#saveProjectFileButton', 'restored.handfont.json'));
    assert.deepEqual(roundTrip.glyphs, original.glyphs);
    assert.deepEqual(roundTrip.chars, original.chars);
    assert.equal(roundTrip.penWidth, original.penWidth);
    await page.locator(tab('Setup')).click();
    await page.locator('#newProjectButton').click();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#fontNameInput').inputValue(), 'Restored paper');
    await page.locator('#newProjectButton').click();
    await page.locator('#appConfirmOk').click();
    assert.equal(await page.locator('#fontNameInput').inputValue(), 'My Handwriting');
    assert.equal(await page.locator('#downloadButton').isDisabled(), true);
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
    console.log('PASS offline project draw/undo/clear/restore/TTF/backup/invalid/cancel/import/reload/reset ' + language + ' ' + (mobile?'touch 320':'desktop') + ' ' + path.basename(url));
  } finally {
    await context.close();
  }
}
module.exports = { exerciseProject };
