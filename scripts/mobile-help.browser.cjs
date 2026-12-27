'use strict';
// Run against the official generated files in the unprivileged PR build job.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const {exerciseProject} = require('./font-project.browser.cjs');
const {runTrialCoverage} = require('./trial-coverage.browser.cjs');
const buildSelector = '#helpDialog .build-details';
const config = require('../app.config.json');

async function headerStyleAndFit(page, label) {
  const info = await page.locator('#brandName').evaluate(el => {
    const range = document.createRange(); range.selectNodeContents(el);
    const box = document.querySelector('.brand').getBoundingClientRect();
    const header = document.querySelector('.app-header').getBoundingClientRect();
    const controls = document.querySelector('.header-actions').getBoundingClientRect();
    const style = getComputedStyle(el);
    return { font: [style.fontFamily,style.fontSize,style.fontWeight,style.lineHeight],
      fits: [...range.getClientRects()].every(r => r.left >= box.left - 1 && r.right <= Math.min(box.right,controls.left)+1 && r.top >= header.top && r.bottom <= header.bottom) };
  });
  assert.ok(info.fits, label + ': complete header title fits without overlapping controls');
  return info.font;
}


async function prepareApp(page,width,label){
 assert.equal(await page.locator('.mobile-bottom-bar').isVisible(),width<=520,label+': workflow bar retained');
 if(width<=520)assert.ok(await page.locator('.mobile-bottom-bar').evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;}),label+': functional bar fits viewport');
}
async function settleWritingLayout(page) {
  // setStep resets scroll, then schedules scrollToMobileWriting, which positions the
  // toolbar in the following frame. Measure on the first frame after that sequence.
  await page.locator('#writePanel').waitFor({state:'visible'});
  await page.evaluate(async () => {
    for (let frame = 0; frame < 4; frame++) {
      await new Promise(resolve => requestAnimationFrame(resolve));
    }
  });
}
async function checkWritingDock(page,label){
 const r=await page.evaluate(()=>{
   const rect=selector=>document.querySelector(selector).getBoundingClientRect();
   const nav=rect('#writePanel .nav-row'), bar=rect('.mobile-bottom-bar');
   const next=rect('#nextCharButton'), previous=rect('#previousCharButton');
   const canvas=rect('#drawCanvas'), header=rect('.app-header');
   return {navTop:nav.top,navBottom:nav.bottom,barTop:bar.top,
     nextTop:next.top,nextBottom:next.bottom,nextWidth:next.width,previousWidth:previous.width,
     canvasBottom:canvas.bottom,canvasHeight:canvas.height,headerBottom:header.bottom,viewport:innerHeight};
 });
 assert.ok(r.navTop>=0&&r.navBottom<=r.barTop+2,label+': actions sit above bottom tabs '+JSON.stringify(r));
 assert.ok(r.nextTop>=r.navTop&&r.nextBottom<=r.navBottom+1&&r.nextWidth>=100&&r.previousWidth>=100,label+': previous/next fully visible '+JSON.stringify(r));
 return r;
}
async function checkEditToolbar(page,label){
 const geometry=await page.evaluate(()=>{
   const rect=selector=>document.querySelector(selector).getBoundingClientRect();
   const toolbar=rect('#writePanel .draw-toolbar'), canvas=rect('#drawCanvas');
   const frame=rect('#writePanel .canvas-frame'), drawing=rect('#writePanel .drawing-card');
   const navigation=rect('#writePanel .nav-row'),header=rect('.app-header');
   return {
     toolbarTop:toolbar.top,toolbarBottom:toolbar.bottom,
     canvasTop:canvas.top,canvasBottom:canvas.bottom,
     canvasWidth:canvas.width,canvasHeight:canvas.height,drawingWidth:drawing.width,
     navTop:navigation.top,headerBottom:header.bottom,
     buttons:['#undoButton','#clearGlyphButton','#redoButton'].map(selector=>{
       const b=rect(selector);
       const middle=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);
       return {left:b.left,right:b.right,width:b.width,height:b.height,visible:middle?.closest(selector)!=null};
     })
   };
 });
 assert.ok(geometry.toolbarBottom<=geometry.canvasTop+2,label+': Undo/Clear/Redo precede canvas '+JSON.stringify(geometry));
 assert.ok(geometry.canvasWidth>=geometry.drawingWidth*.94,label+': canvas retains its full width');
 assert.ok(Math.abs(geometry.canvasWidth-geometry.canvasHeight)<3,label+': canvas remains square');
 assert.ok(geometry.buttons.every(button=>button.width>70&&button.height>=40),label+': edit buttons remain comfortable touch targets');
 assert.ok(geometry.buttons[0].right<geometry.buttons[1].left+2&&geometry.buttons[1].right<geometry.buttons[2].left+2,label+': no toolbar overlap');
 if(geometry.navTop-geometry.headerBottom>=geometry.toolbarBottom-geometry.toolbarTop+14){
   assert.ok(geometry.toolbarTop>=geometry.headerBottom-2&&geometry.toolbarBottom<=geometry.navTop+2,label+': toolbar clears header and fixed navigation '+JSON.stringify(geometry));
   assert.ok(geometry.buttons.every(button=>button.visible),label+': edit actions are not covered by overlays');
 }
 return geometry;
}
async function smoke(page,results,file){
 await page.locator('#setHiragana').uncheck();await page.locator('#customTextInput').fill('あの8B');await page.locator('#fontNameInput').fill('Synthetic Help Font');await page.locator('#startWritingButton').click();
 await settleWritingLayout(page);
 const geometry=await checkWritingDock(page,'Mobile writing');
 await checkEditToolbar(page,'Mobile writing');
 if(geometry.canvasHeight<=geometry.navTop-geometry.headerBottom-18)
   assert.ok(geometry.canvasBottom<=geometry.navTop+12,'Canvas stays clear of writing actions on entry');
 await page.evaluate(()=>{
   window.__mobileHiddenShortcutMutations=[];
   const buttons=[document.querySelector('#nextIncompleteButton'),document.querySelector('#nextWarningButton')];
   for(const button of buttons){
     const observer=new MutationObserver(()=>{if(button.hidden)window.__mobileHiddenShortcutMutations.push(button.id);});
     observer.observe(button,{attributes:true,attributeFilter:['hidden']});
   }
   window.__mobileDrawingDocumentY=document.querySelector('.drawing-title-row').getBoundingClientRect().top+window.scrollY;
 });
 assert.equal(await page.locator('#mobileBackupDetails').getAttribute('open'),null,'Mobile backup starts collapsed');
 assert.equal(await page.locator('#mobilePreviewDetails').getAttribute('open'),null,'Mobile font check starts collapsed');
 const position=await page.evaluate(()=>{
   const rect=id=>document.querySelector(id).getBoundingClientRect();
   return [rect('#drawCanvas').top,rect('#mobilePreviewDetails > summary').top,rect('#mobileBackupDetails > summary').top];
 });
 assert.ok(position[0]<position[1]&&position[1]<position[2], 'Drawing precedes preview and backup on mobile');
 await page.locator('#mobileBackupDetails > summary').click();
 assert.equal(await page.locator('#saveProjectFileButtonWrite').isVisible(),true,'Backup action reachable');
 await page.locator('#mobileBackupDetails > summary').click();
 await page.locator('#mobilePreviewDetails > summary').click();
 assert.equal(await page.locator('#preview12').isVisible(),true,'Generated font sizes reachable');
 await page.locator('#mobilePreviewDetails > summary').click();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Writing layout has no horizontal overflow');
 if(file==='dist/index.html')await page.screenshot({path:path.join(results,'mobile-writing-ja-360.png')});
 for(let i=0;i<4;i++){
   const canvas=page.locator('#drawCanvas');await canvas.scrollIntoViewIfNeeded();const r=await canvas.boundingBox();
   await page.mouse.move(r.x+r.width*.3,r.y+r.height*.3);await page.mouse.down();await page.mouse.move(r.x+r.width*.65,r.y+r.height*.35,{steps:8});await page.mouse.move(r.x+r.width*.6,r.y+r.height*.7,{steps:8});await page.mouse.up();
   assert.equal(await page.locator('#nextIncompleteButton').isVisible(),true,'Unfinished shortcut retains its mobile slot');
   assert.equal(await page.locator('#nextWarningButton').isVisible(),true,'Review shortcut retains its mobile slot');
   await checkWritingDock(page,'Mobile drawing stroke '+i);
   if(i===0){
     // Button actions must remain operational without hiding or downsizing the canvas.
     await page.locator('#undoButton').click();
     assert.equal(await page.locator('#redoButton').isEnabled(),true,'Redo is available after Undo');
     await page.locator('#redoButton').click();
     assert.equal(await page.locator('#clearGlyphButton').isEnabled(),true,'Clear remains available after Redo');
     await checkEditToolbar(page,'After mobile Undo/Redo');
   }
   if(i<3)await page.locator('#nextCharButton').click();
 }
 await page.waitForFunction(()=>!document.querySelector('#downloadButton').disabled,null,{timeout:60000});
 const stability=await page.evaluate(()=>({
   hidden:window.__mobileHiddenShortcutMutations,
   position:document.querySelector('.drawing-title-row').getBoundingClientRect().top+window.scrollY,
   original:window.__mobileDrawingDocumentY
 }));
 assert.deepEqual(stability.hidden,[],'Writing never toggles mobile shortcut buttons to hidden');
 assert.ok(Math.abs(stability.position-stability.original)<2,'Writing does not shift the drawing section');await page.locator('#mobileTabExport').click();await page.locator('#outputFilename').fill('mobile-help-font');
 const pending=page.waitForEvent('download');await page.locator('#downloadButton').click();const download=await pending;assert.equal(download.suggestedFilename(),'mobile-help-font.ttf');
 const target=path.join(results,file.includes('self-extract')?'synthetic-loader.ttf':'synthetic-readable.ttf');await download.saveAs(target);const bytes=fs.readFileSync(target);assert.equal(bytes.readUInt32BE(0),0x00010000);assert.ok(bytes.length>500);
 assert.equal(await page.evaluate(async data=>{const face=new FontFace('DownloadedSynthetic',new Uint8Array(data).buffer);await face.load();document.fonts.add(face);return face.status;},[...bytes]),'loaded');
 console.log('PASS synthetic pointer strokes for four glyphs to edited-name TTF and native FontFace reload '+file);
}

async function checkVisibleKeyboardTargets(page, selectors, label) {
  const remaining = new Set(selectors);
  await page.locator('#helpButton').focus();
  for (let i = 0; i < 55 && remaining.size; i++) {
    await page.keyboard.press('Tab');
    const selector = await page.evaluate(list => list.find(s => document.activeElement?.matches(s)), [...remaining]);
    if (!selector) continue;
    // A focusable control can still be hidden by the sticky header or either dock.
    await page.waitForFunction(s => {
      const el = document.querySelector(s);
      const r = el.getBoundingClientRect();
      const x = Math.round((r.left + r.right) / 2), y = Math.round((r.top + r.bottom) / 2);
      const shown = document.elementFromPoint(x, y);
      return r.width > 0 && r.height > 0 && shown && (shown === el || el.contains(shown));
    }, selector, { timeout: 2500 }).catch(() => assert.fail(label + ': Tab focused an obscured ' + selector));
    remaining.delete(selector);
  }
  assert.deepEqual([...remaining], [], label + ': keyboard reached every planned control');
}

async function main() {
  const results = path.resolve(__dirname, '..', 'test-results', 'mobile-help');
  fs.mkdirSync(results, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const file of ['dist/index.html', 'dist/index.self-extract.html', 'handwriting-font-maker.html']) {
      for (const language of ['ja', 'en']) {
        for (const [width, height] of [[1360, 900], [521, 568], [520, 568], [360, 640], [320, 568], [393, 252]]) {
          const context = await browser.newContext({ viewport: { width, height }, locale: language, hasTouch: width===320, reducedMotion: 'reduce', offline:true });
          const page = await context.newPage();
          const errors = [], requests = [];
          page.on('pageerror', error => errors.push(error.message));
          page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
          page.on('request', request => { if (/^https?:/.test(request.url())) requests.push(request.url()); });
          const label = `${file} ${language} ${width}x${height}`;
          try {
            await page.goto(pathToFileURL(path.resolve(__dirname, '..', file)).href);
            await page.locator('#helpButton').waitFor();
            if (await page.locator('html').getAttribute('lang') !== language) await page.locator('#languageButton').click();
            const type = await headerStyleAndFit(page,label);
            await page.locator('#languageButton').click();
            assert.deepEqual(await headerStyleAndFit(page,label), type, label + ': identical header typography across languages');
            await page.locator('#languageButton').click();
            assert.equal(await page.locator('html').getAttribute('lang'),language,label+': repeated language toggles');
            assert.equal(await page.locator('#brandName').textContent(), language === 'ja' ? config.nameJa : config.name, label);
            assert.ok(!(await page.locator('header').innerText()).includes(config.version), label + ': no header version');
            const setupTop = await page.locator('#setupTitle').boundingBox();
            assert.ok(setupTop && setupTop.y < height, label + ': setup begins on the first screen');
            assert.equal(await page.locator('#customTextInput').getAttribute('placeholder'),language==='ja'?'例：ありがとう、またね！':'Example: Happy birthday!',label+': character example');
            assert.equal(await page.locator('#reviewText').getAttribute('placeholder'),language==='ja'?'今日はいい天気です。':'Hello! Have a nice day.',label+': preview example');
            for(const id of ['buildVersion','builtAt','appLicenseText']){assert.equal(await page.locator('#'+id).count(),1,label+': unique metadata after toggles');assert.ok(!['','—','-'].includes((await page.locator('#'+id).textContent()).trim()),label+': populated metadata after toggles');}
            assert.equal(await page.locator('[data-i18n="localBadge"]').textContent(), language === 'en' ? 'Fully local processing' : '完全ローカル処理', label);
            assert.equal(await page.locator('.local-badge').isVisible(),page.viewportSize().width > 820 && (width>720),label+': badge visibility follows desktop/mobile');
            if (await page.locator('.local-badge').isVisible())assert.ok(await page.locator('.local-badge').evaluate(el => {
              const box = el.getBoundingClientRect();
              const range = document.createRange();
              range.selectNodeContents(el.querySelector('[data-i18n="localBadge"]'));
              return box.left >= 0 && box.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1
                && [...range.getClientRects()].every(rect => rect.left >= box.left - 1 && rect.right <= box.right + 1 && rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1);
            }), label + ': badge text fits');
            assert.equal(await page.locator('main #buildVersion').count(), 0, label);
            assert.equal(await page.locator('footer').isVisible(), page.viewportSize().width > 820, label);
            await prepareApp(page, width, label);

            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), label + ': page width');

            await page.locator('#helpButton').click();
            const body = page.locator('#helpDialog .dialog-body');
            assert.ok(await body.evaluate(el => el.lastElementChild.contains(document.querySelector('#buildVersion'))), label + ': build is final body child');
            assert.equal(await page.locator(buildSelector).count(), 1, label);
            assert.equal(await page.locator(buildSelector).isVisible(), true, label);
            for (const id of ['buildVersion', 'builtAt', 'appLicenseText']) assert.equal(await page.locator('#' + id).count(), 1, label);

            if (await page.locator(buildSelector).getAttribute('open') === null) {
              const summary = page.locator(buildSelector+' > summary');
              await summary.focus();
              await page.keyboard.press('Enter');
              assert.equal(await page.locator(buildSelector).getAttribute('open'), '', label);
              assert.equal(await page.locator('#buildVersion').innerText(), 'v'+config.version, label);
              const build = await page.evaluate(() => window.StandaloneAssets.manifest.generatedAtUtc);
              assert.ok(Number.isFinite(Date.parse(build)), label + ': artifact has a real build timestamp');
              assert.equal(Date.parse(await page.locator('#builtAt').getAttribute('datetime')), Date.parse(build), label + ': About matches actual build UTC');
              assert.match(await page.locator('#builtAt').innerText(), /UTC|Z/, label + ': timestamp timezone visible');
            }
            await body.evaluate(el => { el.scrollTop = el.scrollHeight; });
            const finalItem = page.locator('#helpDialog .license-details > summary');
            await finalItem.scrollIntoViewIfNeeded();
            const finalBox = await finalItem.boundingBox(), bodyBox = await body.boundingBox();
            assert.ok(finalBox && bodyBox && finalBox.y >= 0 && finalBox.y + finalBox.height <= height && finalBox.y >= bodyBox.y - 1 && finalBox.y + finalBox.height <= bodyBox.y + bodyBox.height + 1, label + ': final Help item reachable');
            await finalItem.focus();
            await page.keyboard.press('Enter');
            assert.ok(await page.locator('#appLicenseText').isVisible(), label + ': full MIT license accessible by keyboard');
            assert.ok((await page.locator('#appLicenseText').textContent()).includes('Copyright (c) 2026 ttomohisa'), label);
            await page.keyboard.press('Enter');
            assert.ok(!(await page.locator('#appLicenseText').isVisible()), label + ': close license without closing Help');
            assert.ok(await body.evaluate(el => el.scrollWidth <= el.clientWidth + 1), label + ': Help width');
            const headerBox = await page.locator('#helpDialog .dialog-header').boundingBox();
            assert.ok(headerBox && headerBox.x >= 0 && headerBox.x + headerBox.width <= width && headerBox.y >= 0 && headerBox.y + headerBox.height <= height, label + ': header visible');
            const closeBox=await page.locator('#closeHelpButton').boundingBox();
            assert.ok(closeBox && closeBox.x>=0 && closeBox.x+closeBox.width<=width && closeBox.y>=headerBox.y && closeBox.y+closeBox.height<=headerBox.y+headerBox.height+1,label+': Close fits header');
            if (file === 'dist/index.html' && [1360, 320].includes(width)) {
              await page.screenshot({ path: path.join(results, `help-${language}-${width}.png`) });
            }
            const dialogBox = await page.locator('#helpDialog').boundingBox();
            assert.ok(finalBox.y >= dialogBox.y - 1 && finalBox.y + finalBox.height <= dialogBox.y + dialogBox.height + 1, label + ': final item inside dialog');
            assert.ok(dialogBox.y > 1, label + ': top coordinate is genuine backdrop');
            const beforeScroll = await page.evaluate(() => scrollY);
            await page.mouse.move(2, 1);
            await page.mouse.wheel(0, 400);
            await page.waitForTimeout(100);
            assert.equal(await page.evaluate(() => scrollY), beforeScroll, label + ': background locked');
            await page.keyboard.press('Escape');
            assert.equal(await page.locator('#helpDialog').isVisible(), false, label + ': Escape');
            assert.equal(await page.evaluate(()=>document.activeElement.id), 'helpButton', label+': focus returns to opener');
            await page.locator('#helpButton').click();
            await page.locator('#closeHelpButton').click();
            assert.equal(await page.locator('#helpDialog').isVisible(), false, label + ': reopen and Close');
            await page.locator('#helpButton').click();
            await page.locator('#helpTitle').click();
            assert.ok(await page.locator('#helpDialog').isVisible(), label + ': clicks on dialog content stay open');
            const title = await page.locator('#helpTitle').boundingBox();
            const inside = [title.x + 5, title.y + 5];
            for(const [from,to] of [[inside,[2,1]],[[2,1],inside]]){
              await page.mouse.move(...from);await page.mouse.down();await page.mouse.move(...to,{steps:3});await page.mouse.up();
              assert.ok(await page.locator('#helpDialog').isVisible(), label + ': crossing the backdrop while dragging does not dismiss');
            }
            if(width===320) await page.touchscreen.tap(2,1);
            else await page.mouse.click(2, 1);
            assert.equal(await page.locator('#helpDialog').isVisible(), false, label + ': backdrop');
            if (width === 320 || width === 393) {
              await checkVisibleKeyboardTargets(page, ['#fontNameInput', '#customTextInput'], label + ': Setup');
              await page.locator('#startWritingButton').click();
              await checkVisibleKeyboardTargets(page, [
                '#guideCharacterToggle', '#openGlyphPickerButton', '#drawCanvas', '#penWidthInput',
                '#mobilePreviewDetails > summary', '#mobileBackupDetails > summary'
              ], label + ': Write');
              if (file === 'dist/index.html' && language === 'ja') {
                await page.locator('#mobileTabSetup').click();
                await page.locator('#startWritingButton').click();
                await settleWritingLayout(page);
                await checkWritingDock(page, label + ': short viewport');
                await checkEditToolbar(page, label + ': short viewport');
              }
              console.log('PASS visible native keyboard focus through setup and writing ' + label);
            }
            if (file !== 'handwriting-font-maker.html' && language === 'ja' && width === 360) await smoke(page, results, file);
            assert.deepEqual(errors, [], label + ': console errors');
            assert.deepEqual(requests, [], label + ': external runtime requests');
            console.log('PASS ' + label);
          } catch (error) {
            await page.screenshot({ path: path.join(results, `failure-${file.replace(/[^a-z0-9]/gi, '-')}-${language}-${width}x${height}.png`) }).catch(() => {});
            throw error;
          } finally {
            await context.close();
          }
        }
      }
    }
    for (const [file,language,mobile] of [
      ['dist/index.html','en',false], ['dist/index.html','ja',true],
      ['dist/index.self-extract.html','ja',false], ['dist/index.self-extract.html','en',true]
    ]) await exerciseProject(browser, pathToFileURL(path.resolve(__dirname,'..',file)).href,language,mobile);
    for (const [file,language,mobile,failure] of [
      ['dist/index.html','en',false,true], ['dist/index.html','ja',true,false],
      ['dist/index.self-extract.html','ja',false,false], ['dist/index.self-extract.html','en',true,false]
    ]) await runTrialCoverage(browser, pathToFileURL(path.resolve(__dirname,'..',file)).href,language,mobile,failure);
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
