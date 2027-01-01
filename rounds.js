/* The UI and audio queue use the same lazy plan. Prefetching a future
   trial never reveals its comparison or writes a result to history. */
(function(root) {
'use strict';
const node=typeof module!=='undefined'&&module.exports;
const engines={physics:node?require('./physics.js'):root.Physics,
  ...(node?require('./subjects.js'):root.Subjects)};
const original=node?require('./guided.js'):root.GuidedPhysics;
const LETTERS=[...'ABCDEFGHIJKLMNOPQRSTUVWXYZΩ'];
const defaults=['an astronomical observatory','a beehive','a courtroom','a dance studio',
  'an electrical grid','a flooded forest','a glassworks','a hospital ward','an ice rink','a jazz club',
  'a kite festival','a lighthouse','a monastery','a newsroom','an orchestra','a printing press',
  'a quarry','a railway station','a submarine','a theatre','an underwater reef',
  'a violin workshop','a weather station','an X-ray lab','a yacht race','a zero-gravity lab','a space station'];
const letterKey=Object.fromEntries(LETTERS.map((l,i)=>[l,defaults[i]]));
const positions=['Left','Centre','Right'];
const suggestedTrials=n=>10*n;
function shuffled(key,rng){
  const pool=LETTERS.map(l=>key[l]);
  return Object.fromEntries(LETTERS.map(l=>[l,pool.splice(Math.floor(rng()*pool.length),1)[0]]));
}
function trialOf(premises,config,rng){
  const letters=[...new Set(premises.flatMap(p=>p.letters||p.text.match(/\b[A-Z]\b/g)))];
  const trial={premises,letters,stereo:!!config.stereo};
  const digits=()=>premises.map(()=>1+Math.floor(rng()*9));
  if(config.prefix)trial.numberPrefixes=digits();
  if(config.suffix)trial.numberSuffixes=digits();
  return trial;
}
// Only the selected extension is kept by the game. Existing round plans
// close over their own engine, including during audio prefetch.
let extension;
function preparePhysics(level,engine){
  const invalid=()=>{throw new TypeError('Invalid Physics level '+level)};
  if(!Number.isSafeInteger(level)||level<2||engine?.level!==level||
     typeof engine.tip!=='string'||!engine.tip.trim()||typeof engine.next!=='function'||
     typeof engine.pattern!=='function')invalid();
  let seed=201;
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/2**32;
  const pattern=engine.pattern(rng);
  if(!Array.isArray(pattern)||!pattern.length||!pattern.every(n=>[1,2,3].includes(n)))invalid();
  // Build the help pair before replacing a working session.
  const pair=[];
  for(const links of [2,2,1,3]){
    const previous=pair.at(-1),match=pair.length!==2;
    const p=engine.next({previous,links,match,rng,avoid:[...(previous?.letters||[])],alphabet:LETTERS.join('')});
    if(!p||typeof p.text!=='string'||!p.text.trim()||!Array.isArray(p.clauses)||
       p.clauses.length!==3||!p.clauses.every(c=>typeof c==='string'&&c.trim())||
       !Array.isArray(p.letters)||!p.letters.length||!p.letters.every(c=>LETTERS.includes(c))||
       !Array.isArray(p.shared)||p.match!==(previous?match:null)||
       typeof p.explanation!=='string'||!p.explanation.trim())invalid();
    pair.push(p);
  }
  return {level,engine,pair:pair.slice(0,2)};
}
function setPhysics(pack){extension=pack}
function getPhysics(level){
  if(!extension||extension.level!==level)throw new RangeError('Load the selected Physics level first.');
  return extension;
}
function planRound(config,history=[],rng=Math.random){
  const {subject='physics',mode='free',key=letterKey}=config;
  const level=subject==='physics'?(config.level??1):1;
  const engine=level===1?engines[subject]:getPhysics(level).engine;
  const guided=subject==='physics'&&level===1&&config.guided;
  if(!engine?.next)throw new RangeError('Select a subject.');
  const n=guided?1:config.n, count=guided?1:config.count;
  const size=guided?original.length:config.trialsPerRound??suggestedTrials(n);
  if(!Number.isSafeInteger(size)||size<1)throw new RangeError('Enter a positive whole number of trials.');
  const memory=!guided&&config.carry&&history.every(t=>t.subject===subject&&(t.level??1)===level&&!t.guided)?history.slice(-n):[];
  const entries=[],patterns=Array.from({length:count},()=>[]);
  const roundKey=mode==='round'?shuffled(key,rng):key;
  function linksFor(lane){
    if(config.links&&config.links!=='mixed')return Number(config.links);
    if(!patterns[lane].length)patterns[lane]=engine.pattern(rng);
    return patterns[lane].pop();
  }
  function draw(target){
    // Probability applies once to the joint decision. On a near miss
    // only one of the comparisons changes, at a random position.
    const bad=target&&rng()*100>=config.probability?Math.floor(rng()*count):-1;
    const avoid=[...(target?.letters||[])];
    return Array.from({length:count},(_,i)=>{
      const p=engine.next({previous:target?.premises[i],links:linksFor(i),rng,
        match:i!==bad,avoid,alphabet:LETTERS.join('')});
      avoid.push(...p.letters);
      return p;
    });
  }
  function ensure(index){
    if(index<0||index>=size)return;
    while(entries.length<=index){
      const target=memory[memory.length-n];
      const trial=trialOf(guided?[original[entries.length]]:draw(target),config,rng);
      trial.subject=subject;
      trial.level=level;
      trial.guided=!!guided;
      const cues=mode==='shuffle'?shuffled(key,rng):roundKey;
      const worlds=mode==='free'?{}:Object.fromEntries(trial.letters.map(l=>[l,cues[l]]));
      entries.push({trial,target,worlds,notes:{}});
      memory.push(trial);
      if(memory.length>n)memory.shift();
    }
    return entries[index];
  }
  return {entries,ensure,size,history:()=>memory.slice()};
}
function lines(t) {
  return t.premises.map((p,i)=>(t.numberPrefixes?t.numberPrefixes[i]+' · ':'')+
    p.text+(t.numberSuffixes?' · '+t.numberSuffixes[i]:''));
}
function summary(entry,position,n){
  const {trial,target,worlds,notes}=entry;
  const describe=items=>Object.entries(items).filter(([,v])=>v.trim()).map(([k,v])=>k+' — '+v).join(' · ');
  const result={position,lines:lines(trial),mapping:describe(worlds),notes:describe(notes),stereo:trial.stereo};
  if(target){
    result.against=position-n;
    result.earlier=lines(target);
    result.comparisons=trial.premises.map(({match,shared,explanation})=>({match,shared,explanation}));
    result.match=result.comparisons.every(c=>c.match);
    for(const [label,field] of [['Before','numberPrefixes'],['After','numberSuffixes']]){
      if(trial[field])result[label]=trial[field].map((x,i)=>(i+1)+' '+(x===target[field][i]?'match':'different')).join(', ');
    }
  }
  return result;
}
const stereoRows=t=>t.premises.map(p=>p.clauses);
// Keep the demonstration the same in the text, solo and combined voices.
const examples={physics:original};
function example(index,stereo=false,subject='physics',level=1){
  if(subject==='physics'&&level!==1){
    return {trial:trialOf([getPhysics(level).pair[index]],{stereo},Math.random),worlds:{}};
  }
  if(!examples[subject]){
    let seed=201;
    const rng=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/2**32;
    examples[subject]=engines[subject].generate({count:2,n:1,rate:1,links:2,rng});
  }
  return {trial:trialOf([examples[subject][index]],{stereo},Math.random),worlds:{}};
}
function headphoneDemo(lane,subject,level=1){
  const demo=example(1,true,subject,level);
  if(lane!=null)demo.trial.soloLane=lane;
  return demo;
}
function audioSample(s){return planRound(s).ensure(0)}
const api={preparePhysics,setPhysics,LETTERS,letterKey,positions,suggestedTrials,planRound,lines,summary,stereoRows,example,headphoneDemo,audioSample};
if(node)module.exports=api;else root.PhysicsRounds=api;
})(globalThis);
