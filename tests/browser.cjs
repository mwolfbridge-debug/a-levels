'use strict';
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const original=require('../guided.js');

(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
  let page;
  const kind=process.argv[2]?'offline':'web',errors=[];
  const launch=async(width=390,height=698,init)=>{
    page=await browser.newPage({viewport:{width,height},isMobile:width<700});
    page.setDefaultTimeout(12000);
    page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
    if(init)await page.addInitScript(init);
    await page.goto(process.argv[2]||'http://127.0.0.1:8198/');
  };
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
  // Check before click(), which can silently scroll a hidden button into view.
  const inReach=async selector=>assert.ok(await page.locator(selector).evaluate(el=>{
    const r=el.getBoundingClientRect();
    return r.width>0&&r.height>0&&r.top>=0&&r.bottom<=innerHeight&&
      el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
  }),selector+' must be visible and reachable without scrolling');
  try{
    if(kind==='web'){
      // Serve synthetic levels only inside this isolated test browser.
      // No extension may be downloaded by opening the panel or playing Level 1.
      page=await browser.newPage({viewport:{width:360,height:700}});
      page.setDefaultTimeout(10000);
      page.on('pageerror',e=>errors.push(e.message));
      const paths=[];
      await page.route('**/a-levels-physics-levels/**',route=>{
        const path=new URL(route.request().url()).pathname.split('/').slice(2).join('/');
        paths.push(path);
        if(path==='catalogue.json')return route.fulfill({json:{schema:1,levels:[
          {level:3,title:'Missing',revision:1},{level:2,title:'Test only',revision:1},
          {level:1,title:'Cannot replace the original',revision:1}
        ]}});
        if(path!=='levels/2/v1.js')return route.fulfill({status:404,body:''});
        return route.fulfill({contentType:'text/javascript',body:`
          export default {level:2,tip:'Test tip',pattern:Physics.pattern,next(options){
            const p=Physics.next(options);
            p.clauses[0]='Fixture '+p.clauses[0];
            p.speech=p.text=p.clauses.join(' ');
            return p;
          }};`});
      });
      await page.addInitScript(()=>{
        const key='poi.a-levels.relational.v1';
        if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({settings:{voice:'off',guided:true}}));
      });
      await page.goto('http://127.0.0.1:8198/',{waitUntil:'domcontentloaded'});
      await home();
      await click('#start');assert.equal(await checkTrial(),original[0].text);
      assert.deepEqual(paths,[]);
      await click('#subject-button');await fit();
      await page.waitForSelector('#physics-level option[value="3"]',{state:'attached'});
      assert.deepEqual(paths,['catalogue.json']);
      assert.deepEqual(await page.locator('#physics-level option').evaluateAll(opts=>opts.map(o=>o.value)),['1','2','3']);
      await page.selectOption('#physics-level','2');await home();
      assert.deepEqual(paths,['catalogue.json','levels/2/v1.js']);
      await page.reload({waitUntil:'domcontentloaded'});await home();
      assert.equal(await page.innerText('#level-name'),'Level 2');
      await click('#customise-button');
      assert.equal(await page.isVisible('#guided-option'),false);
      assert.equal(await page.textContent('#subject-tip'),'Test tip');
      await click('#close-options');await click('#start');
      const initial=await checkTrial();assert.match(initial,/^Fixture /);
      await click('#subject-button');
      await page.selectOption('#physics-level','3');
      await page.waitForSelector('#level-status:has-text("could not load")');
      await click('#subject-button');await click('#start');assert.equal(await checkTrial(),initial);
      await click('[data-do=advance]');
      await page.waitForSelector('.trial-caption:has-text("Compare with trial 1.")');
      await click('#subject-button');await page.selectOption('#physics-level','1');await home();
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('poi.a-levels.relational.v1')).log[0].level),2);
      await click('#start');assert.equal(await checkTrial(),original[0].text);
      await page.close();
      // A slow Physics response must not replace a different subject's menu.
      await launch(343,690);
      let resolveCatalogue;
      const waiting=new Promise(resolve=>{resolveCatalogue=resolve});
      await page.route('**/a-levels-physics-levels/catalogue.json',async route=>{
        await waiting;
        await route.fulfill({json:{schema:1,levels:[{level:2,title:'Physics only',revision:1}]}});
      });
      const requested=page.waitForRequest('**/a-levels-physics-levels/catalogue.json');
      await click('#subject-button');await requested;
      await click('[data-subject=maths]');await click('#subject-button');
      const finished=page.waitForResponse('**/a-levels-physics-levels/catalogue.json');
      resolveCatalogue();await (await finished).finished();
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      assert.equal(await page.innerText('#level-label'),'Maths level');
      assert.equal(await page.locator('#physics-level option').count(),1);
      assert.doesNotMatch(await page.innerText('#physics-choice'),/Physics/);
      await click('[data-subject=physics]');await click('#subject-button');
      await page.waitForSelector('#physics-level option[value="2"]',{state:'attached'});
      await click('[data-subject=chemistry]');await click('#subject-button');
      assert.equal(await page.locator('#physics-level option').count(),1);
      assert.doesNotMatch(await page.innerText('#physics-choice'),/Physics/);
      await page.close();
      // Simulate the first tap before startup is complete. Keep the large
      // recordings on hold even longer, through settings changes and Play.
      page=await browser.newPage({viewport:{width:1024,height:551}});
      page.setDefaultTimeout(12000);
      page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
      let controller,voices;
      const slowController=new Promise(resolve=>{controller=resolve});
      const slowVoices=new Promise(resolve=>{voices=resolve});
      await page.route('**/cross-domain.js*',async route=>{await slowController;await route.continue()});
      await page.route('**/physics-voices.js*',async route=>{await slowVoices;await route.continue()});
      await page.goto('http://127.0.0.1:8198/',{waitUntil:'commit'});
      await click('#customise-button');
      await page.waitForSelector('#opening:visible');
      controller();
      await page.waitForSelector('#n:enabled');
      await inReach('#n');await inReach('#close-options');
      await click('#expand-options');
      assert.equal(await page.locator('#options details.setting[open]').count(),5);
      await page.fill('#interval','-1');await click('#close-options');
      assert.ok(await page.isVisible('#interval:invalid'));
      await page.fill('#interval','8');
      await click('#close-options');await home();
      await click('#start');await checkTrial();
      voices();
      await page.waitForSelector('[data-do="advance"]');
      await page.close();
      // An existing player keeps device narration and gets the new default
      // cue once. Explicitly choosing Heart again must survive a restart.
      await launch(390,698,()=>{
        const key='poi.a-levels.relational.v1';
        if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({settings:{voice:'device',guide:'heart'}}));
      });
      await home();await click('#customise-button');await open('#audio-options');
      assert.equal(await page.inputValue('#voice'),'device');
      assert.equal(await page.inputValue('#guide'),'emma');
      await page.evaluate(()=>{
        window.SpeechSynthesisUtterance=class {constructor(text){this.text=text}};
        speechSynthesis.getVoices=()=>[
          {lang:'en-US',name:'US English Female'},
          {lang:'en-GB',name:'UK English Male'},
          {lang:'en-GB',name:'UK English Female'}
        ];
        speechSynthesis.speak=u=>{window.testVoice=[u.lang,u.voice?.name];u.onend()};
      });
      await click('#preview');
      await page.waitForSelector('#feedback:has-text("Audio test complete")');
      assert.deepEqual(await page.evaluate(()=>window.testVoice),['en-GB','UK English Female']);
      await page.selectOption('#guide','heart');await click('#close-options');
      await page.reload();await home();
      assert.equal(await page.inputValue('#guide'),'heart');
      await page.close();
    }
    for(const [width,height] of [[1536,827],[1024,551],[390,698],[320,568]]){
      await launch(width,height);
      await home();
      await click('#customise-button');
      await page.waitForSelector('#practice-options #n:enabled');
      await fit();
      assert.equal((await page.innerText('#close-options')).trim(),'Done');
      await inReach('#close-options');await inReach('#n');
      await screenshot('customise-'+width);
      await page.selectOption('#n','2');await page.selectOption('#count','2');
      await open('#time-options');await page.fill('#trialsPerRound','7');
      await open('#audio-options');await page.selectOption('#voice','off');
      await open('#numbers-options');await page.check('#prefix');
      await inReach('#close-options');
      await click('#close-options');await home();
      assert.equal(await page.innerText('#n-summary'),'2-back');
      assert.equal(await page.innerText('#toast'),'Settings saved');
      await page.reload();await home();
      await click('#start');await checkTrial();
      assert.equal(await page.getAttribute('#trial progress','max'),'7');
      assert.equal(await page.locator('[data-do=replay]').count(),0);
      const lines=await page.locator('#trial .challenge-core>span').allInnerTexts();
      assert.equal(lines.length,2);
      for(const line of lines)assert.match(line,/^[1-9] · /);
      assert.match(await page.innerText('.trial-caption'),/First comparison on trial 3/);
      await click('[data-do=advance]');await click('[data-do=advance]');
      await page.waitForSelector('.trial-caption:has-text("Compare with trial 1.")');
      await page.close();
    }
    await launch();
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
    assert.equal(await page.inputValue('#voice'),'recorded');
    assert.equal(await page.inputValue('#guide'),'emma');
    assert.match(await page.textContent('#voice option:checked'),/Emma · British English/);
    await page.check('#stereo');
    assert.deepEqual(await page.locator('#sound-solos small').allTextContents(),['Emma · British','Isabella · British','Alice · British']);
    await page.uncheck('#stereo');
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
      const name=await page.innerText('#subject-name');
      assert.equal(name.toLowerCase(),key);
      await click('#subject-button');await fit();
      const picker=page.getByRole('combobox',{name:name+' level',exact:true});
      const topics={maths:'Sector area',biology:'Carbon allocation',chemistry:'Mixing solutions',physics:'Conservation of energy'};
      assert.equal(await picker.inputValue(),'1');
      assert.equal(await picker.locator('option:checked').textContent(),'Level 1 · '+topics[key]);
      if(key!=='physics'){
        assert.equal(await picker.locator('option').count(),1);
        assert.ok((await page.innerText('#level-status')).includes(name));
        assert.doesNotMatch(await page.innerText('#physics-choice'),/Physics|Conservation of energy/);
      }
      await picker.selectOption('1');
      await home();
      assert.equal(await page.innerText('#subject-name'),name);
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
    console.log('Desktop and phone Customise → Done → reload → Play, all subjects, replay, audio, pause, navigation and history passed on '+kind);
  }catch(e){
    console.error((await page.locator('body').innerText()).slice(0,1250));
    await screenshot('failure');throw e;
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
