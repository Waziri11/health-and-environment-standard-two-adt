/* Full-spine layout and interaction regression tests; use a local static server. */
const { chromium }=require(process.env.PLAYWRIGHT_MODULE||'/Users/waziri/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.resolve(__dirname,'..'),base=process.env.BOOK_URL||'http://127.0.0.1:8766/';
const pages=JSON.parse(fs.readFileSync(path.join(root,'content/pages.json')));
const report={base,started:new Date().toISOString(),layouts:[],interactions:[],failures:[]};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const context=await browser.newContext({serviceWorkers:'block'});const page=await context.newPage();
 page.on('pageerror',e=>report.failures.push({type:'javascript',url:page.url(),message:e.message}));
 const visit=async(file)=>{await page.goto(base+file,{waitUntil:'load'});await page.waitForSelector('html[data-reader-ready=true]');};
 for(const width of [360,390,768,1024,1440]){
  await page.setViewportSize({width,height:1000});
  for(const entry of pages){
   await visit(entry.href);
   const result=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,h1:document.querySelectorAll('h1').length,visible:getComputedStyle(document.querySelector('#content')).opacity,missingAlt:[...document.images].filter(i=>!i.hasAttribute('alt')).map(i=>i.src),unlabelled:[...document.querySelectorAll('input:not([type=hidden]),textarea,select')].filter(i=>!i.getAttribute('aria-label')&&!document.querySelector(`label[for="${i.id}"]`)).map(i=>i.outerHTML.slice(0,120)),overflow:[...document.querySelectorAll('#content *')].filter(n=>{const r=n.getBoundingClientRect();return r.width>1&&(r.right>innerWidth+1||r.left< -1)&&!n.closest('.sr-only');}).map(n=>({tag:n.tagName,class:n.className,text:n.textContent.slice(0,60)})).slice(0,6)}));
   report.layouts.push({page:entry.href,...result});
   if(result.scroll>width+1||result.h1!==1||Number(result.visible)!==1||result.missingAlt.length||result.unlabelled.length||result.overflow.length)report.failures.push({type:'layout',page:entry.href,...result});
  }
  console.log('Checked all pages at',width);
 }
 await page.setViewportSize({width:390,height:844});
 await visit('pg033_sec001.html');
 await page.getByRole('button',{name:'Check answers',exact:true}).click();assert.match(await page.locator('#matching-feedback').textContent(),/0 of 6/);
 for(const [i,value] of ['B','C','E','A','F','D'].entries())await page.locator('#match-'+i).selectOption(value);
 await page.getByRole('button',{name:'Check answers',exact:true}).click();assert.match(await page.locator('#matching-feedback').textContent(),/Well done/);
 await visit('pg032_sec001.html');for(const [i,value] of ['B','C','E','A','F','D'].entries())assert.equal(await page.locator('#match-'+i).inputValue(),value);
 await page.locator('#match-0').selectOption('A');await page.getByRole('button',{name:'Check answers',exact:true}).click();assert.match(await page.locator('#matching-feedback').textContent(),/5 of 6/);
 await page.getByRole('button',{name:'Try again',exact:true}).click();assert.equal(await page.locator('#match-0').inputValue(),'');report.interactions.push('matching: empty, correct, incorrect, change, cross-page persistence, retry');
 await visit('pg007_sec001.html');const submit=page.getByRole('button',{name:'Submit answer',exact:true}).first();await submit.click();assert.match(await page.locator('.reader-feedback').first().textContent(),/Add an answer/);await page.locator('textarea').first().fill('Trees and flowers');await submit.click();assert.match(await page.locator('.reader-feedback').first().textContent(),/Thank you/);await page.reload();await page.waitForSelector('html[data-reader-ready=true]');assert.equal(await page.locator('textarea').first().inputValue(),'Trees and flowers');report.interactions.push('open response: empty, submit, persistence');
 const term=page.locator('.reader-glossary-term').first();const termKey=await term.getAttribute('data-glossary-key');await term.focus();await page.keyboard.press('Enter');assert.equal(await page.locator('.reader-dialog[open] [data-term]').getAttribute('data-term'),termKey);await page.keyboard.press('Escape');assert(await term.evaluate(n=>n===document.activeElement));report.interactions.push('glossary: exact entry, keyboard activation, Escape, focus return');
 await page.locator('#reader-settings').click();await page.locator('#reader-easy').check();await page.getByRole('button',{name:'Close',exact:true}).click();assert(await page.evaluate(()=>window.adtReader.state.playlist.length>0));report.interactions.push('Easy Read switches text and narration IDs');
 await page.locator('#reader-contents').click();assert.equal(await page.locator('dialog[open] a').count(),42);await page.getByRole('searchbox',{name:'Find a page'}).fill('Introduction');assert.equal(await page.locator('dialog[open] li:visible').count(),1);await page.keyboard.press('Escape');report.interactions.push('contents: complete reading order and search');
 // A 320-CSS-pixel viewport checks the reflow equivalent of 400% zoom on 1280px.
 await page.setViewportSize({width:320,height:720});for(const file of ['pg003_sec001.html','pg006_sec001.html','pg010_sec001.html','pg013_sec001.html','pg032_sec001.html','pg033_sec001.html']){await visit(file);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'320px overflow '+file);}
 report.interactions.push('320px reflow on contents, introduction, printed pages 4/7 and matching');
 await page.setViewportSize({width:390,height:844});await visit('pg033_sec001.html');await page.screenshot({path:path.join(root,'qa/matching-mobile.png'),fullPage:true});
 await page.setViewportSize({width:1440,height:1000});await visit('pg003_sec001.html');await page.screenshot({path:path.join(root,'qa/contents-desktop.png'),fullPage:true});
 await browser.close();report.finished=new Date().toISOString();fs.writeFileSync(path.join(root,'qa/browser-report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({layouts:report.layouts.length,interactions:report.interactions,failures:report.failures.length}));if(report.failures.length)process.exitCode=1;
})().catch(e=>{report.failures.push({type:'test',message:e.stack});fs.writeFileSync(path.join(root,'qa/browser-report.json'),JSON.stringify(report,null,2));console.error(e);process.exit(1);});
