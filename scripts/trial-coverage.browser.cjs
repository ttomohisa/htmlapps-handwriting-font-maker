'use strict';
// Real-browser regression for an offline, schema-1 project with retained old ink.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs/promises');
const { chromium } = require('playwright');
const id = name => '#' + name;
const point = (x,y) => ({x,y,p:.5,pen:false});
const ink = {strokes:[{points:[point(180,260),point(430,720),point(780,310)]}]};
const project = {
  format:'browser-kitty-handwriting-font-project', schemaVersion:1, version:'1.1.0',
  fontName:'Trial regression', customText:'AB字', selectedSets:{}, chars:['A','B','字'],
  currentIndex:0, penWidth:56, guideCharacter:true, glyphs:{A:ink,C:ink}, step:'write'
};
const file = { name:'compatible-1.1.0.handfont.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(project)) };

function ttfGlyph(bytes, char) {
  assert.equal(bytes.readUInt32BE(0),0x00010000);
  let cmap, format;
  for(let i=0;i<bytes.readUInt16BE(4);i++){
    const record=12+i*16;
    if(bytes.toString('ascii',record,record+4)==='cmap')cmap=bytes.readUInt32BE(record+8);
  }
  assert.ok(cmap,'cmap table is present');
  for(let i=0;i<bytes.readUInt16BE(cmap+2);i++){
    const subtable=cmap+bytes.readUInt32BE(cmap+8+i*8);
    if(bytes.readUInt16BE(subtable)===4){format=subtable;break;}
  }
  assert.ok(format,'BMP cmap is present');
  const code=char.codePointAt(0),segments=bytes.readUInt16BE(format+6)/2;
  const end=format+14,start=end+segments*2+2,delta=start+segments*2,range=delta+segments*2;
  for(let i=0;i<segments;i++){
    const min=bytes.readUInt16BE(start+i*2),max=bytes.readUInt16BE(end+i*2);
    if(code<min||code>max)continue;
    const shift=bytes.readInt16BE(delta+i*2), index=range+i*2, offset=bytes.readUInt16BE(index);
    if(!offset)return (code+shift)&65535;
    const mapped=bytes.readUInt16BE(index+offset+(code-min)*2);
    return mapped?(mapped+shift)&65535:0;
  }
  return 0;
}

async function runTrialCoverage(browser, url, language, mobile, injectFailure=false) {
  const context = await browser.newContext({
    locale: language, viewport: mobile?{width:320,height:650}:{width:1360,height:900},
    isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',offline:true
  });
  const page=await context.newPage(), errors=[], requests=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
  if(injectFailure) await page.addInitScript(()=>{
    const real=FontFace.prototype.load;
    FontFace.prototype.load=function(...args){
      if(!sessionStorage.getItem('__trialQaFailedOnce')){sessionStorage.setItem('__trialQaFailedOnce','1');return Promise.reject(new Error('Controlled QA preview failure'));}
      return real.apply(this,args);
    };
  });
  const loc=s=>page.locator(s), button=step=>id((mobile?'mobileTab':'stepTab')+step);
  const checkWidth=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth),'No horizontal overflow');
  const checkProjectControls=async (selectors,primary)=>{
    const controls=await page.evaluate(({selectors,primary})=>selectors.map(sel=>{
      const el=document.querySelector(sel),r=el.getBoundingClientRect();
      return {size:r.height,left:r.left,right:r.right,window:innerWidth,
        distinct:getComputedStyle(el).backgroundColor!==getComputedStyle(document.querySelector(primary)).backgroundColor,
        name:el.textContent.trim()};
    }),{selectors,primary});
    for(const c of controls)assert.ok(c.size>=44&&c.left>=0&&c.right<=c.window&&c.distinct&&c.name,'Full-size utility controls remain labeled and distinct from the main action '+JSON.stringify(c));
    if(!mobile)return;
    const remaining=new Set(selectors);
    await loc('#helpButton').focus();
    for(let i=0;i<65&&remaining.size;i++){
      await page.keyboard.press('Tab');
      const selected=await page.evaluate(list=>list.find(selector=>document.activeElement?.matches(selector)),[...remaining]);
      if(!selected)continue;
      await page.waitForFunction(selector=>{
        const el=document.querySelector(selector),r=el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      },selected,{timeout:3000}).catch(async error=>{
        const detail=await page.evaluate(selector=>{
          const el=document.querySelector(selector),r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
          return {selector,focus:document.activeElement.id,x,y,innerHeight,scrollY,occludedBy:document.elementFromPoint(x,y)?.outerHTML.slice(0,170)};
        },selected);
        throw new Error('Utility action received obscured focus '+JSON.stringify(detail),{cause:error});
      });
      remaining.delete(selected);
    }
    assert.equal(remaining.size,0,'All utility actions can be reached by keyboard without being covered');
  };
  const exportReady=()=>page.waitForFunction(()=>!document.querySelector('#downloadButton').disabled);
  const panel=loc('#trialCoverage'), status=loc('#trialCoverageStatus'), groups=loc('#trialCoverageDetails'), input=loc('#reviewText'), glyph=loc('#currentChar');
  const group=name=>groups.locator('[data-coverage-group="'+name+'"]');
  const edit=code=>groups.locator('[data-trial-edit-code="'+code+'"]');
  const activate=async (selector,keyboard=false)=>{
    const target=loc(selector);
    if(keyboard){await target.focus();await page.keyboard.press('Enter');}
    else if(mobile)await target.tap();
    else await target.click();
  };
  const checkCoverage=async ()=>{
    await input.fill('AAB B\nB\t字 C C D 😀😀 e\u0301');
    assert.equal(await loc('#reviewFont').textContent(),'AAB B\nB\t字 C C D 😀😀 e\u0301', 'Render the literal specimen');
    await groups.waitFor();
    assert.equal(await panel.getAttribute('data-state'),'missing');
    for(const name of ['unwritten','unselected','unsupported']) await group(name).waitFor();
    assert.equal(await edit(66).count(),1,'Duplicate B counts once, with a write action');
    const chip=await edit(66).boundingBox();
    assert.ok(chip&&chip.width>=44&&chip.height>=44,'Missing-glyph jump is a full-size touch target');
    assert.match(await edit(66).getAttribute('aria-label'),/U\+0042/,'Jump has a specific accessible name');
    assert.equal(await edit(23383).count(),1,'Selected unwritten Japanese BMP character is actionable');
    assert.equal(await edit(67).count(),0,'Retained excluded C must not be considered active or jumpable');
    assert.equal(await edit(68).count(),0,'Never selected D must not be jumpable');
    assert.match(await group('unselected').innerText(),/C/);
    assert.match(await group('unselected').innerText(),/D/);
    assert.match(await group('unsupported').innerText(),/😀/u);
    const statusCount=await status.innerText();
    assert.match(statusCount,/\b7\b|：7/u,'Distinct code-point count, not total repeated characters');
    assert.equal(await edit(65).count(),0,'Completed A must not be listed as unwritten');
    await checkWidth();
    assert.ok(await status.innerText(),'Status text is useful even without interpreting color');
  };
  try{
    await page.goto(url);
    await loc('#helpButton').waitFor();
    assert.equal(await loc('html').getAttribute('lang'),language);
    assert.equal(await loc(button('Export')).isDisabled(),true,'No font available before drawing/import');
    await checkProjectControls(['#loadProjectButtonTop','#newProjectButton'],'#startWritingButton');
    await loc('#setHiragana').uncheck();
    await loc('#customTextInput').fill('A\u0085');
    assert.equal(await loc('#selectedCount').innerText(),'1','Custom selection does not admit an unsupported C1 control code');
    const pending=page.waitForEvent('filechooser');
    await activate('#loadProjectButtonTop');
    await (await pending).setFiles(file);
    await loc('#writePanel').waitFor();
    assert.equal(await glyph.innerText(),'A');
    if(injectFailure){
      if(mobile)await activate('#mobilePreviewDetails > summary');
      await loc('#retryFontButton').waitFor();
      assert.equal(await loc(button('Export')).isDisabled(),true,'Failed font must not open export or present stale coverage');
      assert.equal(await loc('#downloadButton').isDisabled(),true,'Failed render must not export stale bytes');
      await activate('#retryFontButton',!mobile);
    }
    await exportReady();
    await activate(button('Export'));
    await loc('#exportPanel').waitFor();
    await checkWidth();
    assert.equal(await loc('#exportGlyphCount').textContent(),'2','The actual cmap starts with A and the automatically included space');
    await checkProjectControls(['#saveProjectFileButton','#loadProjectButtonExport'],'#downloadButton');
    await input.fill('');
    assert.equal(await loc('#reviewFont').textContent(),'');
    assert.equal(await panel.getAttribute('data-state'),'empty');
    const blank=await status.innerText();
    await activate('#languageButton');
    assert.equal(await input.inputValue(),'','Intentional empty input survives language change');
    await activate('#languageButton');
    await input.fill(' \n\t ');
    assert.equal(await loc('#reviewFont').textContent(),' \n\t ');
    assert.equal(await groups.isVisible(),false,'Layout whitespace alone needs no missing glyph list');
    assert.ok(blank.length>0);
    await input.fill('A A');
    assert.equal(await panel.getAttribute('data-state'),'complete');
    assert.equal(await groups.isVisible(),false,'Completed letters and generated space do not need a missing-glyph list');
    await input.fill('<b>\u0085');
    assert.equal(await loc('#reviewFont').textContent(),'<b>\u0085','Review always displays literal input');
    assert.equal(await loc('#reviewFont b').count(),0);
    assert.match(await group('unsupported').innerText(),/U\+0085/,'The same C1 control code is shown by code point in the unsupported group');
    await checkCoverage();
    await input.fill('A'+'EFGHIJKLMNOPQRSTUVWXYZ'.repeat(2));
    await group('unselected').waitFor();
    assert.match(await group('unselected').innerText(),/10/,'Long fallback lists report how many distinct extras are omitted');
    await checkCoverage();
    await activate('[data-trial-edit-code="66"]',!mobile);
    await loc('#writePanel').waitFor();
    assert.equal(await glyph.innerText(),'B','Jump selects the exact missing character');
    await page.waitForFunction(()=>document.activeElement.id==='drawCanvas',null,{timeout:3000});
    // Verify a real physical keyboard focus target or actual touch-generated ink.
    const canvas=loc('#drawCanvas');await canvas.scrollIntoViewIfNeeded();
    const box=await canvas.boundingBox();
    const a=[box.x+box.width*.28,box.y+box.height*.3],b=[box.x+box.width*.65,box.y+box.height*.54],c=[box.x+box.width*.47,box.y+box.height*.69];
    if(mobile){
      const cdp=await context.newCDPSession(page);
      for(const [type,p] of [['touchStart',a],['touchMove',b],['touchMove',c],['touchEnd',null]])
        await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{x:p[0],y:p[1]}]:[]});
      await cdp.detach();
    } else {
      await page.mouse.move(...a);await page.mouse.down();await page.mouse.move(...b,{steps:5});
      await page.mouse.move(...c,{steps:5});await page.mouse.up();
    }
    await exportReady();await activate(button('Export'));
    assert.equal(await input.inputValue(),'AAB B\nB\t字 C C D 😀😀 e\u0301','Jump and resume preserve the current sample');
    assert.equal(await edit(66).count(),0,'Redrawn B no longer listed after fresh font generation');
    assert.match(await group('unselected').textContent(),/C/);
    assert.equal(await loc('#completedMetric').textContent(),'2');
    assert.equal(await loc('#exportGlyphCount').textContent(),'3','Actual mapped characters count space, A and B but not .notdef');
    const pendingFont=page.waitForEvent('download');
    await activate('#downloadButton');
    const font=await fs.readFile(await (await pendingFont).path());
    for(const char of [' ','A','B'])assert.ok(ttfGlyph(font,char)>0,char+' in actual TTF cmap');
    for(const char of ['C','D','字'])assert.equal(ttfGlyph(font,char),0,char+' absent from actual TTF cmap');
    const pendingBackup=page.waitForEvent('download');
    await activate('#saveProjectFileButton');
    const backup=JSON.parse(await fs.readFile(await (await pendingBackup).path(),'utf8'));
    assert.deepEqual(backup.glyphs.C,ink,'Excluded handwriting remains in editable backup');
    await page.reload();await loc('#helpButton').waitFor();
    // Reload compatibility: the old project schema and ink survive; the pad text itself need not be stored.
    await exportReady();await activate(button('Export'));
    assert.equal(await loc('#completedMetric').textContent(),'2');
    await input.fill('ABC');
    assert.equal(await edit(66).count(),0);
    assert.match(await group('unselected').textContent(),/C/);
    await checkWidth();
    assert.equal(errors.length,injectFailure?1:0,'Unexpected runtime errors: '+errors.join('; '));
    if(injectFailure)assert.match(errors[0],/Controlled QA preview failure/);
    assert.deepEqual(requests,[],'Offline, there are no HTTP runtime requests');
    console.log('PASS trial coverage and exact jump, native ' + (mobile?'touch 320':'desktop keyboard') + ', ' + language + ', ' + path.basename(url) + (injectFailure?' (font generation failure/retry)':''));
  }finally {await context.close();}
}

module.exports={runTrialCoverage};
if(require.main===module){
 (async()=>{
   const browser=await chromium.launch();
   try{
     const files=process.argv.slice(2);
     const matrix=files.length?files:['dist/index.html','dist/index.self-extract.html'];
     for(const [index,file] of matrix.entries()){
       const url=pathToFileURL(path.resolve(__dirname,'..',file)).href;
       for(const [language,mobile] of [['en',false],['ja',false],['en',true],['ja',true]])
         await runTrialCoverage(browser,url,language,mobile,index===0&&language==='en'&&!mobile);
     }
   }finally{await browser.close();}
 })().catch(e=>{console.error(e);process.exitCode=1;});
}
