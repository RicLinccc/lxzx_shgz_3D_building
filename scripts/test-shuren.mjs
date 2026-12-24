import assert from 'node:assert/strict';
import * as T from 'three';
import {buildShuren,shurenPlaces} from '../src/shuren.js';
import {fracture} from '../src/fracture.js';

// Only texture painting is stubbed. Use the actual model and its collision map.
const brush=new Proxy({}, {get:(o,k)=>o[k]??(()=>brush)});
globalThis.document={createElement:()=>({getContext:()=>brush})};
const {damage,campus,ground,traffic,spawns}=buildShuren(new T.Scene());
assert.equal(spawns.length,shurenPlaces.length);
assert.equal(ground(511,297),null,'east pond');
assert.equal(ground(292,392),null,'tower');
assert.equal(ground(600,400),null,'outside boundary');
for(let z=502;z>411;z--)assert.notEqual(ground(292,z),null,'gate to tower');
const key=(x,z)=>x*1024+z;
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
traffic.update(1);
sim.reset();
assert.ok(hit()?.z>477);
for(const [i,[x,z]] of spawns.entries())assert.ok(Number.isFinite(ground(x,z)),shurenPlaces[i][0]);
console.log('All Shuren locations reachable from gate, pond, boundary and reset passed.');
