'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const game=require('../rounds.js'),physics=require('../physics.js');
const cfg={subject:'physics',n:2,count:2,probability:100,carry:true,trialsPerRound:6,links:'mixed'};
function fixture(level){
  return {level,tip:'Test tip',pattern:physics.pattern,next(options){
    const p=physics.next(options);
    p.clauses[0]='Fixture '+level+' '+p.clauses[0];
    p.speech=p.text=p.clauses.join(' ');
    return p;
  }};
}
test('Physics levels share the player but never share comparison history or guided trials',()=>{
  const first=game.planRound(cfg);
  first.ensure(5);
  assert.throws(()=>game.planRound({...cfg,level:2}));
  const second=game.preparePhysics(2,fixture(2));
  game.setPhysics(second);
  const plan=game.planRound({...cfg,level:2,guided:true},first.history());
  assert.equal(plan.size,6);
  assert.equal(plan.ensure(0).target,undefined);
  assert.equal(plan.ensure(1).target,undefined);
  assert.equal(plan.ensure(2).target,plan.ensure(0).trial);
  assert.equal(plan.ensure(2).trial.premises.length,2);
  assert.equal(game.summary(plan.ensure(2),3,2).match,true);
  assert.match(game.lines(game.example(0,false,'physics',2).trial)[0],/^Fixture 2 /);
  assert.match(game.stereoRows(game.headphoneDemo(null,'physics',2).trial)[0][0],/^Fixture 2 /);
  assert.equal(game.planRound({...cfg,level:2},plan.history()).ensure(0).target,plan.ensure(1).trial);
  assert.throws(()=>game.preparePhysics(3,fixture(2)));
  assert.throws(()=>game.preparePhysics(3,{...fixture(3),next:()=>({})}));
  game.setPhysics(game.preparePhysics(3,fixture(3)));
  const third=game.planRound({...cfg,level:3},plan.history());
  assert.equal(third.ensure(0).target,undefined);
  assert.match(game.lines(third.ensure(0).trial)[0],/^Fixture 3 /);
  assert.match(game.lines(plan.ensure(5).trial)[0],/^Fixture 2 /);
  game.setPhysics(null);
  assert.equal(game.planRound(cfg,third.history()).ensure(0).target,undefined);
  assert.equal(game.planRound({...cfg,guided:true}).size,10);
});
