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