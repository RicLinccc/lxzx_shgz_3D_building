import assert from 'node:assert/strict';
import * as T from 'three';
import {buildShuren,shurenPlaces} from '../src/shuren.js';
import {fracture} from '../src/fracture.js';

// Only texture painting is stubbed. Use the actual model and its collision map.
const brush=new Proxy({}, {get:(o,k)=>o[k]??(()=>brush)});
globalThis.document={createElement:()=>({getContext:()=>brush})};
const {damage,campus,ground,traffic,spawns}=buildShuren(new T.Scene());
assert.equal(spawns.length,shurenPlaces.length);
assert.ok(ground.inWater(511,297),'east pond open for wading');
assert.equal(ground(292,392),null,'tower');
assert.ok(Number.isFinite(ground(600,400)),'east sidewalk outside the old boundary');
assert.equal(ground(524,406),null,'exterior building');
assert.equal(ground(4850,280),null,'end of the rendered ground');
function street(x,z,x1,z1){
  const count=Math.ceil(Math.hypot(x1-x,z1-z)*2);
  for(let i=0;i<=count;i++){
    const u=x+(x1-x)*i/count,v=z+(z1-z)*i/count;
    assert.ok(Number.isFinite(ground(u,v)),`blocked at ${u},${v}`);
  }
}
function outside(){
  street(292,432,292,916);
  street(-799,526,1439,526);
  street(631,526,631,-252);
  street(631,14,-442,14);
  street(72,526,72,484);
  assert.equal(ground(485,406),null,'street-facing wall');
}
outside();
for(let z=502;z>411;z--)assert.notEqual(ground(292,z),null,'gate to tower');
const key=(x,z)=>x*16384+z;
const queue=[spawns[0]],seen=new Set([key(...spawns[0])]);
const targets=new Set(spawns.map(([x,z])=>key(x,z)));
for(let i=0;i<queue.length&&targets.size;i++) {
  const [x,z]=queue[i];
  targets.delete(key(x,z));
  for(const [a,b] of [[x+1,z],[x-1,z],[x,z+1],[x,z-1]]) {
    const k=key(a,b);
    if(seen.has(k))continue;
    seen.add(k);
    if(ground(a,b)!==null)queue.push([a,b]);
  }
}
for(const [i,[x,z]] of spawns.entries())assert.ok(!targets.has(key(x,z)),shurenPlaces[i][0]+' unreachable');
const sim=await fracture(campus,damage);
const v=(...coords)=>new T.Vector3(...coords);
const hit=()=>sim.trace(v(292,10,495),v(292,10,458),true);
assert.ok(hit()?.z>477);
sim.blast(hit(),1);
for(let i=0;i<8;i++)sim.tick(1/60);
outside();
sim.blast(v(300,.8,531),1);
assert.equal(ground(300-1280,532),.8,'no wrapped crater at negative coordinates');
assert.ok(sim.trace(v(-250,6,526),v(-250,-1,526),true).y>.69);
traffic.update(1);
sim.reset();
outside();
assert.ok(hit()?.z>477);
for(const [i,[x,z]] of spawns.entries())assert.ok(Number.isFinite(ground(x,z)),shurenPlaces[i][0]);
console.log('Shuren spawns, pond, outer streets in all directions, building collision and reset passed.');
