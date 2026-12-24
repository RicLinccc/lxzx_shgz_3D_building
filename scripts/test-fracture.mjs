// Run with node scripts/test-fracture.mjs. No browser or GPU required.
import assert from 'node:assert/strict';
import * as T from 'three';
import { fracture } from '../src/fracture.js';

const campus=new T.Group(), v=(...xyz)=>new T.Vector3(...xyz);
const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),3);
const originals=[];
function add(center,size) {
  const matrix=new T.Matrix4().compose(center,new T.Quaternion(),size);
  const i=originals.push(matrix)-1;
  mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color('gray'));
}
add(v(40,5,40),v(32,9,1));
add(v(80,5,40),v(32,9,16));
add(v(120,3,40),v(.5,5,.5));
campus.add(mesh);
const damage={batches:[{mesh,count:3,kind:'box'}],panels:[]};
const sim=await fracture(campus,damage);
const trace=x=>sim.trace(v(x,3,60),v(x,3,20));
assert.equal(trace(40).z,40.5);
for(let k=0;k<5;k++){
  sim.blast(trace(40),0);
  assert.equal(damage.blocks(40,40),false);
  assert.equal(damage.blocks(54,40),true);
  assert.equal(trace(54).z,40.5);
  assert.equal(trace(80).z,48);
  sim.blast(trace(80),0);
  assert.ok(trace(80).z<48,'thick wall retains core');
  sim.blast(v(120,3,40),1);
  assert.equal(damage.blocks(120,40),false);
  for(let i=0;i<12;i++){
    sim.blast(v(35+i,3,40),i%3);
    for(let j=0;j<12;j++)sim.tick(1/60);
  }
  for(let j=0;j<185;j++)sim.tick(1/60);
  const dynamic=campus.children.slice(1,4);
  assert.ok(dynamic.reduce((n,m)=>n+m.count,0)<=240);
  for(const m of dynamic){
    assert.ok(m.instanceMatrix.array.every(Number.isFinite));
    for(let i=0;i<m.count;i++) {
      const transform=new T.Matrix4();
      m.getMatrixAt(i,transform);
      assert.ok(transform.elements[13]>.4,'debris fell through floor');
    }
  }
  sim.reset();
  assert.equal(damage.blocks,null);
  for(const [i,original] of originals.entries()) {
    const matrix=new T.Matrix4();
    mesh.getMatrixAt(i,matrix);assert.ok(matrix.equals(original));
  }
  assert.equal(trace(40).z,40.5);
}
console.log('75 blasts, 5 restores, wall penetration, collision and finite transforms passed.');

// The beam is outside the cut radius. Removing its only support must start a fall.
const frame=new T.Group();
const bridge=new T.InstancedMesh(mesh.geometry,mesh.material,2);
frame.add(bridge);
bridge.setMatrixAt(0,new T.Matrix4().makeScale(.6,7,.6).setPosition(30,4,30));
bridge.setMatrixAt(1,new T.Matrix4().makeScale(6,.4,1).setPosition(30,7.7,30));
for(let i=0;i<2;i++)bridge.setColorAt(i,new T.Color('gray'));
const gravity=await fracture(frame,{batches:[{mesh:bridge,count:2,kind:'box'}],panels:[]});
gravity.blast(v(30,3,30),0);
function beamHeight() {
  for(const group of frame.children.slice(1,4)) {
    for(let i=0;i<group.count;i++) {
      const transform=new T.Matrix4();
      group.getMatrixAt(i,transform);
      if(new T.Vector3().setFromMatrixScale(transform).x>4)return transform.elements[13];
    }
  }
  assert.fail('unsupported beam did not become a dynamic rigid body');
}
gravity.tick(1/60);
const start=beamHeight();
assert.ok(start>7.5);
// The blast also pushes upward, so check the descent after the initial impulse.
for(let i=0;i<150;i++)gravity.tick(1/60);
assert.ok(beamHeight()>.5&&beamHeight()<start-2,'beam did not fall under gravity');
gravity.reset();
assert.equal(gravity.trace(v(30,9,30),v(30,6,30)).y.toFixed(1),'7.9');
console.log('Detached beam fell under gravity and restored correctly.');
