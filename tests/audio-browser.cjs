const {chromium}=require('playwright-core')
;(async()=>{
const browser=await chromium.launch({channel:'chrome',args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
try{
const page=await browser.newPage();page.on('pageerror',e=>console.error(e));page.on('console',m=>{if(m.type()==='error')console.error(m.text())});
await page.goto(process.argv[2]||'http://127.0.0.1:8198/');
const answer=await page.evaluate(async()=>{
const speech=window.__relationalSpeech, g=window.PhysicsRounds, p=speech.createPlayer(window), logs=[];
const q=x=>logs.push(x);
const rms=x=>Math.sqrt(x.reduce((s,y)=>s+y*y,0)/x.length);
const validate=(v,m)=>{if(!v)throw Error(m)};
const setup=await p.prepare();validate(setup,'audio');
const mono=g.planRound({stereo:false,n:1,count:1}).ensure(0).trial;
const first=await p.prepareTrial(mono,{premiseRate:1});
validate(first.duration>0&&first.buffer.numberOfChannels===1,'solo playback');
const online=location.protocol!=='file:';
if(online)validate(!globalThis.PHYSICS_VOICES[1],'headphones requested during solo play');
for(const lane of [0,1,2,undefined]){
 let tr=g.headphoneDemo(lane).trial;
 const x=await p.prepareTrial(tr,{premiseRate:1.25,laneGains:[.5,1.1,1.3]});
 const a=rms(x.buffer.getChannelData(0)),b=rms(x.buffer.getChannelData(1));
 q(['lane',lane??'all',a,b,x.duration]);
 if(lane===0)validate(a>0&&b===0,'left');
 if(lane===1)validate(a===b&&a>0,'centre');
 if(lane===2)validate(a===0&&b>0,'right');
}
// Sample each added subject in both audio modes, including a comparison
// which draws on three shared identities from two trials earlier.
for(const subject of ['maths','biology','chemistry']){
 for(const stereo of [false,true]){
  const tr=g.planRound({subject,stereo,n:2,count:1,links:'3',probability:50}).ensure(2).trial;
  const x=await p.prepareTrial(tr,{premiseRate:1.25});
  validate(x.markers.length===1&&x.duration>0,subject+' missing voice');
  validate(x.buffer.numberOfChannels===(stereo?2:1),subject+' channels');
  for(let c=0;c<x.buffer.numberOfChannels;c++){
   validate(rms(x.buffer.getChannelData(c))>.005,subject+' silent channel '+c);
  }
  q([subject,stereo,x.duration]);
 }
}
for(let stereo of [false,true]){
 const tr=g.planRound({stereo,n:1,count:3,prefix:true,suffix:true,probability:50}).ensure(1).trial;
 for(const rate of [1.8,1,.65,.25]){
   let now=performance.now();
   const x=await p.prepareTrial(tr,{premiseRate:rate,rate:1.25,gap:.5,volume:.6});
   q([stereo,rate,x.duration,x.markers.length,x.segments.length,rms(x.buffer.getChannelData(0)),rms(x.numberBuffer.getChannelData(0)),Math.round(performance.now()-now)]);
   validate(x.markers.length===3&&x.segments.length===9,'markers');
   validate(x.buffer.numberOfChannels===(stereo?2:1),'channels');
   validate(rms(x.numberBuffer.getChannelData(0))>0,'numbers');
   for(const segment of x.segments)if(segment.type==='statement'){
      validate(rms(x.premiseBuffer.getChannelData(0).slice(Math.round(segment.start*x.sampleRate),Math.round(segment.end*x.sampleRate)))>.01,'speech');
   }
 }
}
for(let voice of ['heart','emma']){
 const x=await p.prepareGuide(voice,1.25);q(['guide',voice,x.duration]);
}
for(let stereo of [false,true]){
 p.beginPlayback({stereo,requiresStereo:stereo,paused:()=>false});
 const s=p.openSampler(stereo,{premiseRate:1.8},()=>{},()=>{},false);
 const tr=g.planRound({stereo,n:1,count:2,prefix:true,suffix:true,probability:50}).ensure(1).trial;
 const x=await s.trial(tr);
 validate(x.duration>0&&x.parts.length>10,'live');
 q(['live',stereo,x.duration,x.parts.length,x.parts.map(v=>v.lane).join('')]);
 s.schedule(x,p.audioTime()+.2);s.close();
}
p.release();
return logs;
});
console.log(JSON.stringify(answer,null,1))
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
