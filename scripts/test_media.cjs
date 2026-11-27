const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Users/waziri/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs=require('fs'),path=require('path'),assert=require('assert');const root=path.resolve(__dirname,'..'),base=process.env.BOOK_URL||'http://127.0.0.1:8766/';
const pages=JSON.parse(fs.readFileSync(path.join(root,'content/pages.json'))),results=[];let next=0;
(async()=>{const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 await Promise.all(Array.from({length:4},async()=>{const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1440,height:1000}});const page=await context.newPage();
 while(next<pages.length){const i=next++,entry=pages[i],record={page:entry.href,video:i+1,errors:[]};const handle=e=>record.errors.push(e.message);page.on('pageerror',handle);
 try{
  await page.goto(base+entry.href);await page.waitForSelector('html[data-reader-ready=true]');await page.locator('#reader-sign').click();
  await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2,{},{timeout:30000});
  const duration=await page.locator('video').evaluate(v=>v.duration);record.duration=duration;
  for(const width of [1440,768,360]){await page.setViewportSize({width,height:1000});const geometry=await page.evaluate(()=>{const a=document.querySelector('#content').getBoundingClientRect(),b=document.querySelector('#reader-sign-panel').getBoundingClientRect();return {overlap:a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top,scroll:document.documentElement.scrollWidth,width:innerWidth};});assert(!geometry.overlap,'video overlaps book');assert(geometry.scroll<=width+1,'video causes sideways scrolling');}
  await page.locator('video').evaluate(v=>v.currentTime=Math.min(2,v.duration/3));await page.waitForFunction(()=>!document.querySelector('video').seeking);
  record.pixels=await page.locator('canvas').evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let transparent=0,opaque=0,green=0;for(let i=0;i<d.length;i+=4){if(d[i+3]<10)transparent++;if(d[i+3]>240)opaque++;if(d[i+3]>200&&d[i+1]>d[i]+45&&d[i+1]>d[i+2]+45)green++;}return {transparent,opaque,green,total:d.length/4};});
  assert(record.pixels.transparent>record.pixels.total*.15,'background is not transparent');assert(record.pixels.opaque>record.pixels.total*.1,'signer is missing');assert(record.pixels.green/record.pixels.total<.01,'unremoved green background');
  await page.locator('video').evaluate(v=>v.currentTime=v.duration*.6);await page.waitForFunction(()=>!document.querySelector('video').seeking);
  record.seek=true;
  await page.locator('video').evaluate(v=>{v.currentTime=0;return v.play();});
  if([0,23,41].includes(i))await page.screenshot({path:path.join(root,`qa/sign-${i+1}-mobile.png`),fullPage:false});
  await page.waitForFunction(()=>document.querySelector('video').ended,{},{timeout:duration*1600+30000});
  record.complete=true;record.muted=await page.locator('video').evaluate(v=>v.muted&&v.playbackRate===1);assert(record.muted);
  if([0,6,14,23,32,41].includes(i)){
   await page.locator('#reader-sign').click();await page.locator('#reader-play').click();await page.waitForFunction(()=>window.adtReader.state.audio.currentTime>.15,{},{timeout:20000});
   assert(await page.evaluate(()=>window.adtReader.state.current.node.classList.contains('reader-current-object')));
   await page.locator('#reader-play').click();assert(await page.evaluate(()=>window.adtReader.state.audio.paused));
   await page.locator('#reader-next-audio').click();await page.waitForFunction(()=>window.adtReader.state.audio.currentTime>.1,{},{timeout:20000});
   await page.locator('#reader-stop').click();assert(await page.evaluate(()=>window.adtReader.state.audio.paused&&!window.adtReader.state.current));record.narration=true;
  }
 }catch(error){record.errors.push(error.message);}
 page.off('pageerror',handle);results.push(record);fs.writeFileSync(path.join(root,'qa/browser-media-report.json'),JSON.stringify(results,null,2));console.log('Media',i+1,record.complete?'complete':'FAILED',record.errors.join('; '));
 }
 await context.close();}));await browser.close();if(results.some(r=>r.errors.length))process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1)});
