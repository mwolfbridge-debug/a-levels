'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const subjects=require('../subjects.js');
const labels=s=>[...new Set(s.match(/(?<![A-Za-z])[A-ZΩ](?![A-Za-z])/gu))];
const random=initial=>()=>((initial=Math.imul(1664525,initial)+1013904223)>>>0)/2**32;
const ratios={'a fifth of':1/5,'a quarter of':1/4,'a third of':1/3,'two fifths of':2/5,
  half:1/2,'three fifths of':3/5,'two thirds of':2/3,'three quarters of':3/4,
  'four fifths of':4/5,'':1,'five quarters of':5/4,'four thirds of':4/3,'three halves of':3/2,
  'five thirds of':5/3,twice:2,'five halves of':5/2,'three times':3};

// Recover the displayed fractions without reading any internal amount,
// calculated state, proposed answer, or comparison metadata.
function parseParts(subject,clauses,warm) {
  const body=clauses.slice(0,warm?3:2).join(' ');
  const factor=body.match(/half|a fifth|a quarter|a third|two fifths/)[0];
  const fraction=ratios[factor==='half'?factor:factor+' of'];
  const share=body.includes('three to one')?3/4:body.includes('two to one')?2/3:1;
  let names;
  if(subject==='maths'){
    const shaded=body.includes(' shaded');
    const first=body.match(shaded?/Disc ([A-ZΩ])/i:/sector ([A-ZΩ])/i)[1];
    names=shaded?[first+'’s shaded area',first+'’s unshaded area']:
      [first+'’s area',...labels(clauses.at(warm?2:1)).map(x=>x+'’s area')];
  }else if(subject==='biology'){
    const first=body.match(/seedling ([A-ZΩ])/i)[1];
    names=[first+'’s carbon loss',...labels(clauses.at(warm?2:1)).map(x=>x+'’s carbon store')];
  }else{
    const sampled=body.includes('Sampling');
    const first=body.match(sampled?/Flask ([A-ZΩ]) receives/:/Flask ([A-ZΩ]) takes/)[1];
    names=sampled?[first+'’s sampled salt mass',first+'’s remaining salt mass']:
      [first+'’s salt mass',...labels(clauses.at(warm?2:1)).map(x=>x+'’s salt mass')];
  }
  const values=[fraction,(1-fraction)*share,(1-fraction)*(1-share)];
  return Object.fromEntries(names.map((name,i)=>[name,values[i]]));
}
function residual(subject,clauses,old) {
  const inputName=Object.keys(old)[1];
  assert.ok(clauses[0].includes(subject==='chemistry'?inputName.replace('salt mass','solution'):inputName));
  const current=parseParts(subject,clauses,false);
  const terms={...old};
  for(const [name,value] of Object.entries(current))terms[name]=value*old[inputName];
  function readTerm(text) {
    const name=Object.keys(terms).find(k=>text.endsWith(k));
    assert.ok(name,text);
    const amount=ratios[text.slice(0,-name.length).trim()]*terms[name];
    assert.ok(Number.isFinite(amount),text);
    return amount;
  }
  const [left,right]=clauses[2].slice(0,-1).split(/ matches | equals /);
  return readTerm(left)-right.split(' plus ').map(readTerm).reduce((a,b)=>a+b);
}

for(const [name,subject] of Object.entries(subjects)){
  test(name+' · independent reconstruction of all three shared link counts and comparison verdicts',()=>{
    const rng=random(1023);
    for(const n of [1,3,20])for(const links of ['mixed',1,2,3]){
      const rows=subject.generate({n,links,count:n+300,rng});
      for(const [i,row] of rows.entries()){
        assert.equal(row.clauses.length,3);
        assert.equal(row.clauses.join(' '),row.text);
        assert.equal(row.speech,row.text);
        assert.match(row.text,/^[A-Za-zΩ’ ,.]+$/u);
        assert.doesNotMatch(row.text+row.explanation,/shaft|heat|gain|electrical|undefined|NaN|Infinity|lifting work/);
        assert.deepEqual(labels(row.text).sort(),row.letters.slice().sort());
        if(i<n){assert.equal(row.match,null);continue}
        const prior=rows[i-n];
        const shared=labels(prior.text).filter(x=>row.letters.includes(x));
        assert.deepEqual(shared.sort(),row.shared.slice().sort());
        if(links!=='mixed')assert.equal(shared.length,links);
        const old=parseParts(name,prior.clauses,i-n<n);
        const error=residual(name,row.clauses,old);
        assert.equal(Math.abs(error)<1e-8,row.match,prior.text+' '+row.text);
        for(const [key,v] of Object.entries(old)){
          const slope=residual(name,row.clauses,{...old,[key]:v+1})-error;
          assert.ok(Math.abs(slope)>1e-8);
          const changed=row.match?2*v:v-error/slope;
          assert.ok(changed>0);
          assert.equal(Math.abs(residual(name,row.clauses,{...old,[key]:changed}))<1e-8,!row.match);
        }
      }
    }
  });

  test(name+' · explicit matches, independent N-back comparisons, and streaming after restore',()=>{
    const rng=random(103);
    let previous=subject.next({links:3,rng});
    for(let i=0;i<100;i++){
      const match=i%3===0;
      previous=subject.next({previous:JSON.parse(JSON.stringify(previous)),links:1+i%3,rng,match,rate:match?0:1});
      assert.equal(previous.match,match);
    }
    for(const rate of [0,1])assert.ok(subject.generate({rate,count:100,rng}).slice(1).every(p=>p.match===Boolean(rate)));
  });
}
