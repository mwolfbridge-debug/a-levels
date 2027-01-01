'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const physics=require('../physics.js');
const subjects=require('../subjects.js');
const guided=require('../guided.js');
const rounds=require('../rounds.js');
const speech=require('../speech.js');
require('../speech/physics-voices.js');
require('../speech/physics-headphones.js');

test('Every clip decodes bit-for-bit to its mastered PCM16 samples',()=>{
  const {createHash}=require('node:crypto');
  for(const group of [[0],[1,2]]){
    const hash=createHash('sha256');
    for(const lane of group){
      const bank=globalThis.PHYSICS_VOICES[lane];
      for(const name of Object.keys(bank).sort()){
        const samples=speech.unpackVoice(bank[name]);
        // A soft transient before a long gap must not delay the start
        // of each clip, particularly during slow three-way playback.
        assert.ok(samples.subarray(0,2400).some(x=>Math.abs(x)>.012),'delayed onset: '+name);
        const pcm=Buffer.alloc(samples.length*2);
        for(let i=0;i<samples.length;i++)pcm.writeInt16LE(samples[i]*32768,i*2);
        hash.update(pcm);
      }
    }
    assert.equal(hash.digest('hex'),globalThis.PHYSICS_PCM_HASH[group[0]]);
  }
});

test('All 27 device labels, including possessives, have distinct recordings on each channel',()=>{
  for(let lane=0;lane<3;lane++){
    const clips=new Set();
    for(const l of rounds.LETTERS){
      for(const suffix of ['', '’s']){
        const key=l+suffix.replace('’',"'");
        assert.deepEqual(speech.phraseKeys(l+suffix,lane),[lane+':'+key]);
        const data=globalThis.PHYSICS_VOICES[lane][key];
        assert.ok(data.length>100);
        clips.add(data);
      }
    }
    assert.equal(clips.size,2*rounds.LETTERS.length);
  }
});

test('All four subjects reproduce their text in order in mono and three-way narration',()=>{
  let seed=792;
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/2**32;
  const check=(line,lane)=>{
    const keys=speech.phraseKeys(line,lane);
    assert.ok(keys.every(k=>k.startsWith(lane+':')));
    const spoken=keys.map(k=>k.slice(2)).join(' ').replace(/ ([,.])/g,'$1');
    const expected=line.replaceAll('’',"'").replace(/\b[A-Z][a-z]+/g,w=>w.toLowerCase());
    assert.equal(spoken,expected);
  };
  function verify(row){
    check(row.text,0);
    row.clauses.forEach(check);
  }
  guided.forEach(verify);
  for(const engine of [physics,subjects.maths,subjects.biology,subjects.chemistry]){
    for(const links of ['mixed',1,2,3])for(const rate of [0,1]){
      engine.generate({count:600,n:3,rate,links,rng,alphabet:rounds.LETTERS.join('')}).forEach(verify);
    }
  }
});

test('Pitch-preserving narration renders non-silent PCM and respects speed and gaps',async()=>{
  const decoder={sampleRate:16000,decodeAudioData(){throw Error('Narration should use local samples')}};
  const read=(premises,premiseRate,gap=0)=>speech.buildTrialSequence({premises},{premiseRate,gap},decoder);
  const sample=guided.slice(0,2);
  const normal=await read(sample,1);
  const fast=await read(sample,1.8,.5);
  const slow=await read(sample,.25,.5);
  assert.equal(normal.markers.length,2);
  // Check the exact number of silent frames, avoiding binary rounding of seconds.
  for(const track of [fast,slow]){
    const start=Math.round(track.markers[0].end*track.sampleRate);
    const end=Math.round(track.markers[1].start*track.sampleRate);
    assert.equal(end-start,track.sampleRate/2);
    assert.ok(track.samples.subarray(start,end).every(x=>x===0));
  }
  assert.ok(Math.abs((fast.duration-.5)*1.8-normal.duration)<.01);
  assert.ok(Math.abs((slow.duration-.5)*.25-normal.duration)<.01);
  const lessons=await Promise.all(Object.values(subjects).map(engine=>
    read(engine.generate({count:2,n:1,rate:1,links:3}),1)));
  for(const item of [normal,fast,slow,...lessons]){
    const peak=item.samples.reduce((m,x)=>Math.max(m,Math.abs(x)),0);
    assert.ok(peak>.1&&peak<=1);
  }
});

test('Guided trials use continuous 24 kHz readings for mono and each of three headphone lanes',()=>{
  assert.equal(globalThis.PHYSICS_VOICE_HZ,24000);
  for(const row of guided){
    assert.equal(speech.phraseKeys(row.text).length,1);
    row.clauses.forEach((line,lane)=>assert.equal(speech.phraseKeys(line,lane).length,1));
  }
});
