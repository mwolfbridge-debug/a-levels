/* Maths uses relative sectors. Chemistry compares mixtures. Biology uses the partition engine. */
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

  // Chemistry: store [volume, molar concentration] in half-reference units.
  // The compact catalogue is the closed set of increasing pairs/triples of
  // distinct flasks drawn from {1,2,4,6}² except [2,2]. Repeatedly discard
  // groups that cannot supply a reversible comparison for any required size.
  // No answers or sentences are stored. Only requested transitions are built.
  const solutions={
    2:'1124 1224 1244 1424 1462 1624 1626 1644 1646 2142 2144 2162 2164 2444 2464 2644 2646 2664 2666 4161 4162 4262 4464 4666 6162',
    3:'112442 112444 112446 112464 122426 122441 122442 122444 122446 122461 122462 122464 122466 124446 124462 124464 124466 142426 142441 142442 142444 142446 142461 142462 142464 142466 162426 162441 162442 162444 162446 162461 162462 162464 162466 162642 162644 162646 162664 162666 164446 164462 164464 164466 164664 164666 214244 214246 214261 214262 214264 214446 214462 214464 214466 216264 244446 244461 244462 244464 244466 246466 264446 264461 264462 264464 264466 264662 264664 264666 266466 416162 416164 416264 416266 426264 426266 446466'
  };
  const mixtures=new Map();
  function flasks(code){
    return code.match(/../g).map(pair=>[Number(pair[0]),Number(pair[1])]);
  }
  function proportions(size){
    if(typeof solutions[size]==='string')solutions[size]=solutions[size].split(' ').map(flasks);
    return solutions[size];
  }
  // One optional half portion per blend. Volume and amount are halved
  // together. The source concentration does not change when taking a sample.
  const portions=new Map();
  function blendPlans(m,n){
    const key=m*10+n;
    if(portions.has(key))return portions.get(key);
    const plans=[],len=m+n;
    for(let mask=1;mask<1<<len;mask+=2){
      const sides=[[],[]];
      for(let i=0;i<len;i++)sides[(mask>>i)&1].push(i);
      if(Math.min(...sides.map(xs=>xs.length))<2||Math.abs(sides[0].length-sides[1].length)>1)continue;
      if(m>1&&!sides[0].some(i=>i<m))continue;
      for(const a of [-1,...sides[0]])for(const b of [-1,...sides[1]]){
        plans.push(sides.map(xs=>xs.map(i=>({i,w:i===a||i===b?1:2}))));
      }
    }
    portions.set(key,plans);
    return plans;
  }
  function mix(values,side){
    let volume=0,solute=0;
    for(const {i,w} of side){
      const [v,c]=values[i];
      volume+=w*v;
      solute+=w*v*c;
    }
    return {volume,solute};
  }
  function difference(a,b){return a.solute*b.volume-b.solute*a.volume}
  // With one concentration or one volume free, the cross product is
  // linear. Its root must exist and be positive for EVERY ingredient.
  function essential(values,side,other,error){
    for(const {i,w} of side){
      const [v,c]=values[i],slope=c*other.volume-other.solute;
      if(!slope || w*v*c*other.volume<=error || (w*v*slope-error)*slope<=0)return false;
    }
    return true;
  }
  function admissible(values,plan,target){
    const a=mix(values,plan[0]),b=mix(values,plan[1]),error=difference(a,b);
    return (error===0)===target && essential(values,plan[0],b,error) && essential(values,plan[1],a,-error);
  }
  function blendOptions(before,size){
    const m=before.links;
    const key=[before.values.flat().join(''),m,size].join('/');
    if(mixtures.has(key))return mixtures.get(key);
    const list=[],plans=blendPlans(m,size);
    // The exact same words can take either verdict by changing ONLY the
    // assignment of previously seen labels. Keep the new state independent.
    const pairs=m===1?before.values.flatMap((_,i)=>before.values.flatMap((_,j)=>i===j?[]:[[[i],[j]]])):
      m===2?[[[0,1],[1,0]]]:[[[0,1,2],[1,0,2]],[[0,1,2],[0,2,1]],[[0,1,2],[2,1,0]]];
    for(const group of proportions(size)){
      for(const [yes,no] of pairs){
        const original=yes.map(i=>before.values[i]).concat(group);
        const swapped=no.map(i=>before.values[i]).concat(group);
        for(const plan of plans){
          if(admissible(original,plan,true)&&admissible(swapped,plan,false))list.push({group,yes,no,plan});
        }
      }
    }
    if(!list.length)throw Error('No reversible mixture available.');
    mixtures.set(key,list);
    return list;
  }
  const multiple={1:'half',4:'double',6:'triple'};
  function solutionText(id,[v,c]){
    const amount=v===2?'':multiple[v]+' volume';
    const strength=c===2?'':multiple[c]+' strength';
    return id+' has '+[amount,strength].filter(Boolean).join(' at ')+'.';
  }
  function rational(n,d){
    let a=n,b=d;
    while(b)[a,b]=[b,a%b];
    return d===a?String(n/a):n/a+'/'+(d/a);
  }
  function chemistryNext({previous=null,links='mixed',rate=.5,match=null,rng=Math.random,
      avoid=[],alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ'}={}){
    links=links==='mixed'?partitions.pattern(rng)[0]:Number(links);
    if(![1,2,3].includes(links)||!(rate>=0&&rate<=1))throw new RangeError('Invalid Chemistry settings.');
    const before=previous?.state;
    // Always compare two real blends. A single recalled flask needs three
    // new ones so no isolated concentration can make volume irrelevant.
    const size=before?.links===1||links===3?3:2;
    const available=shuffle([...new Set(alphabet)].filter(id=>!avoid.includes(id)&&!previous?.letters.includes(id)),rng);
    if(available.includes('Ω'))available.push(...available.splice(available.indexOf('Ω'),1));
    if(available.length<size)throw new RangeError('Too few flask labels.');
    const ids=available.slice(0,size);
    const option=before?pick(blendOptions(before,size),rng):null;
    const values=option?option.group:pick(proportions(size),rng);
    const defs=shuffle(ids.map((id,i)=>solutionText(id,values[i])),rng);
    defs[0]='Flask '+defs[0];
    let shared=[],verdict=null,clauses,explanation='Keep each flask’s volume and concentration together. Unmentioned properties match the reference.';
    if(!before){
      clauses=['Compare each flask with the same salt solution.',defs[0],defs.slice(1).join(' ')];
    }else{
      const target=match??(rng()<rate);
      const indices=target?option.yes:option.no;
      shared=indices.map(i=>before.ids[i]);
      const labels=shared.concat(ids);
      const all=indices.map(i=>before.values[i]).concat(values);
      const sides=shuffle(option.plan.map(xs=>shuffle(xs,rng)),rng);
      const blends=sides.map(xs=>mix(all,xs));
      verdict=difference(...blends)===0;
      if(verdict!==target)throw Error('Mixture comparison failed.');
      const names=sides.map(xs=>xs.map(({i,w})=>(w===1?'half ':'')+labels[i]).join(' plus '));
      const claim=names.join(' matches ').replace(/^half /,'Half ')+' in concentration.';
      clauses=[defs[0],defs.slice(1).join(' '),claim];
      explanation='Add the amounts of salt and divide by the combined volume. Relative to the reference, '+
        sides.map((side,j)=>{
          const amounts=side.map(({i,w})=>rational(w*all[i][0]*all[i][1],8));
          const volumes=side.map(({i,w})=>rational(w*all[i][0],4));
          return names[j]+' gives ('+amounts.join(' + ')+') ÷ ('+volumes.join(' + ')+') = '+
            rational(blends[j].solute,2*blends[j].volume);
        }).join(' versus ')+'.';
    }
    const text=clauses.join(' ');
    return {text,speech:text,clauses,shared,letters:shared.concat(ids),match:verdict,explanation,
      state:{ids,values:values.map(v=>v.slice()),links}};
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
  const subjects = {maths:generator(mathsNext), biology:build(biology), chemistry:generator(chemistryNext)};
  if(typeof module!=='undefined' && module.exports)module.exports=subjects;
  root.Subjects=subjects;
})(globalThis);
