import assert from 'node:assert/strict';
import { createMouseLook } from '../src/look.js';

const mouse=createMouseLook();
function turn(dt=1/60) {
  let out=[0,0];
  mouse.consume(dt,(x,y)=>out=[x,y]);
  return out;
}
mouse.reset(0);
mouse.move(100,60,15);
assert.deepEqual(turn(),[0,0]);
mouse.move(3,-4,60);
mouse.move(720,-420,61);
mouse.move(-850,290,62);
mouse.move(5,2,63);
assert.deepEqual(turn(),[8*.0021,-2*.0021]);
assert.deepEqual(turn(),[0,0]);
mouse.move(28,10,70);
mouse.reset(71);
assert.deepEqual(turn(),[0,0]);
mouse.move(NaN,20,150);
assert.deepEqual(turn(),[0,0]);
for(let frame=0;frame<10;frame++){
  mouse.move(60,-30,200+16*frame);
  mouse.move(60,-30,208+16*frame);
  assert.deepEqual(turn(),[120*.0021,-60*.0021]);
}
for(let i=0;i<20;i++)mouse.move(54,0,380+2*i);
const [burst]=turn(.1);
assert.ok(Math.abs(burst-.48)<1e-12);
assert.deepEqual(turn(),[0,0]);
console.log('Mouse lock transitions, isolated spikes, fast turns and burst limits passed.');
