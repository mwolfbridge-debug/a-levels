/* The same positive partition and comparison arithmetic underlies each
   subject. Only the interpretation of the parts changes. Each outgoing
   name must be recoverable from the displayed quantities in that subject. */
(function (root) {
  'use strict';
  const partitions = typeof module !== 'undefined' && module.exports ? require('./physics.js') : root.Physics;
  const fractions = {
    '1/2':'half', '1/3':'a third of', '1/4':'a quarter of',
    '1/5':'a fifth of', '2/5':'two fifths of', '2/6':'a third of', '3/9':'a third of'
  };

  function maths({m, a, b, source, before, fraction, split}) {
    const angle = fraction === 'half' ? 'half a turn' : fraction+' a turn';
    const names = a ? [m+'’s area', a+'’s area'] : [m+'’s shaded area', m+'’s unshaded area'];
    if(b) names.push(b+'’s area');
    const parts = [];
    if (!a) {
      if (!before) parts.push('Disc '+m+' matches disc '+source+' in area.', 'One sector spans '+angle+'.', 'Only this sector is shaded.');
      else parts.push('Disc '+m+' matches '+before+'.', 'Its shaded sector spans '+angle+'.');
    } else {
      if (!before) parts.push('Disc '+source+' contains sector '+m+'.', m+' spans '+angle+'.');
      else parts.push('On a disc matching '+before+', sector '+m+' spans '+angle+'.');
      parts.push(b ? 'Sectors '+a+' and '+b+' split the rest '+split : 'Sector '+a+' covers the rest.');
    }
    return {parts, names, reason:'Sector area follows the fraction of a full turn.'};
  }

  function biology({m, a, b, source, before, fraction, split}) {
    const names = [m+'’s carbon loss', (a || m)+'’s carbon store'];
    if (b) names.push(b+'’s carbon store');
    const parts = [];
    const loss = fraction.replace(/ of$/, '')+' to respiration';
    if (!before) parts.push('Seed '+source+' supplies carbon to seedling '+m+'.', m+' loses '+loss+'.');
    else parts.push('Seedling '+m+' starts with carbon matching '+before+', losing '+loss+'.');
    if (b) parts.push('Root '+a+' and stem '+b+' split the rest '+split);
    else parts.push((a ? 'Root '+a : m)+' stores the rest.');
    return {parts, names, reason:'Subtract carbon released in respiration to find the carbon stored.'};
  }

  function chemistry({m, a, b, source, before, fraction, split}) {
    const names = a ? [m+'’s salt mass', a+'’s salt mass'] : [m+'’s sampled salt mass', m+'’s remaining salt mass'];
    if (b) names.push(b+'’s salt mass');
    const parts = [];
    const input = before && before.replace('salt mass','solution');
    if (!a) {
      parts.push('Flask '+m+' receives '+(before ? input : 'salt solution from flask '+source)+'.');
      if (!before) parts.push('The solution is mixed.');
      parts.push('Sampling removes '+fraction+' the volume.');
    } else {
      if (!before) parts.push('Flask '+source+' holds salt solution.');
      parts.push('Flask '+m+' takes '+fraction+' '+(before ? input : source+'’s solution')+'.');
      parts.push(b ? 'Flasks '+a+' and '+b+' split the rest '+split : 'Flask '+a+' receives the rest.');
    }
    return {parts, names, reason:'In a uniform solution, salt mass follows the fraction of volume transferred.'};
  }

  function build(render) {
    function next(options = {}) {
      const row = partitions.next(options);
      const [m, a, b] = row.state.ids;
      const [first, second, third = 0] = row.state.parts;
      const fraction = fractions[first+'/'+(first+second+third)];
      if(!fraction) throw new RangeError('Unexpected partition.');
      const before = options.previous?.state.names[1];
      const {parts, names, reason} = render({
        m, a, b, source:row.letters[0], before, fraction,
        split:second===3*third ? 'three to one.' : 'two to one.'
      });
      // The previous state already uses the subject's names. The comparison
      // contains exactly one newly computed amount. Rename that amount only.
      if (row.check) {
        const role = row.check.role;
        const rename = s => s.replace(row.state.names[role], names[role]);
        parts.push(rename(row.clauses[2]));
        row.explanation = reason+' '+rename(row.explanation);
      } else row.explanation = reason;
      row.state.names = names;
      row.clauses = parts;
      row.text = row.speech = parts.join(' ');
      return row;
    }
    function generate({count=10, n=1, links='mixed', rng=Math.random, ...options}={}) {
      if (!Number.isSafeInteger(count)||count<0||!Number.isSafeInteger(n)||n<1)
        throw new RangeError('Count must be nonnegative and N must be positive integers.');
      const rows = [];
      let order = [];
      for(let i=0;i<count;i++) {
        if(links==='mixed'&&!order.length)order=partitions.pattern(rng);
        rows.push(next({...options,rng,links:links==='mixed'?order.pop():links,previous:rows[i-n]}));
      }
      return rows;
    }
    return {next,generate,pattern:partitions.pattern};
  }
  const subjects = {maths:build(maths), biology:build(biology), chemistry:build(chemistry)};
  if(typeof module!=='undefined' && module.exports)module.exports=subjects;
  root.Subjects=subjects;
})(globalThis);
