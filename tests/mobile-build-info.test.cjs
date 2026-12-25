const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../src/index.template.html'),'utf8');
const license=fs.readFileSync(path.join(__dirname,'../LICENSE'),'utf8').trim().replace(/\r\n/g,'\n');
test('About is the last Help disclosure and includes version, actual build time and complete MIT license',()=>{
 const main=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];assert.doesNotMatch(main,/id="buildVersion"/);
 const help=html.match(/<dialog id="helpDialog"[^>]*>([\s\S]*?)<\/dialog>/)[1];
 const about=help.slice(help.indexOf('<details data-bk-about class="build-details"'));
 assert.match(about,/<summary>[\s\S]*?class="about-icon"[\s\S]*?class="about-chevron"[\s\S]*?<\/summary>/);
 for(const id of ['buildVersion','builtAt','appLicenseText']) {
   assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
   assert.ok(about.includes('id="'+id+'"'));
 }
 assert.match(about,/<details data-bk-license class="license-details"[^>]*>[\s\S]*?<summary/);
 const full=about.match(/<pre\b[^>]*id="appLicenseText"[^>]*>([\s\S]*?)<\/pre>/)[1];
 assert.equal(full.replace(/\r\n/g,'\n').trim(),license);
 assert.match(about.replace(/<!--[^]*?-->/g,''),/<\/pre>\s*<\/details>[\s\S]*?data-bk-copy[\s\S]*?<\/details>\s*(?:<\/section>\s*)?<\/div>\s*$/);
});
test('only the informational page footer is hidden at the existing mobile breakpoint',()=>{
 const css=html.match(/<style>([\s\S]*?)<\/style>/)[1];const start=css.search(/@media\s*\(max-width:\s*520px\)\s*\{/);assert.ok(start>=0);
 const open=css.indexOf('{',start);let depth=1,end=open+1;for(;end<css.length&&depth;end++){if(css[end]==='{')depth++;if(css[end]==='}')depth--;}
 assert.match(css.slice(open+1,end-1),/(?:^|})\s*footer\s*\{\s*display:\s*none\s*;?\s*\}/);
});
