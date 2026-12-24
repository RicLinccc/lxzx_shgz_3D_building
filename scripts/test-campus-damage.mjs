import assert from 'node:assert/strict';
import * as T from 'three';
import { buildCampus } from '../src/campus.js';
import { fracture } from '../src/fracture.js';

// Build the actual scene. Only canvas painting is stubbed for this headless test.
const brush=new Proxy({}, {get:(o,k)=>o[k]??(()=>brush)});
globalThis.document={createElement:()=>({getContext:()=>brush})};
const {damage,campus,ground,traffic}=buildCampus(new T.Scene());
const start=campus.children.length;
const sim=await fracture(campus,damage);
const v=(...a)=>new T.Vector3(...a);
const top=()=>sim.trace(v(474,25,476),v(474,9,476),true)?.y;
const pier=x=>sim.trace(v(x,4,482),v(x,4,470),true);
const advance=n=>{for(let i=0;i<n;i++)sim.tick(1/60);};
const moving=campus.children.slice(start,start+4);
function locations() {
  const points=[];
  for(const m of moving)for(let i=0;i<m.count;i++){
    const matrix=new T.Matrix4();m.getMatrixAt(i,matrix);
    points.push(v().setFromMatrixPosition(matrix));
  }
  return points;
}
assert.ok(top()>19);
sim.blast(pier(457),2);
assert.ok(top()>19,'gate should remain supported');
for(const x of [444,457,491,504]){
  for(let shot=0;shot<4&&pier(x);shot++)sim.blast(pier(x),2);
  assert.equal(pier(x),null);
}
assert.equal(top(),undefined,'unsupported gate roof');
advance(1);
const high=()=>locations().filter(p=>p.y>12&&p.z>468&&p.z<484).length;
assert.ok(high()>6);
advance(210);
assert.ok(high()<5,'roof fell below its original position');
sim.reset();
assert.ok(top()>19);
for(const x of [444,504])sim.blast(v(x,4,480),2);
assert.equal(top(),undefined,'thin posts alone cannot carry the main roof');
sim.reset();
for(const [x,z,px,pz] of [[58,453,50.5,445.5],[811,148,802.8,148]]){
  const canopy=()=>sim.trace(v(x,10,z),v(x,5.6,z),true);
  assert.ok(canopy());
  sim.blast(v(px,2,pz),1);
  assert.equal(canopy(),null);
  sim.reset();assert.ok(canopy());
}
console.log('Original entrance roof fell and reset.');

const x=474,z=508;
const before=ground(x,z);
const floor=()=>sim.trace(v(x,4,z),v(x,-7,z),true).y;
sim.blast(v(x,floor(),z),2);
assert.ok(ground(x,z)<before-2);
assert.ok(Math.abs(ground(x,z)-floor())<.02);
advance(210);
const inside=locations().filter(p=>Math.hypot(p.x-x,p.z-z)<5);
assert.ok(inside.some(p=>p.y<-.1));
assert.ok(inside.every(p=>p.y>damage.terrain.height(p.x,p.z)-.2));
const first=floor();
sim.blast(v(x,floor(),z),1);
assert.ok(floor()<first-.4,'repeated impacts deepen the same pit');
assert.ok(Math.abs(ground(x,z)-floor())<.02);
sim.reset();
assert.equal(ground(x,z),before);
assert.ok(floor()>.7);
console.log('Ground, rocket ray, crater contact and reset passed.');

const parked=()=>sim.trace(v(117,4.6,468),v(117,1.8,468),true);
assert.ok(parked());
sim.blast(parked(),0);
assert.equal(parked(),null);
sim.reset();assert.ok(parked());
const road=cars=>new T.CatmullRomCurve3(cars.map(([x,z])=>v(x,0,z)));
const path=road([[16,445],[45,454],[82,482],[125,501],[165,505],[430,505],[614,504],[802,506],[945,504],[1186,505]]);
const time=(475-465)/18;
traffic.update(time);
const pos=path.getPointAt(475/path.getLength());
const car=()=>sim.trace(v(pos.x,5,pos.z+5.2),v(pos.x,1.15,pos.z+5.2));
assert.ok(car());
sim.blast(car(),1);traffic.update(time+.02);
assert.equal(car(),null);
advance(1);
assert.equal(moving[3].count,4);
sim.reset();assert.ok(car());
console.log('Parked car, moving car, wheels and restore passed.');
