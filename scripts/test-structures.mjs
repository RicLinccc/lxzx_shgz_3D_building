import assert from 'node:assert/strict';
import * as T from 'three';
import {fracture} from '../src/fracture.js';
import {buildCampus} from '../src/campus.js';
import {buildShuren} from '../src/shuren.js';

const v=(...xyz)=>new T.Vector3(...xyz);
const brush=new Proxy({}, {get:(o,k)=>o[k]??(()=>brush)});
globalThis.document={createElement:()=>({getContext:()=>brush})};

async function setup({campus,damage}) {
  let impacts=0;
  const start=campus.children.length;
  const sim=await fracture(campus,damage,()=>impacts++);
  function height(x,z,bottom=5) {
    return sim.trace(v(x,100,z),v(x,bottom,z),true)?.y??0;
  }
  function advance(frames) {
    for(let i=0;i<frames;i++)sim.tick(1/60);
    const positions=[];
    for(const m of campus.children.slice(start,start+4)){
      for(let i=0;i<m.count;i++){
        const mat=new T.Matrix4();
        m.getMatrixAt(i,mat);
        assert.ok(mat.elements.every(Number.isFinite));
        positions.push(v().setFromMatrixPosition(mat));
      }
    }
    assert.ok(positions.length<=240);
    return positions;
  }
  return {...sim,height,advance,impacts:()=>impacts};
}

// A two-storey, rotated, untagged structure with non-bearing glazing and a separate intact wing.
const campus=new T.Group(),damage={batches:[],panels:[]};
const angle=.38,rot=new T.Quaternion().setFromAxisAngle(v(0,1,0),angle);
const pos=(x,y,z=0)=>v(x,y,z).applyQuaternion(rot).add(v(60,0,60));
function batch(kind,parts){
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),parts.length);
  parts.forEach(([x,y,z,w,h,d],i)=>{
    mesh.setMatrixAt(i,new T.Matrix4().compose(pos(x,y,z),rot,v(w,h,d)));
    mesh.setColorAt(i,new T.Color('white'));
  });
  campus.add(mesh);damage.batches.push({mesh,kind,count:parts.length});
}
batch('box',[
  [-16,5,0,1,9,1],[16,5,0,1,9,1],[0,10,0,42,1,7],
  [-16,15,0,1,9,1],[16,15,0,1,9,1],[0,20,0,42,1,7],
  [0,6,25,7,11,8]
]);
batch('glass',[[0,5,2,20,9,.2]]);
const frame=await setup({campus,damage});
for(let round=0;round<2;round++) {
  frame.blast(pos(-16,3),0);
  frame.blast(pos(16,3),0);
  for(const x of [-18,-6,0,7,18]){
    const a=pos(x,25);
    assert.equal(frame.height(a.x,a.z,9.4),0,'unsupported span still static');
  }
  const other=pos(0,20,25);
  assert.ok(frame.height(other.x,other.z)>11);
  const high=pts=>pts.filter(p=>p.y>18).length;
  assert.ok(high(frame.advance(1))>=3,'long deck did not split');
  assert.equal(high(frame.advance(200)),0);
  assert.ok(frame.impacts()>0);
  frame.reset();
  assert.equal(frame.height(60,60),20.5);
}
console.log('Rotated long spans, glazing, impacts, adjacent structure and reset passed.');

for(const [build,x,z,adjacent] of [[buildCampus,139,376.8,360],[buildShuren,165,488.3,477]]) {
  const sim=await setup(build(new T.Scene()));
  const initial=sim.height(x,z),intact=sim.height(x,adjacent);
  assert.ok(initial>30);
  for(let dx=-22;dx<=22;dx+=5.5)sim.blast(v(x+dx,4,z),2);
  assert.ok(sim.height(x,z,12)<initial-1,'outer floor bays stayed suspended');
  assert.equal(sim.height(x,adjacent),intact,'undamaged interior failed');
  const falling=sim.advance(1);
  assert.ok(falling.some(p=>p.y>25&&Math.abs(p.z-z)<6));
  sim.advance(160);
  assert.ok(sim.impacts()>0);
  sim.reset();
  assert.equal(sim.height(x,z),initial);
  if(build===buildCampus){
    const pavilion=()=>sim.trace(v(568,4,355),v(568,-3,355),true);
    assert.ok(pavilion()?.y<0);
    sim.blast(v(568,-2,355),1);
    assert.equal(pavilion(),null);
    sim.reset();
    assert.ok(pavilion()?.y<0);
    const deck=sim.height(555,297);
    for(const x of [543,555,567,579])sim.blast(v(x,4,297),2);
    assert.ok(sim.height(555,297)<deck-3);
    sim.reset();assert.equal(sim.height(555,297),deck);
  }
  console.log(build.name,'multi-storey collapse and restore passed.');
}
