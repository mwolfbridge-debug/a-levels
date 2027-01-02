/* Maths uses relative sectors. Biology and Chemistry use the shared partition engine. */
(function (root) {
  'use strict';
  const partitions = typeof module !== 'undefined' && module.exports ? require('./physics.js') : root.Physics;
  const fractions = {
    '1/2':'half', '1/3':'a third of', '1/4':'a quarter of',
    '1/5':'a fifth of', '2/5':'two fifths of', '2/6':'a third of', '3/9':'a third of'
  };

  // Twice the reference radius and angle are represented by 4, unchanged by 2.
  // Each row defines fresh sectors even if its comparison fails.
  const pick=(xs,rng)=>xs[Math.floor(rng()*xs.length)];
  const shuffle=(xs,rng)=>{
    xs=xs.slice();
    for(let i=xs.length-1;i;i--){const j=Math.floor(rng()*(i+1));[xs[i],xs[j]]=[xs[j],xs[i]];}
    return xs;
  };
  const shapes=[[1,2],[2,1],[2,4],[4,2],[1,4],[4,1],[2,3],[3,2],[1,3],[3,1]];
  // Exclude pairings with no reversible comparison for some next sizes.
  const pools={2:[],3:[]};
  for(let i=0;i<shapes.length;i++) for(let j=i+1;j<shapes.length;j++){
    const pair=[shapes[i],shapes[j]];
    if(pair[0].some((x,i)=>x===pair[1][i]))continue;
    if(!['1441','1432','3213','1241'].includes(pair.flat().join('')))pools[2].push(pair);
    for(let k=j+1;k<shapes.length;k++){
      if(pair.every(p=>p[0]!==shapes[k][0]&&p[1]!==shapes[k][1]))pools[3].push([...pair,shapes[k]]);
    }
  }
  const area=(a,b)=>a[0]*a[0]*b[1];
  const cache=new Map();
  // Each candidate admits both verdicts purely by permuting previous labels.
  // A term uses exactly one radius and one angle, each used once overall.
  function choices(before,size){
    const key=JSON.stringify([before.values,before.links,size]);
    if(cache.has(key))return cache.get(key);
    const list=[],m=before.links,len=m+size;
    const swaps=m===1?[[1,0]]:m===2?[[1,0]]:[[1,0,2],[0,2,1],[2,1,0]];
    for(const group of pools[size]){
      const values=before.values.slice(0,m).concat(group);
      for(let a=0;a<len;a++)for(let b=a;b<len;b++){
        if(a===b&&a!==0)continue;
        const terms=values.map((_,i)=>[i,i===a?b:i===b?a:i]);
        const weights=terms.map(([u,v])=>area(values[u],values[v]));
        for(let twice=-1;twice<len;twice++)for(let mask=1;mask<(1<<len)-1;mask+=2){
          if(a!==b&&(twice===a||twice===b))continue; // Never say "twice X’s radius" for twice an area.
          const sign=i=>(mask&(1<<i)?1:-1)*(i===twice?2:1);
          if(weights.reduce((sum,v,i)=>sum+v*sign(i),0))continue;
          if(weights.some((w,i)=>weights.some((v,j)=>w*sign(i)===-v*sign(j))))continue;
          for(const swap of swaps){
            const changed=values.map((v,i)=>i<m?before.values[swap[i]]:v);
            const alt=terms.map(([u,v],i)=>sign(i)*area(changed[u],changed[v]));
            const diff=alt.reduce((x,y)=>x+y,0);
            if(!diff||alt.some(x=>(x-diff)*x<=0))continue;
            list.push({group,terms,mask,swap,twice});
          }
        }
      }
    }
    cache.set(key,list);
    return list;
  }
  const changes={1:'halves',4:'doubles'};
  function describe(id,[r,t]){
    const say=(factor,part)=>factor===3?'increases the '+part+' by half':changes[factor]+' the '+part;
    return id+' '+[r!==2&&say(r,'radius'),t!==2&&say(t,'angle')].filter(Boolean).join(' and ')+'.';
  }
  function mathsNext({previous=null,links='mixed',rate=.5,match=null,rng=Math.random,
      avoid=[],alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ'}={}){
    const before=previous?.state;
    links=links==='mixed'?partitions.pattern(rng)[0]:Number(links);
    if(![1,2,3].includes(links)||!(rate>=0&&rate<=1))throw new RangeError('Invalid Maths settings.');
    const size=Math.max(2,links);
    const pool=shuffle([...new Set(alphabet)].filter(c=>!avoid.includes(c)&&!previous?.letters.includes(c)),rng);
    if(pool.includes('Ω'))pool.push(...pool.splice(pool.indexOf('Ω'),1));
    if(pool.length<size)throw new RangeError('Too few different sector labels.');
    const ids=pool.slice(0,size);
    const option=before?pick(choices(before,size),rng):null;
    const values=option?option.group:pick(pools[size],rng);
    const defs=shuffle(ids.map((id,i)=>describe(id,values[i])),rng);
    defs[0]='Sector '+defs[0];
    let clauses, shared=[], verdict=null, explanation='Picture each sector as a separate change to the same small sector.';
    if(!before){
      clauses=['Start each change from the same small sector.',defs[0],defs.slice(1).join(' ')];
    }else{
      const {terms,mask,swap,twice}=option;
      const target=match??(rng()<rate);
      const indices=Array.from({length:before.links},(_,i)=>target?i:swap[i]);
      shared=indices.map(i=>before.ids[i]);
      const labels=shared.concat(ids), dims=indices.map(i=>before.values[i]).concat(values);
      const sides=[[],[]];
      terms.forEach(([u,v],i)=>{
        const x=labels[u],y=labels[v];
        const phrase=u===v?x:x+'’s radius with '+y+'’s angle';
        const weight=i===twice?2:1;
        sides[Number(!!(mask&(1<<i)))].push({phrase:(weight===2?'twice ':'')+phrase,
          amount:weight*area(dims[u],dims[v])});
      });
      const ordered=shuffle(sides.map(side=>shuffle(side,rng)),rng);
      const total=side=>side.reduce((s,t)=>s+t.amount,0);
      verdict=total(ordered[0])===total(ordered[1]);
      if(verdict!==target)throw new Error('Sector comparison failed.');
      const sentence=ordered.map(side=>side.map(t=>t.phrase).join(' plus ')).join(' equals ')+'.';
      clauses=[defs[0],defs.slice(1).join(' '),'In area '+sentence];
      explanation='Area scales with radius squared times angle. In eighths of the starting area, '+
        ordered.map(side=>side.map(t=>t.amount).join(' + ')+' = '+total(side)).join(' versus ')+'.';
    }
    const text=clauses.join(' ');
    return {text,speech:text,clauses,shared,letters:shared.concat(ids),match:verdict,explanation,
      state:{ids,values:values.map(p=>p.slice()),links}};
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
    return generator(next);
  }
  function generator(next){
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
  const subjects = {maths:generator(mathsNext), biology:build(biology), chemistry:build(chemistry)};
  if(typeof module!=='undefined' && module.exports)module.exports=subjects;
  root.Subjects=subjects;
})(globalThis);
