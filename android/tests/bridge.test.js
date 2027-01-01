'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const vm = require('node:vm');
const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '../bridge.js'), 'utf8');

function setup() {
  const batches = [], updates = [];
  const mobile = {
    open(title) {assert.equal(title, 'A-Levels Relational'); return 42},
    submit(token, message) {
      assert.equal(token, 42);
      assert.ok(message.length <= 2 * 1024 * 1024);
      batches.push(JSON.parse(message));
      return true;
    },
    master(token, value) {updates.push([token, value])},
    bytes() {return 0},
    frames() {return 48000},
  };
  const window = {WorldsAndroid: mobile, btoa};
  vm.runInNewContext(source, {window, queueMicrotask});
  const session = window.WorldsLive.open({onError(error) {throw error}});
  return {session, batches, updates};
}

test('slow PCM is split on sample boundaries before a single final commit', async () => {
  const {session, batches} = setup();
  const pcm = Float32Array.from({length: 991123}, (_, i) => (i % 131) / 131);
  session.push('voice', pcm, 48000, 0, 0.75, 2, true);
  session.commit(pcm.length / 48000, true);
  await Promise.resolve();
  assert.ok(batches.length > 1);
  assert.ok(batches.slice(0, -1).every(b => !b.last && b.until === 0));
  assert.ok(batches.at(-1).last);
  assert.equal(batches.at(-1).until, pcm.length);
  const words = batches.flatMap(b => b.words);
  const cues = batches.flatMap(b => b.cues);
  assert.equal(cues.length, words.length);
  let count = 0;
  for (const [index, [id, hz, base64]] of words.entries()) {
    const data = Buffer.from(base64, 'base64');
    assert.equal(hz, 48000);
    assert.deepEqual(cues[index], [id, count, 0.75, 2, true]);
    assert.equal(data.readInt16LE(0), Math.round(pcm[count] * 32768));
    count += data.length / 2;
  }
  assert.equal(count, pcm.length);
});

test('simultaneous clauses keep channel placement and live master control', async () => {
  const {session, batches, updates} = setup();
  for (let lane = 0; lane < 3; lane++) {
    session.push('lane' + lane, new Float32Array(16000), 16000, 0, 1, lane);
  }
  session.commit(1);
  await Promise.resolve();
  assert.deepEqual(batches[0].cues.map(c => [c[1], c[3]]), [[0, 0], [0, 1], [0, 2]]);
  session.setMaster(1.5);
  assert.deepEqual(updates, [[42, 1.5]]);
  assert.equal(session.time(), 1);
});
