import * as T from 'three';
const V=T.Vector3,Q=T.Quaternion,M=T.Matrix4;
const paint=new T.MeshStandardMaterial({roughness:.55});
const ice=new T.Color(0x7beaff);

// Preserve the parts of a car as one movable object, including wheels and lights.
function carModel(parts,q=new Q()) {
  const bounds=new T.Box3(),group=new T.Group();
  const unrotate=new M().makeRotationFromQuaternion(q.clone().invert());
  for(const {matrix,geometry,color} of parts) {
    matrix.premultiply(unrotate);
    if(!geometry.boundingBox)geometry.computeBoundingBox();
    bounds.union(geometry.boundingBox.clone().applyMatrix4(matrix));
    const mesh=new T.Mesh(geometry,paint.clone());
    mesh.material.color.copy(color);
    matrix.decompose(mesh.position,mesh.quaternion,mesh.scale);
    mesh.castShadow=true;group.add(mesh);
  }
  const center=bounds.getCenter(new V());
  for(const child of group.children)child.position.sub(center);
  center.applyQuaternion(q);
  group.position.copy(center);group.quaternion.copy(q);
  return {center,size:bounds.getSize(new V()),q,kind:'vehicle',color:new T.Color('white'),group};
}

export function interactions({campus,damage,bodies,query,distance,assemblies,detach,spawn,remove,wake,colliders,blast,play}) {
  const fields=[],frost=[],repairs=[];
  let held=null;
  const position=b=>new V().copy(b.body.translation());
  function nearby(point,r) {
    return query(new T.Box3().setFromCenterAndSize(point,new V().setScalar(2*r)));
  }
  function releaseCar({parts,q,velocity}) {
    const item=carModel(parts,q);
    item.velocity=velocity;
    campus.add(item.group);
    wake();
    return spawn(item,item.center,0);
  }
  function parkedCar(tag){
    const parts=[];
    for(const part of assemblies.get(tag)){
      const matrix=new M();
      part.mesh.getMatrixAt(part.i,matrix);
      parts.push({geometry:part.mesh.geometry,color:part.color,matrix});
      detach(part);
    }
    if(parts.length)return releaseCar({parts});
  }
  function lift(point,r=1.5,onlyCar=false) {
    const moving=damage.traffic?.take?.(point,r);
    if(moving)return releaseCar(moving);
    for(const p of nearby(point,r)) {
      if(p.tag?.car&&distance(p,point)<=r)return parkedCar(p.tag);
    }
    if(!onlyCar) {
      let item;
      let closest=r;
      for(const b of bodies) {
        if(b.rewind||b===held||b.frozen||b.delay>0)continue;
        const d=position(b).distanceTo(point)-Math.min(4,b.size.length()*.5);
        if(d<closest){item=b;closest=d;}
      }
      if(item)return item;
      // Pull a loose section from the surface when there is no free fragment.
      blast(point,0,1.55);
      return bodies.filter(b=>!b.rewind&&!b.frozen&&b.delay<=0&&position(b).distanceTo(point)<4)
        .sort((a,b)=>Number(a.chip)-Number(b.chip)||b.size.lengthSq()-a.size.lengthSq())[0];
    }
  }
  function drop(dir) {
    if(held&&bodies.includes(held)){
      held.held=false;
      held.body.setGravityScale(1,true);
      const velocity=new V().copy(held.body.linvel()).clampLength(0,24);
      if(dir)velocity.addScaledVector(dir,41).add(new V(0,5,0));
      held.body.setLinvel(velocity,true);
      if(dir)held.body.setAngvel(new V(1,2,0),true);
      held.thrown=!!dir;
      if(held.group&&!dir)play?.('metal',held.body.translation(),.36);
    }
    held=null;
  }
  function grab(point,dir) {
    if(held&&bodies.includes(held)){drop(dir);return '已抛出';}
    held=lift(point,2.6);
    if(!held)return '请瞄准车辆或碎块';
    held.held=true;held.bubble=0;held.frozen=0;
    held.body.setEnabled(true);
    held.body.setGravityScale(0,true);
    return '已吸取 · 再点抛出';
  }
  function bubble(point) {
    const b=lift(point,2.25);
    if(!b)return;
    b.bubble=5;b.frozen=0;
    b.body.setEnabled(true);
    b.body.setGravityScale(0,true);
    return b;
  }
  function shatter(point) {
    // A lifted vehicle no longer belongs to the original instanced batches.
    const shards=[];
    for(const b of [...bodies])if(b.group&&b.frozen&&position(b).distanceTo(point)<5) {
      const rotation=new Q().copy(b.body.rotation());
      for(const part of b.group.children) {
        if(part.scale.length()<1.5)continue;
        const center=part.position.clone().applyQuaternion(rotation).add(position(b));
        const q=rotation.clone().multiply(part.quaternion);
        const axis=part.scale.x>part.scale.z?'x':'z',size=part.scale.clone();
        const count=Math.ceil(size[axis]/2.4);
        size[axis]/=count;
        for(let i=0;i<count;i++){
          const offset=new V();offset[axis]=(i-(count-1)*.5)*size[axis];
          shards.push({center:center.clone().add(offset.applyQuaternion(q)),size,q,color:ice,kind:'glass'});
        }
      }
      remove(b);
    }
    blast(point,0,3.2);
    for(const part of shards)spawn(part,point,4).icy=true;
    for(const b of bodies)if(position(b).distanceTo(point)<6)b.icy=true;
  }
  function iceTarget(origin,dir,target) {
    const ray=new T.Ray(origin,dir),hit=new V();
    let nearest=target?origin.distanceTo(target):185;
    for(const f of frost){
      if(!ray.intersectSphere(new T.Sphere(f.center,f.radius),hit))continue;
      const d=origin.distanceTo(hit);
      if(d<nearest){target=hit.clone();nearest=d;}
    }
    return target;
  }
  function thaw(b) {
    b.frozen=0;
    b.body.setEnabled(true);
    b.body.setGravityScale(1,true);
  }
  function breakIce(point,r) {
    for(const b of bodies)if(b.frozen&&position(b).distanceTo(point)<r+2){thaw(b);b.icy=true;}
    for(let i=frost.length-1;i>=0;i--)if(frost[i].center.distanceTo(point)<r+3){
      play?.('ice',frost[i].center);frost.splice(i,1);
    }
  }
  function freeze(point) {
    const old=frost.find(f=>f.center.distanceTo(point)<5.6);
    if(old){shatter(old.center);return '冰层破碎';}
    const vehicle=lift(point,1,true);
    const center=vehicle?position(vehicle):point.clone();
    frost.push({center,time:6,radius:vehicle?Math.min(5.5,vehicle.size.length()*.61):3.6});
    for(const b of bodies)if(!b.rewind&&position(b).distanceTo(center)<5) {
      b.bubble=0;b.frozen=6;b.body.setEnabled(false);
    }
    return '已冻结 · 再次击中碎冰';
  }
  function windHeight({x,z}) {
    return damage.deckAt?.(x,z)??(damage.water?.contains(x,z)?damage.water.level:
      Math.max(1,damage.terrain?.height(x,z)??1));
  }
  function vortex(point,dir,wind) {
    const center=point.clone();
    if(!wind)center.y+=2;
    else center.y=windHeight(point);
    const direction=new V(dir.x,0,dir.z).normalize();
    const field={center,direction,wind,time:wind?4.8:3.5,interval:0};
    fields.push(field);
    return field;
  }
  function rewind(point,radius=13) {
    repairs.push({center:point.clone(),radius,time:.88});
    breakIce(point,radius);
    for(const b of bodies) {
      if(b.origin.distanceTo(point)>radius||b.rewind)continue;
      b.rewind={from:position(b),time:.88};
      b.bubble=0;b.frozen=0;b.body.setEnabled(false);
    }
  }
  function update(dt,target,repair) {
    if(held&&!bodies.includes(held))held=null;
    if(held&&target) {
      const delta=target.clone().sub(position(held)).multiplyScalar(6).clampLength(0,76);
      const v=new V().copy(held.body.linvel());
      held.body.setLinvel(v.lerp(delta,1-Math.exp(-dt*(held.group?13:21))),true);
      held.body.setAngvel(new V(0,.75,0),true);
    }
    for(let i=repairs.length-1;i>=0;i--){
      const job=repairs[i];
      if((job.time-=dt)<=0){repair(job.center,job.radius);repairs.splice(i,1);}
    }
    for(let i=fields.length-1;i>=0;i--) {
      const f=fields[i],c=f.center;
      if((f.time-=dt)<=0){fields.splice(i,1);continue;}
      if(f.wind){
        c.addScaledVector(f.direction,dt*9);
        c.y=windHeight(c);
      }
      if((f.interval-=dt)<=0) {
        f.interval=f.wind?.48:1;
        lift(c,7,true);
        if(f.wind||f.time>3)blast(c,0,f.wind?2.15:4.2);
      }
      for(const b of [...bodies]) {
        if(b===held||b.rewind||b.frozen)continue;
        const d=c.clone().sub(position(b)),r=d.length();
        if(r>19)continue;
        if(!f.wind&&r<1.55){remove(b);continue;}
        const v=new V().copy(b.body.linvel());
        const spin=new V(-d.z,0,d.x).normalize();
        const goal=f.wind?spin.multiplyScalar(17).add(new V(d.x*2,13+d.y*.84,d.z*2)):
          d.multiplyScalar(23/Math.max(1,r)).addScaledVector(spin,9);
        b.body.setLinvel(v.lerp(goal,1-Math.exp(-dt*7)),true);
      }
    }
    for(const b of bodies) {
      if(b.rewind) {
        const {from}=b.rewind,t=T.MathUtils.smootherstep(1-(b.rewind.time-=dt)/.88,0,1);
        const p=from.clone().lerp(b.origin,t);p.y+=Math.sin(t*Math.PI)*2;
        b.body.setTranslation(p,false);
      } else if(b.bubble>0) {
        b.bubble-=dt;
        if(b.bubble<=0){
          play?.('pop',position(b));
          b.body.setGravityScale(1,true);
        }
        else {
          const v=new V().copy(b.body.linvel()),rise=new V(Math.sin(b.bubble*2),4.6,.55);
          b.body.setLinvel(v.lerp(rise,1-Math.exp(-dt*(b.group?3.8:7))),true);
        }
      } else if(b.frozen>0&&(b.frozen-=dt)<=0)thaw(b);
      if(b===held||b.thrown||b.bubble>0)colliders(new T.Box3().setFromCenterAndSize(position(b),new V(15,15,15)));
      if(b.thrown&&new V().copy(b.body.linvel()).length()<12)b.thrown=false;
    }
    for(let i=frost.length-1;i>=0;i--){
      const f=frost[i];
      if((f.time-=dt)<=0){frost.splice(i,1);continue;}
      if(bodies.some(b=>!b.frozen&&!b.rewind&&position(b).distanceTo(f.center)<4&&new V().copy(b.body.linvel()).length()>9)){
        shatter(f.center);break;
      }
    }
    if(held||fields.length||repairs.length||frost.length||bodies.some(b=>b.bubble>0))wake();
  }
  function clear() {
    drop();fields.length=repairs.length=frost.length=0;
  }
  return {grab,drop,freeze,iceTarget,bubble,vortex,rewind,breakIce,update,clear,fields,frost,repairs,bodies,ice,releaseCar,parkedCar,
    get held(){return held&&bodies.includes(held)?held:null;}};
}
