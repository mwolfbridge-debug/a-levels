'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const html=read('sentience.html');
const screen=vm.createContext({atob});
for(const script of html.matchAll(/<script src="(speech\/[a-z-]+\.js)\?/g)){
  vm.runInContext(read(script[1]),screen,{filename:script[1]});
}
vm.runInContext(html.split('<script data-bundled-file="number-speech.js">')[1].split('</script>')[0],screen);
const {__numberSpeechData:bank,__numberSpeechAudio:api}=screen;

test('British Emma reads the same nine WAV digits in premises, Imagi Loci and solo training',()=>{
  assert.equal(bank.voice,'bf_emma');
  const wavs=JSON.parse(read('speech/small-digits.json'));
  for(let digit=1;digit<=9;digit++){
    const wav=Buffer.from(wavs[digit],'base64');
    assert.equal(wav.toString('ascii',0,4),'RIFF');
    assert.equal(wav.toString('ascii',8,12),'WAVE');
    assert.equal(wav.readUInt16LE(22),1);
    assert.equal(wav.readUInt32LE(24),bank.sampleRate);
    assert.equal(wav.readUInt16LE(34),16);
    assert.equal(wav.subarray(44).toString('base64'),bank.clips.average[digit]);
    assert.deepEqual(api.decodeClip(bank,'average',digit),api.decodeLane(bank,'average',0,digit));
  }
});

test('All 189 headphone readings are present at the correct speed and stay within mix headroom',()=>{
  assert.ok(api.trioAvailable(bank));
  assert.equal(bank.sampleRate,24000);
  assert.equal(Object.keys(api.RATES).length,7);
  const speakers=['bf_emma','bf_isabella','bf_alice'];
  const recordings=new Set();
  for(const [lane,name] of speakers.entries()){
    const channel=bank.trios[lane];
    assert.equal(channel.voice,name);
    assert.equal(channel.sampleRate,bank.sampleRate);
    for(const [rate,speed] of Object.entries(api.RATES)){
      for(let digit=1;digit<=9;digit++){
        const samples=api.decodeLane(bank,rate,lane,digit);
        const original=api.decodeLane(bank,'average',lane,digit);
        assert.equal(samples.length,Math.round(original.length/speed));
        let peak=0;
        for(const value of samples)peak=Math.max(peak,Math.abs(value));
        assert.ok(peak>.05&&peak*(.64+.46)*1.1<1,name+' '+digit+' '+rate);
        recordings.add(channel.clips[rate][digit]);
      }
    }
  }
  assert.equal(recordings.size,189);
  const mix=api.buildSequence([7,3,9,5,1,4],{rate:'average',stereo:true,spacing:'ultra-fast'},bank);
  assert.equal(mix.segments[0].start,mix.segments[2].start);
  assert.equal(mix.segments[3].start,Math.max(...mix.segments.slice(0,3).map(s=>s.end)));
});
