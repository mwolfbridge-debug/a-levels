'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const rounds=require('../rounds.js');
const preset=require('../guided.js');
let state=182764;
function rng(){return ((state=Math.imul(1664525,state)+1013904223)>>>0)/2**32}
const config={n:1,links:'mixed',count:1,probability:50,mode:'free'};
const letters=text=>[...new Set(text.match(/(?<![a-zA-Z])[A-ZΩ](?![a-zA-Z])/gu))];
const intersection=(a,b)=>a.filter(v=>b.includes(v)).sort();

test('The ten original trials, their shared devices and their local balances',()=>{
  const plan=rounds.planRound({...config,guided:true,n:8,count:3,trialsPerRound:55},[],rng);
  assert.equal(plan.size,10);
  plan.ensure(9);
  const verdicts=[null,true,false,true,true,false,false,true,true,false];
  for(let i=0;i<10;i++){
    const entry=plan.entries[i];
    const result=rounds.summary(entry,i+1,1);
    assert.deepEqual(result.lines,[preset[i].text]);
    assert.equal(preset[i].clauses.join(' '),preset[i].text);
    assert.equal(result.match??null,verdicts[i]);
    if(i)assert.deepEqual(intersection(letters(result.lines[0]),letters(result.earlier[0])),[...preset[i].shared].sort());
  }
  assert.equal(preset.reduce((v,p)=>v+p.shared.length,0),18);
  assert.equal(rounds.planRound({...config,guided:true,carry:true},plan.history()).ensure(0).target,undefined);
});
test('Every combination uses the exact N-back trial and no extra identities',()=>{
  for(const n of [1,2,5,20])for(const links of ['mixed','1','2','3'])for(const count of [1,2,3]){
    const cfg={...config,n,count,links,prefix:true,suffix:true,stereo:true,mode:'round'};
    const plan=rounds.planRound(cfg,[],rng);
    assert.equal(plan.size,n*10);
    const all=plan.ensure(plan.size-1);
    assert.equal(plan.ensure(plan.size-1),all);
    for(const [i,entry] of plan.entries.entries()){
      const {trial,target}=entry;
      assert.equal(target,plan.entries[i-n]?.trial);
      const shown=trial.premises.flatMap(row=>letters(row.text));
      assert.equal(new Set(shown).size,shown.length);
      assert.deepEqual(intersection(shown,target?.letters??[]),trial.premises.flatMap(row=>row.shared).sort());
      assert.equal(rounds.stereoRows(trial).length,count);
      assert.equal(trial.numberPrefixes.length,count);
      assert.equal(trial.numberSuffixes.length,count);
      assert.deepEqual(Object.keys(entry.worlds),trial.letters);
      for(const row of trial.premises){
        assert.equal(row.match===null,i<n);
        if(i>=n&&links!=='mixed')assert.equal(row.shared.length,+links);
      }
      if(i>=n){
        const result=rounds.summary(entry,i+1,n);
        assert.equal(result.against,i+1-n);
        assert.equal(result.match,trial.premises.every(x=>x.match));
        assert.equal(result.Before.split(', ').length,count);
      }
    }
    if(links==='mixed')for(let j=0;j<count;j++){
      const sizes=plan.entries.slice(n,n+9).map(e=>e.trial.premises[j].shared.length);
      assert.deepEqual(sizes.sort(),[1,1,2,2,2,2,2,3,3]);
    }
  }
});
test('N-back spans shorter rounds only with carry and ignores all palace activity',()=>{
  let history=[],seen=[];
  for(let k=0;k<9;k++){
    const plan=rounds.planRound({...config,n:5,carry:true,trialsPerRound:2},history,rng);
    for(let i=0;i<2;i++){
      const {trial,target}=plan.ensure(i);
      assert.equal(target,seen.at(-5));seen.push(trial);
    }
    history=plan.history();
    assert.ok(history.length<=5);
    assert.equal(rounds.planRound(config,history,rng).ensure(0).target,undefined);
  }
});
test('Whole-trial match probability and lazy generation',()=>{
  for(const probability of [0,35,50,100]){
    const plan=rounds.planRound({...config,count:3,probability,trialsPerRound:Number.MAX_SAFE_INTEGER},[],rng);
    let matches=0;
    for(let i=1;i<=3000;i++){
      const {trial}=plan.ensure(i);
      const misses=trial.premises.filter(p=>!p.match);
      assert.ok(misses.length<=1);
      if(!misses.length)matches++;
    }
    assert.equal(plan.entries.length,3001);
    if([0,100].includes(probability))assert.equal(matches,30*probability);
    else assert.ok(Math.abs(matches/30-probability)<4);
  }
});

test('Changing subject resets the N-back chain and isolates the Physics replay',()=>{
  const cfg={...config,carry:true,trialsPerRound:15,stereo:true,links:3,count:3};
  let previous=[];
  for(const subject of ['physics','maths','biology','chemistry']){
    const plan=rounds.planRound({...cfg,subject,guided:subject!=='physics'},previous,rng);
    assert.equal(plan.size,15);
    assert.ok(!plan.ensure(0).target);
    for(let i=1;i<15;i++){
      const entry=plan.ensure(i);
      assert.equal(entry.target,plan.entries[i-1].trial);
      assert.equal(entry.trial.subject,subject);
      assert.deepEqual(entry.trial.premises.map(p=>p.clauses.length),[3,3,3]);
      assert.equal(entry.trial.letters.length,18);
      assert.equal(intersection(entry.trial.letters,entry.target.letters).length,9);
    }
    previous=plan.history();
  }
});
