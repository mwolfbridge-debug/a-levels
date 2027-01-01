/* Physics 1 · Conservation of energy. No UI, timers or shared session state. */
(function (root) {
  'use strict';

  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const pick = (array, rng) => array[Math.floor(rng() * array.length)];
  const capital = s => s.charAt(0).toUpperCase() + s.slice(1);
  const sum = xs => xs.reduce((a, b) => a + b, 0);
  const gcd = (a, b) => b === 0 ? a : gcd(b, a % b);
  const reduce = (a, b) => {
    const d = gcd(a, b);
    return [a / d, b / d];
  };
  const ratio = (a, b) => b === 1 ? String(a) : a + '/' + b;

  // Positive relative energies [heat, useful, optional second useful store].
  // One link carries two different quantities of the same device.
  // With three links the next event uses the first store, and compares its
  // transfer to the difference between heat and the second store's gain.
  const simple = [[1, 1], [1, 2], [1, 3], [1, 4]];
  const branched = [[2, 2, 1], [2, 3, 1], [3, 4, 2]];
  const family = links => links === 3 ? branched : simple;
  const relative = ([h, x, z = 0]) => x / (h - z); // 1,2,3,4 or 2,3,4
  function pattern(rng = Math.random) {
    const result = [1, 1, 2, 2, 2, 2, 2, 3, 3];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  const fractions = {
    '1/5': 'a fifth of ', '1/4': 'a quarter of ', '1/3': 'a third of ',
    '2/5': 'two fifths of ', '1/2': 'half ', '3/5': 'three fifths of ',
    '2/3': 'two thirds of ', '3/4': 'three quarters of ', '4/5': 'four fifths of ',
    '1': '', '5/4': 'five quarters of ', '4/3': 'four thirds of ',
    '3/2': 'three halves of ', '5/3': 'five thirds of ', '2': 'twice ',
    '5/2': 'five halves of ', '3': 'three times '
  };
  const mechanical = [
    ['flywheel', 'accelerates'], ['spring', 'compresses'],
    ['trolley', 'accelerates'], ['load', 'lifts']
  ];
  const electrical = [['battery', 'charges'], ['capacitor', 'charges']];
  const devices = {
    electrical: [['motor', 'mechanical'], ['converter', 'electrical'], ['winch', 'mechanical']],
    mechanical: [['generator', 'electrical'], ['gearbox', 'mechanical']]
  };

  // Reserve every previous label, even ones which will not be carried
  // forward. Other lanes are avoided when there are enough fresh letters.
  function allocator(previous, avoid, rng, alphabet) {
    const available = [...new Set(alphabet)].filter(x => !previous || !previous.letters.includes(x));
    const preferred = available.filter(x => !avoid.includes(x));
    return () => {
      const pool = preferred.length ? preferred : available;
      if (!pool.length) throw new RangeError('Too few different device labels.');
      const label = pick(pool.length > 1 ? pool.filter(c => c !== 'Ω') : pool, rng);
      available.splice(available.indexOf(label), 1);
      if (preferred.length) preferred.splice(preferred.indexOf(label), 1);
      return label;
    };
  }

  // Choose the role to compare without looking at the target answer.
  // Draw a second, different possible predecessor. Swapping these two
  // equally likely predecessors exchanges the verdict without changing
  // the sentence. Both comparison factors must be easy to verbalise.
  function comparison(before, state, target, rng) {
    const r = relative(before.parts);
    const alt = relative(pick(family(before.ids.length).filter(p => relative(p) !== r), rng));
    const possible = [];
    const total = sum(state.parts);
    for (let i = 0; i < state.parts.length; i++) {
      const f = state.parts[i];
      const a = reduce(f * r, total), b = reduce(f * alt, total);
      if ([a, b].every(([u, v]) => ratio(u, v) in fractions &&
          (before.ids.length < 3 || ratio(v, u) in fractions))) {
        possible.push({role: i, a, b});
      }
    }
    const {role, a, b} = pick(possible, rng);
    const [num, den] = target ? a : b;
    const [h, x, z = 0] = before.parts;
    // Compare f*x with (num/den)*(h-z), in integer arithmetic. Derive
    // the result from the displayed relation, never from the target flag.
    const left = state.parts[role] * x * den;
    const right = total * num * (h - z);
    const match = left === right;
    const [heat, , extra] = before.names;
    const name = state.names[role];
    const verb = pick(['equals', 'matches'], rng);
    let sentence;
    if (z) {
      sentence = heat + ' ' + verb + ' ' + extra + ' plus ' + fractions[ratio(den, num)] + name + '.';
    } else if (rng() < 0.5 && ratio(den, num) in fractions) {
      sentence = heat + ' ' + verb + ' ' + fractions[ratio(den, num)] + name + '.';
    } else {
      sentence = name + ' ' + verb + ' ' + fractions[ratio(num, den)] + heat + '.';
    }

    // Normalise both events to one arbitrary common scale for feedback.
    // Multiplying by total*den keeps all reported energies integral.
    const raw = [h * total * den, x * total * den, z * total * den, x * state.parts[role] * den];
    const d = raw.reduce(gcd);
    const [loss, input, spare, actual] = raw.map(v => v / d);
    const explanation =
      'In relative units, ' + heat + ' = ' + loss + ', ' + before.names[1] + ' = ' + input +
      (z ? ', ' + extra + ' = ' + spare : '') + '. ' +
      name + ' = ' + ratio(...reduce(state.parts[role], total)) + ' × ' + input + ' = ' + actual +
      '. The comparison requires ' + ratio(num, den) + ' × ' +
      (z ? '(' + loss + ' − ' + spare + ')' : loss) + ' = ' + ratio(...reduce((loss - spare) * num, den)) + '.';
    return {sentence, match, explanation, check: {role, num, den}};
  }

  function next({previous = null, links = 'mixed', rate = 0.5, match = null,
                 rng = Math.random, avoid = [], alphabet = LETTERS} = {}) {
    links = links === 'mixed' ? pattern(rng)[0] : Number(links);
    if (![1, 2, 3].includes(links)) throw new RangeError('Choose mixed, 1, 2 or 3 links.');
    if (!(rate >= 0 && rate <= 1)) throw new RangeError('Match rate must be from 0 to 1.');
    const fresh = allocator(previous, avoid, rng, alphabet);
    const before = previous && previous.state;
    const shared = before ? before.ids.slice() : [];
    const input = before ? before.output : pick(['mechanical', 'electrical'], rng);
    const choices = input === 'mechanical' && (!before || before.kinetic)
      ? devices[input].concat([['regenerative brake', 'electrical']]) : devices[input];
    const [machine, output] = pick(choices, rng);
    const source = before ? null : fresh();
    const ids = Array.from({length:links}, fresh);
    const [m, a, b] = ids;
    const parts = pick(family(links), rng).slice();
    const names = [m + '’s heat loss'];
    const stores = output === 'mechanical' ? mechanical : electrical;
    const first = machine === 'winch' ? ['load', 'lifts'] : pick(stores, rng);
    const given = before ? before.names[1] : 'its input';
    const portion = amount => fractions[ratio(...reduce(amount, sum(parts)))] + given;
    let useful, outputFirst;
    if (links === 1) {
      const work = machine === 'winch' ? 'lifting work' : 'shaft work';
      const form = output === 'mechanical' ? work : 'electrical energy';
      names.push(m + '’s ' + (output === 'mechanical' ? work : 'electrical output'));
      useful = m + ' delivers the rest as ' + form + '.';
      outputFirst = ' delivers ' + portion(parts[1]) + ' as ' + form + '.';
    } else if (links === 2) {
      names.push(a + '’s gain');
      const action = ' ' + first[1] + ' ' + first[0] + ' ' + a;
      useful = 'The rest' + action + '.';
      outputFirst = action + ' with ' + portion(parts[1]) + '.';
    } else {
      names.push(a + '’s gain', b + '’s gain');
      const second = pick(stores.filter(s => s !== first), rng);
      const split = parts[1] === 3 * parts[2] ? 'three to one.' : 'two to one.';
      const pair = machine === 'winch' ? 'Loads ' + a + ' and ' + b :
        capital(first[0]) + ' ' + a + ' and ' + second[0] + ' ' + b;
      useful = pair + ' split the rest ' + split;
    }
    const kinetic = links > 1 && first[1] === 'accelerates';
    const state = {ids, parts, names, output, kinetic};
    const transfer = portion(parts[0]);
    let action = rng() < 0.5 || machine === 'converter' ?
      ' dissipates ' + transfer + '.' : ' converts ' + transfer + ' to heat.';
    if (outputFirst && rng() < 0.5) {
      action = outputFirst;
      useful = m + ' dissipates the rest.';
    }
    let clauses, result;
    if (before) {
      result = comparison(before, state, match == null ? rng() < rate : match, rng);
      clauses = [capital(machine) + ' ' + m + action, useful, result.sentence];
    } else {
      const feed = input === 'electrical' ? 'Battery ' + source + ' powers ' : 'Flywheel ' + source + ' drives ';
      clauses = [feed + machine + ' ' + m + '.', m + action, useful];
    }
    const text = clauses.join(' ');
    return {
      text, speech: text, clauses, shared,
      letters: shared.concat(source ? [source] : [], ids),
      match: result ? result.match : null,
      explanation: result ? result.explanation : 'Warm-up. Use this transfer as the reference when it returns.',
      state, check: result ? result.check : null
    };
  }

  function generate({count = 10, n = 1, rate = 0.5, links = 'mixed', rng = Math.random,
                     alphabet = LETTERS} = {}) {
    if (!Number.isSafeInteger(count) || count < 0 || !Number.isSafeInteger(n) || n < 1) {
      throw new RangeError('Count must be nonnegative and N must be positive integers.');
    }
    const trials = [];
    let order = [];
    for (let i = 0; i < count; i++) {
      if (links === 'mixed' && !order.length) order = pattern(rng);
      trials.push(next({previous: trials[i - n], links: links === 'mixed' ? order.pop() : links, rate, rng, alphabet}));
    }
    return trials;
  }

  const Physics = {generate, next, pattern};
  if (typeof module !== 'undefined' && module.exports) module.exports = Physics;
  root.Physics = Physics;
})(typeof globalThis === 'undefined' ? window : globalThis);
