'use strict';
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const original=require('../guided.js');

(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
  const page=await browser.newPage({viewport:{width:390,height:698},isMobile:true});
  const kind=process.argv[2]?'offline':'web',errors=[];
  const screenshot=name=>page.screenshot({path:'/tmp/al-'+kind+'-'+name+'.png'});
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'Horizontal overflow');
  const click=s=>page.locator(s).click();
  const open=async s=>{
    if(!await page.locator(s).evaluate(el=>el.open))await click(s+'>summary');
  };
  const home=async()=>{
    await page.waitForSelector('[data-view=home] #start:enabled');
    assert.deepEqual((await page.locator('button:visible').allInnerTexts()).map(s=>s.trim()),['Subject','Customise','Play']);
    assert.equal(await page.locator('a:visible,select:visible,input:visible').count(),0);
    await fit();
  };
  const checkTrial=async()=>{
    await page.waitForSelector('#playing .challenge-core');
    const [buttons,premise]=await Promise.all(['#primary','.challenge-core'].map(s=>page.locator(s).boundingBox()));
    assert.ok(buttons.y+buttons.height<=premise.y);
    assert.equal(await page.locator('#play-label').textContent(),'Pause');
    assert.equal(await page.locator('#setup').isVisible(),false);
    await fit();
    return page.locator('#playing .challenge-core').innerText();
  };
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
  try{
    await page.goto(process.argv[2]||'http://127.0.0.1:8198/');
    await home();
    await screenshot('home');
    for(const width of [320,360,768,1280]){
      await page.setViewportSize({width,height:width<700?665:816});
      await home();
      if(width===1280)await screenshot('desktop');
    }
    await page.setViewportSize({width:390,height:698});
    await click('#subject-button');await fit();await screenshot('subjects');
    assert.equal(await page.locator('#subjects button:visible').count(),4);
    await click('[data-subject=physics]');
    await click('#customise-button');await fit();await screenshot('customise');
    await open('#audio-options');
    await page.selectOption('#voice','off');
    await open('#practice-options');
    await page.selectOption('#n','4');await page.selectOption('#links','2');await page.selectOption('#count','2');
    await page.check('#guided');await click('#start');
    for(let i=0;i<10;i++){
      const line=await checkTrial();
      assert.equal(line,original[i].text);
      if(i===2){
        await screenshot('trial');
        await click('#start');await page.waitForSelector('#trial h2:has-text("Paused")');
        await click('#start');assert.equal(await checkTrial(),line);
        await click('#customise-button');await click('#customise-button');
        assert.equal(await page.innerText('#play-label'),'Resume');
        await click('#start');assert.equal(await checkTrial(),line);
      }
      await click('[data-do=advance]');
    }
    await click('#trial .review>summary');
    assert.equal(await page.locator('#trial .energy-reason').count(),9);
    await click('[data-do=end]');await click('#done .review>summary');
    await page.locator('#done .review-row details>summary').first().click();
    await click('#done [data-do=back]');await home();
    await click('#customise-button');await open('#practice-options');
    await page.uncheck('#guided');await page.reload();await home();
    assert.equal(await page.inputValue('#n'),'4');assert.equal(await page.inputValue('#count'),'2');
    assert.equal(await page.inputValue('#links'),'2');
    await click('#customise-button');
    await open('#practice-options');
    await page.selectOption('#n','1');await page.selectOption('#count','1');
    await click('#close-options');await home();
    for(const [key,words] of [['maths',/sector/i],['biology',/seedling/i],['chemistry',/flask/i],['physics',/battery|flywheel/i]]){
      await click('#subject-button');
      await click('[data-subject='+key+']');
      if(key==='biology')await page.reload();
      await home();
      assert.equal((await page.innerText('#subject-name')).toLowerCase(),key);
      await click('#start');assert.match(await checkTrial(),words);
      await click('[data-do=advance]');await checkTrial();
      await page.waitForSelector('.trial-caption:has-text("Compare with trial 1.")');
    }
    await click('#customise-button');await open('#numbers-options');
    await page.check('#palaceNumbers');await page.waitForSelector('#pal-n');await page.check('#pal-stereo');
    await click('#open-training');await page.waitForSelector('#number-room iframe');
    await page.frameLocator('#number-room iframe').locator('#back-to-menu').click();
    await page.waitForSelector('#setup #open-training');
    await page.uncheck('#palaceNumbers');
    await open('#audio-options');await page.selectOption('#voice','recorded');
    await page.selectOption('#premise-rate','1.8');await open('#time-options');
    await page.fill('#interval','5');await click('#start');
    await page.waitForSelector('[data-do=advance]');await click('#start');await page.waitForSelector('#trial h2:has-text("Paused")');
    await click('#start');await page.waitForSelector('[data-do=advance]');await click('[data-do=advance]');
    await page.waitForSelector('.trial-caption:has-text("Compare with trial 1.")');await click('[data-do=end]');
    assert.equal(errors.length,0);
    console.log('Three-control launch, all subjects, replay, audio, pause, navigation, history and saved settings passed on '+kind);
  }catch(e){
    console.error((await page.locator('body').innerText()).slice(0,1250));
    await screenshot('failure');throw e;
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
