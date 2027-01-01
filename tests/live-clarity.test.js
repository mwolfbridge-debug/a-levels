'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');

// Use the actual portable encoder and mixer without a browser media element.
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const env=vm.createContext({window:{},atob,MessageChannel,queueMicrotask,TextEncoder});
vm.runInContext(read('portable-opus.js'),env);
vm.runInContext(read('live-media.js').replace('env.WorldsLive=', 'env.taskMixer=taskMixer;env.WorldsLive='),env);

for(const channels of [1,2]){
  test(`Live Opus (${channels}ch) preserves treble and timing across cached cues`,{timeout:5000},async t=>{
    const codec=env.window.WorldsCodec(),frames=[],ends=[];
    let config;
    class Probe extends codec.AudioEncoder{
      configure(c){config=c;super.configure(c)}
      encode(frame){frames.push(frame.data.slice());super.encode(frame)}
    }
    const worker=env.window.taskMixer({...codec,AudioEncoder:Probe});
    t.after(()=>worker.terminate());
    const done=new Promise((resolve,reject)=>{
      worker.onmessage=({data})=>{
        if(data.error)reject(Error(data.error));
        if(data.bytes)ends.push(data.end);
        if(data.done)resolve();
      };
    });
    // Offset both plays from packet boundaries, including a second cue that
    // starts in a partially filled frame and reuses the same source samples.
    const tone=i=>.4*Math.sin(2*Math.PI*9000*i/48000);
    const pcm=Float32Array.from({length:12001},(_,i)=>tone(i*2));
    const cue={key:1,start:31,gain:1,lane:0};
    const second=cue.start+pcm.length*2,end=second+pcm.length*2;
    worker.postMessage({channels});
    worker.postMessage({parts:[{...cue,pcm,hz:24000}],until:second});
    worker.postMessage({parts:[{...cue,start:second}],until:end,final:true});
    await done;

    assert.equal(config.sampleRate,48000);
    assert.equal(config.numberOfChannels,channels);
    assert.ok(config.bitrate>=(channels===2?144000:80000));
    assert.equal(config.opus.frameDuration,20000);
    assert.ok(config.opus.complexity>=8);
    assert.ok(frames.every(f=>f.length===960*channels));
    assert.ok(ends.length>=3&&ends.every((e,i)=>!i||e>ends[i-1]));
    assert.equal(Math.round(ends.at(-1)*48000),frames.length*960);
    assert.ok(frames.length*960>=end);
    if(channels===2)assert.ok(frames.every(f=>f.subarray(960).every(x=>x===0)));
    const output=new Float32Array(frames.length*960);
    frames.forEach((f,i)=>output.set(f.subarray(0,960),i*960));
    for(const start of [cue.start,second]){
      // Check every sample away from the filter's two short edge regions.
      let worst=0;
      for(let i=40;i<pcm.length*2-40;i++)worst=Math.max(worst,Math.abs(output[start+i]-tone(i)));
      assert.ok(worst<.001,'9 kHz interpolation or packet discontinuity, error '+worst);
    }
    assert.ok(output.subarray(end).every(x=>x===0));
  });
}
