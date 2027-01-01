import assert from 'node:assert/strict';
import * as T from 'three';
import {buildCampus} from '../src/campus.js';
import {buildShuren} from '../src/shuren.js';
import {dressCampus} from '../src/surfaces.js';
import {createReflection} from '../src/reflection.js';
import {createMotes} from '../src/motes.js';
import {fracture} from '../src/fracture.js';

const brush=new Proxy({}, {get:(o,k)=>o[k]??(()=>brush)});
globalThis.document={createElement:()=>({getContext:()=>brush})};
function compile(material) {
  const shader={...T.ShaderLib.standard,uniforms:{}};
  material.onBeforeCompile(shader);
  return shader;
}

for(const build of [buildCampus,buildShuren]) {
  const scene=new T.Scene();
  const {campus,damage}=build(scene);
  const {water}=damage;
  const wet=dressCampus(campus,damage);
  const wall=damage.batches.find(b=>b.kind==='box').mesh.material;
  assert.ok(wall.normalMap.isDataTexture&&wall.roughnessMap.isDataTexture&&wall.aoMap);
  const surfaceKey=wall.customProgramCacheKey();
  const lighting={day:1,cover:0};
  const motes=createMotes(campus,water,lighting);
  const points=campus.children.find(o=>o.isPoints);
  const positions=points.geometry.attributes.position;
  assert.ok(positions.count>0&&positions.count<=520);
  for(let i=0;i<positions.count;i++){
    assert.ok(water.contains(positions.getX(i),positions.getZ(i)));
    assert.ok(positions.getY(i)>water.level);
  }
  lighting.cover=.94;
  motes(3);
  assert.equal(points.visible,false);
  lighting.cover=0;
  motes(4);
  assert.equal(points.visible,true);
  const center=build===buildCampus?new T.Vector3(570,water.level,398):new T.Vector3(515,water.level,297);
  const focus=center.clone().add(campus.position);
  let mirror,calls=0;
  const renderer={
    domElement:{width:1280,height:800},clippingPlanes:[],shadowMap:{needsUpdate:false},
    setRenderTarget(target){this.target=target;},getRenderTarget(){return this.target;},
    render(world,camera){
      assert.equal(world,scene);
      assert.equal(water.mesh.visible,false);
      assert.ok(this.clippingPlanes[0].distanceToPoint(focus)<0);
      mirror=camera;
      calls++;
    }
  };
  const reflect=createReflection(renderer,scene,water,{color:new T.Color()});
  const shader=compile(water.mesh.material);
  for(const view of [new T.OrthographicCamera(-120,120,75,-75,1,60000),new T.PerspectiveCamera(54,1.6,.08,1800)]) {
    const offset=new T.Vector3(7,8,20).setLength(view.isPerspectiveCamera?32:30000);
    view.position.copy(focus).add(offset);
    view.lookAt(focus);
    const before=calls;
    reflect(view,1200,1,false);
    assert.equal(calls,before+1);
    assert.equal(renderer.clippingPlanes.length,0);
    assert.equal(renderer.target,undefined);
    assert.ok(water.mesh.visible);
    assert.equal(mirror.type,view.type);
    assert.ok(Math.abs(mirror.position.y+view.position.y-2*water.level)<1e-6);
    // A ray to the reflected image of a real feature must match the mirror
    // camera's ray to the feature, with only the horizontal axis reversed.
    const feature=focus.clone().add(new T.Vector3(3,4,-2));
    const virtual=feature.clone();
    virtual.y=2*water.level-feature.y;
    virtual.project(view);
    feature.applyMatrix4(shader.uniforms.mirrorProjection.value);
    assert.ok(Math.abs(feature.x+virtual.x)<1e-6&&Math.abs(feature.y-virtual.y)<1e-6);
    reflect(view,1216,1.016,false);
    assert.equal(calls,before+1);
    view.position.y=water.level-.1;
    reflect(view,1350,1.15,true);
    assert.equal(shader.uniforms.mirrorStrength.value,0);
  }
  const physics=await fracture(campus,damage);
  try {
    const after=compile(wall);
    wet(true);
    assert.notEqual(wall.customProgramCacheKey(),surfaceKey);
    assert.ok(after.uniforms.excavation.value.isDataTexture);
    assert.equal(after.uniforms.rainWetness.value,1);
    assert.match(after.vertexShader,/vNormalMapUv=/);
    physics.waterFx.splash(center,1);
    assert.ok(shader.uniforms.waves.value.some(w=>w.z===0));
    physics.reset();
    assert.ok(shader.uniforms.waves.value.every(w=>w.z>=2));
  } finally {physics.dispose();}
}
console.log('Both campuses passed reflection, material, particle and ripple checks.');
