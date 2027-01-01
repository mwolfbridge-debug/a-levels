'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Physics = require('../physics.js');

function random(seed = 813) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

const numbers = {a: 1, two: 2, three: 3, four: 4, five: 5};
const divisors = {half: 2, halves: 2, third: 3, thirds: 3, quarter: 4, quarters: 4, fifth: 5, fifths: 5};
function readFactor(phrase) {
  if (!phrase) return 1;
  if (phrase === 'twice') return 2;
  if (phrase === 'three times') return 3;
  if (phrase === 'half') return 0.5;
  const [number, unit] = phrase.split(' ');
  const result = numbers[number] / divisors[unit];
  assert.ok(result > 0, phrase);
  return result;
}
function term(phrase) {
  const [, factor, name] = phrase.match(/^(?:(.+?) )?(its input|[A-ZΩ]’s (?:gain|electrical output|lifting work|shaft work|heat loss))$/u);
  return {factor: readFactor(factor), name};
}
function labels(text) {
  return [...new Set(text.match(/(?<![A-Za-z])[A-ZΩ](?![A-Za-z])/gu))];
}

// Independently read the displayed English. No access to .state, .check
// or the answer while reconstructing these conservation equations.
function parse(text) {
  const sentences = text.slice(0, -1).split('. ');
  const warmup = sentences[0].includes(' powers ') || sentences[0].includes(' drives ');
  const [first, second, claim] = sentences.slice(warmup ? 1 : 0);
  const [m] = labels(first);
  const [verb, amount] = first.split(/ (?:converts|delivers|with|dissipates) /);
  const {factor, name: input} = term(amount.split(/ as | to heat/)[0]);
  const useful = second.includes('dissipates') ? factor : 1 - factor;
  const amounts = {[m + '’s heat loss']: 1 - useful};
  if (second.includes('split the rest')) {
    const [a, b] = labels(second);
    const share = second.endsWith('three to one') ? 3 : 2;
    amounts[a + '’s gain'] = useful * share / (share + 1);
    amounts[b + '’s gain'] = useful / (share + 1);
  } else if (first.includes(' delivers ') || second.includes(' delivers ')) {
    const output = (first + ' ' + second).match(/ as (shaft work|lifting work|electrical energy)/)[1];
    amounts[m + '’s ' + output.replace('energy', 'output')] = useful;
  } else {
    const [id] = first.includes(' with ') ? labels(verb).slice(1) : labels(second);
    amounts[id + '’s gain'] = useful;
  }
  assert.ok(Object.values(amounts).every(x => x > 0));
  assert.ok(Math.abs(Object.values(amounts).reduce((a, b) => a + b) - 1) < 1e-10);
  if (warmup) return {amounts};
  const [lhs, ...rhs] = claim.split(/ equals | matches | plus /).map(term);
  function residual(prior) {
    const value = ({factor, name}) => factor * (prior[name] ?? amounts[name] * prior[input]);
    return value(lhs) - rhs.reduce((total, t) => total + value(t), 0);
  }
  return {amounts, residual};
}

function checkPair(prior, current) {
  const shared = labels(prior.text).filter(id => labels(current.text).includes(id));
  assert.deepEqual(shared.sort(), current.shared.slice().sort());
  const {amounts} = parse(prior.text);
  const {residual} = parse(current.text);
  const error = residual(amounts);
  assert.ok(Number.isFinite(error), current.text);
  assert.equal(Math.abs(error) < 1e-9, current.match, prior.text + '\n' + current.text);

  // Sever exactly one transfer across the pair while fixing every other
  // transfer. A positive replacement must reverse the answer. For a single
  // common letter this checks both its useful output and its heat separately.
  for (const [name, value] of Object.entries(amounts)) {
    const slope = residual({...amounts, [name]: value + 1}) - error;
    assert.ok(Math.abs(slope) > 1e-9, name + ' is redundant');
    const alternative = current.match ? 2 * value : value - error / slope;
    assert.ok(alternative > 0);
    const flipped = residual({...amounts, [name]: alternative});
    assert.equal(Math.abs(flipped) < 1e-9, !current.match);
  }
  // Even a fully visible current sentence admits both results. Vary the
  // predecessor's split only, preserving all names and the apparatus.
  const keys = Object.keys(amounts);
  const splits = keys.length === 3 ? [[2,2,1], [2,3,1], [3,4,2]] : [[1,1], [1,2], [1,3], [1,4]];
  const possible = splits.map(values => Object.fromEntries(keys.map((k, j) => [k, values[j]])));
  assert.equal(possible.filter(a => Math.abs(residual(a)) < 1e-9).length, 1);
}

test('spoken/displayed transfers, exact N-back links, contradictions and indispensable quantities', () => {
  const rng = random(), transitions = new Set();
  for (const n of [1, 2, 3, 7, 13, 32]) {
    for (const links of ['mixed', 1, 2, 3]) {
      const deck = Physics.generate({count: n + 900, n, links, rng});
      for (const [i, item] of deck.entries()) {
        assert.equal(item.clauses.length, 3);
        assert.equal(item.clauses.join(' '), item.text);
        assert.equal(item.speech, item.text);
        assert.deepEqual(labels(item.text).sort(), item.letters.slice().sort());
        assert.doesNotMatch(item.text + item.explanation, /undefined|null|NaN|Infinity|[?]/);
        if (i < n) {
          assert.equal(item.match, null);
          assert.deepEqual(item.shared, []);
          continue;
        }
        const prior = deck[i - n];
        checkPair(prior, item);
        if (links !== 'mixed') assert.equal(item.shared.length, links);
        const kind = x => x.state.ids.length + '-' + x.state.parts.join('/');
        transitions.add([kind(prior), kind(item), item.match].join(' '));
      }
      if (links === 'mixed') {
        for (let i = n; i < deck.length; i += 9) {
          assert.deepEqual(deck.slice(i, i + 9).map(t => t.shared.length).sort(), [1,1,2,2,2,2,2,3,3]);
        }
      }
    }
  }
  // Every distinct combination of incoming and outgoing energy splits,
  // including both one-device and two-device versions, in both verdicts.
  assert.equal(transitions.size, 11 * 11 * 2);
});

test('streaming state survives JSON round trips, explicit verdict overrides rate', () => {
  const rng = random(7);
  let previous = Physics.next({links: 3, rng});
  for (let i = 0; i < 100; i++) {
    const match = Boolean(i % 2);
    const current = Physics.next({previous, match, links: i % 3 + 1, rate: Number(!match), rng});
    assert.equal(current.match, match);
    checkPair(previous, current);
    previous = JSON.parse(JSON.stringify(current));
  }
  for (const rate of [0, 1]) {
    const deck = Physics.generate({n: 2, count: 100, rate, rng});
    assert.ok(deck.slice(2).every(item => item.match === Boolean(rate)));
  }
});

test('a 27th reserve label avoids collisions only when the full alphabet is needed', () => {
  const rng = random(93), alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZΩ';
  let previous = Physics.next({links: 3, rng});
  previous = Physics.next({previous, links: 3, rng});
  const remaining = [...alphabet].filter(id => !previous.letters.includes(id));
  const normal = Physics.next({previous, alphabet, links: 3, rng, avoid: remaining.slice(3)});
  assert.ok(!normal.text.includes('Ω'));
  const crowded = Physics.next({previous, alphabet, links: 3, rng, avoid: remaining.slice(2, -1)});
  assert.deepEqual(crowded.state.ids.slice(0, 2).sort(), remaining.slice(0, 2));
  assert.equal(crowded.state.ids[2], 'Ω');
  checkPair(previous, crowded);
  checkPair(crowded, Physics.next({previous: crowded, alphabet, rng}));
});

test('safe boundary handling', () => {
  assert.deepEqual(Physics.generate({count: 0}), []);
  assert.ok(Physics.generate({n: 10}).every(p => p.match === null));
  assert.throws(() => Physics.generate({n: 0}), RangeError);
  assert.throws(() => Physics.next({links: 4}), RangeError);
  assert.throws(() => Physics.next({rate: -1}), RangeError);
});
