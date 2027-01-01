/* Reference round. The two sides of each energy balance use a fresh local
   unit from the immediately preceding premise, never a session-wide total. */
(() => {
'use strict';
const items = [];
function add(clauses, shared = '', left, right, explanation = '') {
  items.push({clauses, text:clauses.join(' '), shared:[...shared],
    match:items.length ? left===right : null, explanation});
}
add(['Laser H dissipates a quarter','of battery C’s output as heat.','Solar panel R receives the remainder as light.']);
add(['R dissipates a third of its input,','matching H’s heat loss.','The remainder charges battery W.'],
  'RH',3/3,1,'Of four parts from C, H loses one and R receives three. A third of three equals one.');
add(['Motor Y dissipates as much energy as R.','Flywheel X and spring Z divide the remaining two thirds','of W’s gain three to one.'],
  'RW',2/3,1,'R loses one part and W gains two. Y must lose one third of W’s gain, only two thirds of a part.');
add(['Generator D dissipates a third of X’s gain','and stores the remainder in capacitor G.','D’s loss plus Z’s gain equals Y’s loss.'],
  'XYZ',3/3+1,2,'Take W’s gain as six parts. Y loses two, X gains three and Z gains one. D loses one. Adding Z’s one gives Y’s two.');
add(['Motor K divides G’s gain equally','between shaft work and heat.','K’s heat loss matches D’s.'],
  'DG',2/2,1,'D loses one part for every two stored in G. Half of G’s two parts equals D’s one.');
add(['K’s shaft work divides between compressing spring P','and accelerating trolley L.','L’s gain is half K’s heat loss and twice P’s gain.'],
  'K',2+1,4,'If K loses four parts as heat, its shaft supplies four. L takes two and P takes one. Their gains leave one part unaccounted for.');
add(['Regenerative brake S dissipates a fifth of L’s gain.','Battery F stores the remainder,','matching P’s gain.'],
  'LP',4*2/5,1,'L gains twice as much as P. Four fifths of L’s gain equals eight fifths of P’s gain.');
add(['Winch Q dissipates as much as S.','The remaining three quarters of F’s gain','lift a load.'],
  'FS',4/4,1,'S dissipates one part while F stores four. The unused quarter of F’s gain equals S’s loss.');
add(['Q’s lifting work becomes gravitational potential energy in blocks N and V.','N gains as much as Q dissipates.','V gains twice that.'],
  'Q',1+2,3,'For each part Q dissipates, it delivers three as lifting work. N takes one and V takes two.');
add(['V releases its gain through a generator','dissipating half as much as Q.','Battery C stores the rest, matching N’s gain.'],
  'NQV',2-1/2,1,'If Q loses one part, N gains one and V gains two. Subtracting half a part from V leaves one and a half for C.');
if(typeof module!=='undefined')module.exports=items;
else window.GuidedPhysics=items;
})();
