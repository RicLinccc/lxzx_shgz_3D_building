import assert from 'node:assert/strict';
import * as T from 'three';
import {buildCampus} from '../src/campus.js';
import {buildShuren} from '../src/shuren.js';
import {fracture} from '../src/fracture.js';

const brush=new Proxy({}, {get:(o,k)=>o[k]??(()=>brush)});
globalThis.document={createElement:()=>({getContext:()=>brush})};
const v=(...p)=>new T.Vector3(...p);
for(const build of [buildCampus,buildShuren]){
  const {campus,damage,ground}=build(new T.Scene());
  const cues=[];
  const sim=await fracture(campus,damage,null,name=>cues.push(name));
  const {water,terrain}=damage;
  const tick=n=>{for(let i=0;i<n;i++)sim.tick(1/60);};
  const ray=(x,z)=>sim.trace(v(x,4,z),v(x,-15,z),true)?.y;
  const lingxi=build===buildCampus;
  if(lingxi){
    for(const [x,z] of [[630,378],[648,404],[643,454]]){
      assert.equal(water.contains(x,z),false,'island');
      assert.ok(ground(x,z)>water.level&&ground(x,z)<0);
      assert.ok(Math.abs(ray(x,z)-ground(x,z))<.01,'island ground and ray agree');
    }
    for(const [x,z] of [[605,393],[639,385],[641,436],[660,409],[626,454],[644,471]]){
      assert.ok(ground.inWater(x,z),'channel at '+x+','+z);
      assert.ok(Math.abs(ray(x,z)-water.level)<.01);
    }
    assert.ok(!water.contains(606,454)&&!water.contains(676,415),'car park and gym path');
    // Loss of a bearing drops the centre, well beyond the impact radius.
    sim.blast(v(270,1,175),2);
    assert.ok(ground.inWater(270,196));
    assert.ok(sim.actions.bodies.some(p=>p.structural&&p.source?.tag?.deck));
    sim.reset();
    assert.ok(ground(270,196)>2);
    for(const [x,z] of [[270,196],[811,182],[570,297],[570,332]]){
      const deck=ground(x,z),point=v(x,ray(x,z),z);
      assert.ok(deck>0&&Math.abs(point.y-deck)<.15);
      assert.equal(ground.inWater(x,z),false);
      sim.blast(point,1);tick(12);
      assert.equal(damage.deckAt(x,z),undefined);
      assert.ok(ground.inWater(x,z));
      assert.ok(Math.abs(ray(x,z)-water.level)<.001);
      assert.ok(sim.actions.bodies.some(p=>p.source?.tag?.deck));
      sim.actions.rewind(point);tick(60);
      assert.equal(ground(x,z),deck);
      assert.equal(ray(x,z),point.y);
      sim.reset();
    }
  }
  const [x,z,shore]=lingxi?[570,398,428]:[515,297,323];
  function cross(){
    assert.ok(!ground.inWater(x,shore)&&ground.inWater(x,z));
    for(let i=shore;i>=z;i-=.25)assert.notEqual(ground(x,i),null,'blocked at '+x+','+i);
  }
  cross();
  const point=v(x,water.level,z),bed=terrain.height(x,z);
  assert.ok(bed<ground(x,z)&&ground(x,z)<water.level);
  assert.ok(Math.abs(ray(x,z)-point.y)<.001);
  cues.length=0;
  sim.blast(point,1);tick(4);
  assert.ok(cues.includes('splash'));
  assert.ok(terrain.height(x,z)<bed-1);
  assert.ok(sim.actions.bodies.some(b=>b.wet));
  const spray=campus.children.find(m=>m.isInstancedMesh&&m.geometry.type==='IcosahedronGeometry'&&m.material.transparent);
  assert.ok(spray.count>0&&spray.instanceMatrix.array.every(Number.isFinite));
  assert.ok(Math.abs(ray(x,z)-point.y)<.001);
  cross();
  sim.actions.rewind(point);tick(60);
  assert.equal(terrain.height(x,z),bed);
  sim.blast(point,2);tick(1);sim.reset();
  assert.equal(terrain.height(x,z),bed);
  assert.equal(spray.count,0);
  assert.equal(sim.actions.bodies.length,0);
  sim.dispose();
}
console.log('Both water crossings, splashes, submerged debris, bed damage, four bridge decks and repairs passed.');
