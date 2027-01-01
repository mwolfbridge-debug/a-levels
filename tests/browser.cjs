const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 try{
 const p=await b.newPage({viewport:{width:393,height:855},isMobile:true});
 p.setDefaultTimeout(11000);
 const err=[];
 p.on('pageerror',e=>{console.error(e);err.push(e.message)});
 p.on('requestfailed',r=>console.log('failed',r.url().slice(0,90)));
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,140))});
 await p.goto(process.argv[2]||'http://127.0.0.1:8198/');
 const variant=process.argv[2]?'offline':'web';
 await p.screenshot({path:'/tmp/al-'+variant+'-home.png'});
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'Setup wider than screen');
 console.log((await p.locator('body').innerText()).slice(0,560));
 await p.selectOption('#voice','off');
 await p.selectOption('#n','4');await p.selectOption('#links','2');await p.selectOption('#count','2');
 await p.check('#guided');await p.click('#start');
 for(let i=0;i<10;i++){
  await p.waitForSelector('.challenge-core');
  const t=await p.locator('.challenge-core').innerText();
  assert.equal(t,require(process.cwd()+'/guided.js')[i].text);
  if(i===2)await p.screenshot({path:'/tmp/al-'+variant+'-trial.png'});
  await p.click('[data-do=advance]');
 }
 await p.click('#trial .review summary:first-child >> nth=0');
 assert.equal(await p.locator('#trial .energy-reason').count(),9);
 await p.click('[data-do=end]');await p.click('#done .review>summary');
 await p.click('#done .review-row details>summary >> nth=0');
 console.log('review',await p.locator('#done .review-row').nth(1).innerText());
 await p.click('#done [data-do=back] >> nth=1');
 await p.uncheck('#guided');await p.reload();
 console.log('restore',await p.inputValue('#n'),await p.inputValue('#count'),await p.inputValue('#links'));
 await p.check('#palaceNumbers');await p.waitForSelector('#pal-n');await p.check('#pal-stereo');
 console.log('palace',await p.textContent('#palace-summary'));
 await p.click('#open-training');
 await p.waitForSelector('#number-room iframe'); console.log('opened number game');
 await p.frameLocator('#number-room iframe').locator('#back-to-menu').click();await p.waitForSelector('#start');
 assert.equal(await p.inputValue('#n'),'4');assert.equal(await p.inputValue('#count'),'2');assert.equal(await p.inputValue('#links'),'2');
 await p.uncheck('#palaceNumbers');await p.selectOption('#voice','recorded');await p.selectOption('#n','1');await p.selectOption('#count','1');
 await p.selectOption('#premise-rate','1.8');await p.fill('#interval','5');await p.click('#start');
 await p.waitForSelector('[data-do=advance]');await p.click('[data-do=pause]');await p.waitForSelector('text=Paused');
 await p.click('[data-do=pause]');await p.waitForSelector('[data-do=advance]');await p.click('[data-do=advance]');
 await p.waitForSelector('text=Compare with trial 1.');await p.click('[data-do=end]');
 assert.equal(err.length,0);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
