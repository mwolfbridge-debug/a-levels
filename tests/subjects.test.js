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
  const first=body.match(/seedling ([A-ZΩ])/i)[1];
  const names=[first+'’s carbon loss',...labels(clauses.at(warm?2:1)).map(x=>x+'’s carbon store')];
  const values=[fraction,(1-fraction)*share,(1-fraction)*(1-share)];
  return Object.fromEntries(names.map((name,i)=>[name,values[i]]));
}
function residual(subject,clauses,old) {
  const inputName=Object.keys(old)[1];
  assert.ok(clauses[0].includes(inputName));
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
        if(name==='maths'){
          checkSectors(prior,row);
          continue;
        }
        if(name==='chemistry'){
          checkSolutions(prior,row);
          continue;
        }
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

// Reconstruct both sectors and the decision directly from the spoken English.
function readSectors(row){
  const values={};
  for(const sentence of row.text.split('. ')){
    const m=sentence.match(/^(?:Sector )?([A-ZΩ]) (.+)/u);
    if(!m)continue;
    const id=m[1]; values[id+'r']=values[id+'a']=1;
    for(const part of m[2].replace(/\.$/,'').split(' and ')){
      const [,factor,axis]=part.match(/^(halves|increases|doubles) the (radius|angle)(?: by half)?$/);
      values[id+axis[0]]={halves:.5,increases:1.5,doubles:2}[factor];
    }
  }
  return values;
}
function checkSectors(prior,row){
  const a=readSectors(prior),b=readSectors(row);
  function difference(data){
    const v={...data,...b};
    const sides=row.clauses[2].slice('In area '.length,-1).split(' equals ').map(side=>
      side.split(' plus ').reduce((sum,s)=>{
        const [,double,r,t]=s.match(/^(twice )?([A-ZΩ])(?:’s radius with ([A-ZΩ])’s angle)?$/u);
        return sum+(double?2:1)*v[r+'r']**2*v[(t||r)+'a'];
      },0));
    return sides[0]-sides[1];
  }
  const err=difference(a);
  assert.equal(err===0,row.match);
  for(const id of row.shared)for(const axis of ['r','a']){
    const key=id+axis,base=difference({...a,[key]:0});
    assert.notEqual(base,err);
    const alt=row.match?2*a[key]:a[key]*(-base/(err-base))**(axis==='r'?.5:1);
    assert.ok(alt>0);
    assert.equal(Math.abs(difference({...a,[key]:alt}))<1e-9,!row.match);
  }
  const ids=Object.keys(a).filter(k=>k.endsWith('r')).map(k=>k[0]);
  assert.ok(ids.some((x,i)=>ids.slice(i+1).some(y=>{
    const v={...a};
    for(const axis of ['r','a'])[v[x+axis],v[y+axis]]=[a[y+axis],a[x+axis]];
    return (difference(v)===0)!==row.match;
  })));
}

// Parse only the player-facing English. Do not consult the generator's
// values, portions or requested answer when reconstructing the mixtures.
function readFlasks(row){
  const out={},factors={half:.5,double:2,triple:3};
  for(const sentence of row.text.split('. ')){
    if(!sentence.includes(' has '))continue;
    const m=sentence.replace(/\.$/,'').match(/^(?:Flask )?([A-ZΩ]) has (?:(half|double|triple) volume)?(?: at )?(?:(half|double|triple) strength)?$/u);
    assert.ok(m&&(m[2]||m[3]),sentence);
    out[m[1]]=[factors[m[2]]??1,factors[m[3]]??1];
  }
  return out;
}
function checkSolutions(prior,row){
  assert.doesNotMatch(row.text,/[?,0-9]/);
  const old=readFlasks(prior),now=readFlasks(row);
  assert.match(row.clauses[2],/ in concentration\.$/);
  const sides=row.clauses[2].replace(/ in concentration\.$/,'').split(' matches ').map(
    x=>x.split(' plus ').map(t=>{
      const [,part,k]=t.match(/^([Hh]alf )?([A-ZΩ])$/u);
      return [k,part ? .5 : 1];
    }));
  assert.equal(sides.length,2);
  assert.ok(sides.every(side=>side.length>=2));
  const ids=sides.flat().map(([k])=>k);
  assert.deepEqual(ids.slice().sort(),row.letters.slice().sort());
  assert.deepEqual(ids.filter(k=>old[k]).sort(),row.shared.slice().sort());
  const data={...old,...now};
  // Cross multiply the two independent concentration totals.
  function residual(){
    const [[a,b],[c,d]]=sides.map(side=>side.reduce(([n,v],[k,f])=>{
      const [vol,strength]=data[k];
      return [n+vol*strength*f,v+vol*f];
    },[0,0]));
    return a*d-c*b;
  }
  const delta=residual();
  assert.equal(delta===0,row.match);
  for(const id of ids)for(const axis of [0,1]){
    const saved=data[id][axis];
    data[id][axis]=0;
    const intercept=residual();
    assert.notEqual(intercept,delta);
    const replacement=delta?saved*intercept/(intercept-delta):2*saved;
    assert.ok(replacement>0&&Number.isFinite(replacement));
    data[id][axis]=replacement;
    assert.equal(Math.abs(residual())<1e-8,!row.match);
    data[id][axis]=saved;
  }
  const previous=Object.keys(old);
  assert.ok(previous.some((x,i)=>previous.slice(i+1).some(y=>{
    [data[x],data[y]]=[data[y],data[x]];
    const changed=(residual()===0)!==row.match;
    [data[x],data[y]]=[data[y],data[x]];
    return changed;
  })));
}

test('Chemistry · every reference can reach any link count and either answer',()=>{
  const engine=subjects.chemistry;
  const rng=random(76);
  const find=new Map();
  for(const links of [2,3]){
    // A fixed random stream can select each reference without a test hook.
    for(let i=0;i<1000;i++){
      const row=engine.next({links,rng});
      find.set(JSON.stringify(row.state.values),row);
    }
  }
  assert.equal(find.size,103);
  for(const warm of find.values()){
    for(let active=1;active<=warm.state.ids.length;active++){
      const previous={...warm,state:{...warm.state,links:active}};
      for(const links of [1,2,3])for(const match of [true,false]){
        const row=engine.next({previous,links,match,rng});
        assert.equal(row.shared.length,active);
        assert.equal(row.match,match);
        checkSolutions(previous,row);
      }
    }
  }
});
