import assert from 'node:assert/strict';
import * as T from 'three';
import {createTraffic} from '../src/traffic.js';
import {fracture} from '../src/fracture.js';

const v=(x,z)=>new T.Vector3(x,0,z);
const campus=new T.Group();
const road=new T.LineCurve3(v(0,0),v(1400,0));
const vertical=new T.LineCurve3(v(800,-45),v(800,622));
const traffic=createTraffic(campus,road,vertical);
const matrix=new T.Matrix4();
function body(t,person){
  traffic.update(t,person);
  campus.children[0].getMatrixAt(0,matrix);
  return matrix.elements[12];
}
const crossing={x:75,z:5.2};
assert.equal(body(0),49);
const cruise=body(.6,crossing);
assert.ok(Math.abs(cruise-59.8)<.01);
const brake=body(1,crossing);
assert.ok(brake>cruise&&brake-cruise<7);
assert.ok(matrix.elements[1]<0,'front dips under braking');
const stopped=body(2,crossing);
assert.ok(stopped>brake&&stopped<crossing.x-5);
assert.ok(Math.abs(body(3,crossing)-stopped)<.01,'stays stopped');
const moving=body(3.4);
assert.ok(moving>stopped&&moving<stopped+1,'accelerates after yielding');
assert.ok(matrix.elements[1]>0,'front lifts on acceleration');
const later=body(3.8);
assert.ok(later-moving>moving-stopped);
const sim=await fracture(campus,{batches:[],panels:[],traffic});
const point=new T.Vector3(later,1.92,5.2);
const a=sim.actions;
a.grab(point,v(1,0));
assert.ok(a.held.group);
const vehicle=a.held,initial=vehicle.body.linvel().x;
assert.ok(initial>4&&initial<7,'lift inherits current speed');
sim.tick(1/60,new T.Vector3(later,12,5.2));
const airborne=vehicle.body.linvel();
assert.ok(airborne.x>0&&airborne.x<initial&&airborne.y>0);
a.drop();
assert.ok(Math.abs(vehicle.body.linvel().x-airborne.x)<.001,'release keeps momentum');
sim.reset();
const parts=[];
traffic.breakCars(point,1,parts);
assert.ok(parts.length&&parts.every(p=>Math.abs(p.velocity.x-initial)<.001));
sim.dispose();
console.log('Traffic braking, acceleration, chassis pitch, moving pickup and momentum transfer passed.');

// Synthetic roads separate a forced crossing, a wall and an excavated road.
for(const mode of ['crossing','wall','pit']){
  const scene=new T.Group(),cross=mode==='crossing';
  const street=new T.LineCurve3(v(0,100),v(1400,100));
  const east=new T.LineCurve3(v(cross?59:800,86),v(cross?59:800,753));
  const flow=createTraffic(scene,street,east);
  const damage={batches:[],panels:[],traffic:flow,baseHeight:.78,land:()=>true};
  const wall=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),1);
  const transform=new T.Matrix4().makeScale(1,12,16).setPosition(75,6,105);
  if(mode==='wall'){
    wall.setMatrixAt(0,transform);wall.setColorAt(0,new T.Color('white'));scene.add(wall);
    damage.batches.push({mesh:wall,count:1,kind:'box'});
  }
  const contacts=[];
  const sim=await fracture(scene,damage,(p,size)=>contacts.push({p,size}));
  const pit=new T.Vector3(75,.78,105.2);
  if(mode==='pit')damage.terrain.dig(pit,9.6);
  assert.ok(flow.blocks(49,105.2));
  let minHeight=Infinity,tilt=0,sideways=false,smooth=false;
  for(let i=1;i<=360;i++){
    flow.update(i/120);sim.tick(1/120);
    const cars=sim.actions.bodies.filter(b=>b.group);
    for(const b of cars){
      const p=b.body.translation(),vel=b.body.linvel();
      assert.ok(Number.isFinite(p.y));
      minHeight=Math.min(minHeight,p.y);
      tilt=Math.max(tilt,Math.abs(b.body.rotation().z));
      if(Math.abs(vel.x)>2&&Math.abs(vel.z)>2)sideways=true;
      const gap=b.group.position.distanceTo(p);
      if(gap>.002&&gap<.15)smooth=true;
    }
    if(cross&&i===60)assert.equal(cars.length,2,'both vehicles transferred to physics');
  }
  assert.ok(contacts.length&&smooth,mode+' impact and interpolated pose');
  if(cross)assert.ok(sideways,'crossing cars exchanged momentum');
  if(mode==='wall'){
    wall.getMatrixAt(0,matrix);
    assert.ok(!matrix.equals(transform)&&contacts.some(({p})=>Math.abs(p.x-75)<1));
    assert.equal(damage.terrain.cutHeight(75,105),null,'wall impact did not excavate road');
  }
  if(mode==='pit'){
    assert.ok(minHeight<1.5&&tilt>.08,'wheels lose support and chassis pitches into pit');
    assert.ok(sim.actions.bodies.some(b=>b.group&&b.group.children.length<29),'damaged bodywork');
  }
  sim.reset();
  assert.equal(sim.actions.bodies.length,0);
  assert.ok(flow.blocks(49,105.2));
  if(mode==='wall'){wall.getMatrixAt(0,matrix);assert.ok(matrix.equals(transform));}
  sim.dispose();
}
console.log('Vehicle contacts, wall damage, crater descent, interpolation and reset passed.');

// Only the parked vehicle in the lane should move, even with nearby parked cars.
{
  const scene=new T.Group();
  const flow=createTraffic(scene,road,vertical);
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),3);
  const tags=new Map();
  for(let i=0;i<3;i++){
    mesh.setMatrixAt(i,new T.Matrix4().makeScale(8,2.8,3.8).setPosition(75,2.18,5.2+6.5*i));
    mesh.setColorAt(i,new T.Color('white'));
    tags.set(i,{car:true});
  }
  scene.add(mesh);
  const sim=await fracture(scene,{batches:[{mesh,count:3,kind:'box',tags}],panels:[],
    traffic:flow,baseHeight:.78,land:()=>true});
  let speed=0;
  for(let i=1;i<=180;i++){
    flow.update(i/60);sim.tick(1/60);
    for(const b of sim.actions.bodies)if(b.group&&b.origin.x>74)speed=Math.max(speed,b.body.linvel().x);
  }
  assert.equal(sim.actions.bodies.filter(b=>b.group).length,2);
  assert.ok(speed>1,'parked car received momentum');
  sim.dispose();
}
console.log('Parked vehicle contact and adjacent parking spaces passed.');

