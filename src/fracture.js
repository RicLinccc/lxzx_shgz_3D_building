import * as T from 'three';
import R from '@dimforge/rapier3d-compat';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';

const V=T.Vector3, M=T.Matrix4, Q=T.Quaternion;
const axes=['x','y','z'], hidden=new M().makeScale(0,0,0);
const clamp=T.MathUtils.clamp;
const step=1/60, limit=240;
const cube=new T.BoxGeometry(), grit=new T.DodecahedronGeometry(.52);
// Chipped corners on masonry use the same convex hull for contact and rendering.
const stone=new ConvexGeometry([
  [-.5,-.5,-.5],[.42,-.5,-.5],[.5,-.5,.25],[-.44,-.5,.5],
  [-.5,.12,.5],[.5,.22,.45],[.5,.5,-.46],[-.32,.5,-.5],
  [-.5,.5,.21],[.21,.5,.5],[-.5,.25,-.5],[.5,-.32,-.27]
].map(a=>new V(...a)));
const surfaces=new T.MeshStandardMaterial({roughness:.86,flatShading:true});
let ready;

// Geometry and physics share the parent model's local coordinates (about two units per metre).
export async function fracture(campus,damage) {
  await (ready??=R.init());
  const world=new R.World({x:0,y:-19.6,z:0});
  world.timestep=step;
  const grid=new Map(), changed=new Set(), fixed=new Map(), bodies=[];
  const rubble=new T.InstancedMesh(stone,surfaces,limit);
  const bars=new T.InstancedMesh(cube,surfaces,limit);
  const chips=new T.InstancedMesh(grit,surfaces,limit);
  const moving=[rubble,bars,chips];
  const remnants=new T.InstancedMesh(cube,surfaces,4096);
  const slots=[];
  for(const mesh of [...moving,remnants]) {
    mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    campus.add(mesh);
  }
  const floor=world.createCollider(R.ColliderDesc.cuboid(800,2,500).setTranslation(600,-1.35,280).setFriction(.85));
  const box=new T.Box3(), temp=new V(), mat=new M();
  function cells(b,visit) {
    for(let x=Math.floor(b.min.x/16);x<=Math.floor(b.max.x/16);x++)
      for(let z=Math.floor(b.min.z/16);z<=Math.floor(b.max.z/16);z++) visit(x*4096+z);
  }
  function query(b) {
    const found=new Set();
    cells(b,key=>{for(const p of grid.get(key)??[]) if(b.intersectsBox(p.bounds)) found.add(p);});
    return found;
  }
  function register(p) {
    const m=new M().compose(p.center,p.q,p.size);
    p.inv=p.q.clone().invert();
    p.bounds=new T.Box3(new V(-.5,-.5,-.5),new V(.5,.5,.5)).applyMatrix4(m);
    cells(p.bounds,key=>{
      if(!grid.has(key)) grid.set(key,new Set());
      grid.get(key).add(p);
    });
    return p;
  }
  for(const {mesh,kind,count} of damage.batches) {
    for(let i=0;i<count;i++) {
      mesh.getMatrixAt(i,mat);
      const center=new V(),q=new Q(),size=new V(),color=new T.Color();
      mat.decompose(center,q,size);
      mesh.getColorAt(i,color);
      if(kind==='pole'||kind==='leaf') size.multiply(new V(2,kind==='leaf'&&mesh.geometry.type!=='ConeGeometry'?2:1,2));
      if(size.x*size.y*size.z<.0001) continue;
      if(kind!=='steel'&&center.y+size.y*.5<1.65) {
        if(kind==='box'&&center.y+size.y*.5>.68&&size.x*size.z>8)
          register({center,q,size,kind:'base'});
        continue;
      }
      const type=kind==='box'&&color.getHex()===0x48647a?'glass':kind;
      register({mesh,i,center,q,size,color,kind:type});
    }
  }
  for(const mesh of damage.panels) {
    mesh.geometry.computeBoundingBox();
    const size=mesh.geometry.boundingBox.getSize(new V());
    size.z=Math.max(size.z,.12);
    const center=mesh.geometry.boundingBox.getCenter(new V()).applyQuaternion(mesh.quaternion).add(mesh.position);
    register({mesh,center,q:mesh.quaternion.clone(),size,color:new T.Color(0xa2b7bd),kind:'panel'});
  }

  function distance(p,point) {
    temp.copy(point).sub(p.center).applyQuaternion(p.inv);
    return Math.hypot(...axes.map(k=>Math.max(0,Math.abs(temp[k])-p.size[k]*.5)));
  }
  function blocks(x,z) {
    const v=new V(x,2.44,z);
    box.setFromCenterAndSize(v,temp.set(1.35,1.9,1.35));
    for(const p of query(box)) {
      if(p.kind==='leaf'||p.bounds.max.y<2.3||p.bounds.min.y>3.06) continue;
      if(distance(p,v)<.63) return true;
    }
    return false;
  }
  function trace(a,b,camera=false) {
    const dir=b.clone().sub(a);
    let d=dir.length(),target=null;
    dir.normalize();
    if(dir.y<0&&a.y>.75) {
      const t=(.75-a.y)/dir.y;
      if(t<d){target=floor;d=t;}
    }
    const local=new T.Ray(), unit=new T.Box3(), hit=new V();
    for(const p of query(new T.Box3().setFromPoints([a,b]))) {
      if(camera&&p.kind==='leaf') continue;
      local.origin.copy(a).sub(p.center).applyQuaternion(p.inv);
      local.direction.copy(dir).applyQuaternion(p.inv);
      unit.max.copy(p.size).multiplyScalar(.5);unit.min.copy(unit.max).negate();
      const t=unit.containsPoint(local.origin)?0:local.intersectBox(unit,hit)?hit.distanceTo(local.origin):Infinity;
      if(t<d){target=p;d=t;}
    }
    if(!camera&&bodies.length) {
      const hit=world.castRay(new R.Ray(a,dir),d,true,R.QueryFilterFlags.ONLY_DYNAMIC);
      if(hit){d=hit.timeOfImpact;target=hit.collider;}
    }
    return target?a.clone().addScaledVector(dir,d):null;
  }

  function detach(p) {
    cells(p.bounds,key=>grid.get(key).delete(p));
    if(fixed.has(p)){world.removeCollider(fixed.get(p),true);fixed.delete(p);}
    if(p.mesh===remnants) {
      slots.push(p.i);
      remnants.setMatrixAt(p.i,hidden);remnants.instanceMatrix.needsUpdate=true;
    } else {
      changed.add(p);
      if(p.i===undefined) p.mesh.visible=false;
      else {
        p.original=new M();p.mesh.getMatrixAt(p.i,p.original);
        p.mesh.setMatrixAt(p.i,hidden);p.mesh.instanceMatrix.needsUpdate=true;
      }
    }
  }
  function retain(piece) {
    // Keep the original mesh and instance id intact for reset, including grazing hits.
    const {center,q,size,color,kind}=piece;
    const p={center,q,size,color,kind};
    if(!slots.length&&remnants.count>=remnants.instanceMatrix.count) {
      // Grow only when needed. Never discard parts of a large intact wall.
      for(const attr of [remnants.instanceMatrix,remnants.instanceColor]) {
        const array=new Float32Array(attr.array.length*2);
        array.set(attr.array);
        const key=attr.itemSize===16?'instanceMatrix':'instanceColor';
        remnants[key]=new T.InstancedBufferAttribute(array,attr.itemSize).setUsage(T.DynamicDrawUsage);
      }
    }
    p.mesh=remnants;p.i=slots.pop()??remnants.count++;
    remnants.setMatrixAt(p.i,mat.compose(p.center,p.q,p.size));
    remnants.setColorAt(p.i,p.color);
    remnants.instanceMatrix.needsUpdate=remnants.instanceColor.needsUpdate=true;
    register(p);
  }
  function localColliders(center,radius) {
    box.setFromCenterAndSize(center,temp.setScalar(radius*2));
    for(const p of query(box)) {
      if(fixed.has(p)||p.kind==='leaf'||p.kind==='panel') continue;
      const {x,y,z}=p.center, h=p.size.clone().multiplyScalar(.5);
      const desc=R.ColliderDesc.cuboid(h.x,h.y,h.z).setTranslation(x,y,z).setRotation(p.q);
      fixed.set(p,world.createCollider(desc));
    }
  }
  function impulse(body,point,radius) {
    const away=new V().copy(body.translation()).sub(point);
    const falloff=clamp(1-away.length()/(radius*1.85),0,1);
    if(!falloff) return;
    const v=away.normalize().add(new V(0,.62,0)).normalize();
    const gain=clamp(body.mass()**(-.28),.4,1.65)*Math.sqrt(radius)*7*falloff;
    body.applyImpulse(v.multiplyScalar(gain*body.mass()),true);
    body.setAngvel(new V().randomDirection().multiplyScalar(Math.min(gain,10)),true);
  }
  function spawn(p,point,radius,chip=false) {
    if(bodies.length>=limit) world.removeRigidBody(bodies.shift().body);
    const size=p.size.clone().multiplyScalar(chip ? .98 : .83).max(new V(.11,.11,.11));
    const {x,y,z}=p.center;
    const desc=R.RigidBodyDesc.dynamic().setTranslation(x,Math.max(.77,y),z)
      .setRotation(p.q).setAngularDamping(.75).setLinearDamping(.21).setCcdEnabled(true);
    const body=world.createRigidBody(desc);
    const h=size.clone().multiplyScalar(.48);
    const masonry=!chip&&p.kind==='box'&&Math.min(size.x,size.y,size.z)>.42;
    let shape;
    if(masonry) {
      const vertices=stone.attributes.position.array.map((n,i)=>n*size[axes[i%3]]);
      shape=R.ColliderDesc.convexHull(vertices);
    } else shape=chip?R.ColliderDesc.ball(h.x):R.ColliderDesc.cuboid(h.x,h.y,h.z);
    const density={leaf:.18,glass:.65,steel:4.8,pole:2.1,panel:.45}[p.kind]??1.5;
    world.createCollider(shape.setDensity(density)
      .setFriction(.77).setRestitution(chip ? .32 : .15),body);
    impulse(body,point,radius);
    bodies.push({body,size,mesh:chip?chips:masonry?rubble:bars,color:p.color.clone().multiplyScalar(.55+Math.random()*.44)});
  }

  // Adaptive cuts preserve the untouched volume of long walls, even after repeated hits.
  function split(p,point,radius,broken,kept) {
    const d=distance(p,point);
    if(d>radius){kept.push(p);return;}
    const axis=axes.reduce((a,b)=>p.size[a]>p.size[b]?a:b);
    const length=p.kind==='glass'?1.65:p.kind==='steel'?3.7:2.15;
    if(p.size[axis]<length+Math.random()*.85) {
      (p.center.distanceTo(point)<radius*(.92+Math.random()*.16)||d<.68?broken:kept).push(p);
      return;
    }
    const f=.41+Math.random()*.18;
    for(const side of [-1,1]) {
      const size=p.size.clone(), center=p.center.clone();
      size[axis]*=side<0?f:1-f;
      const shift=new V();shift[axis]=side*(p.size[axis]-size[axis])*.5;
      center.add(shift.applyQuaternion(p.q));
      split({...p,size,center},point,radius,broken,kept);
    }
  }

  // Flood support from ground and undamaged neighbours through touching pieces.
  function support(center,radius) {
    const region=new T.Box3().setFromCenterAndSize(center,new V().setScalar(radius*2+12));
    const candidates=Array.from(query(region)).filter(p=>p.kind!=='leaf');
    const queue=[],loose=new Set();
    for(const p of candidates) {
      if(p.bounds.min.y<1.68||(!region.containsBox(p.bounds)&&p.kind!=='pole')) queue.push(p);
      else loose.add(p);
    }
    while(queue.length&&loose.size) {
      const base=queue.pop();
      const contact=box.copy(base.bounds).expandByScalar(.22);
      for(const other of loose) if(contact.intersectsBox(other.bounds)) {
        loose.delete(other);queue.push(other);
      }
    }
    for(const p of loose) {
      if(distance(p,center)>radius+3) continue;
      detach(p);spawn(p,center,radius);
    }
  }
  let accumulator=0,age=0;
  function blast(point,power) {
    const radius=[3.4,6.2,9.6][power], broken=[],kept=[];
    age=0;
    for(const {body} of bodies) impulse(body,point,radius);
    const region=new T.Box3().setFromCenterAndSize(point,new V().setScalar(radius*2.8));
    for(const p of query(region)) {
      if(p.kind==='base') continue;
      const thin=Math.min(p.size.x,p.size.y,p.size.z)<.7;
      const r=radius*(p.kind==='glass'||p.kind==='leaf'?1.32:p.kind==='steel' ? .92 : thin?1.11:.81);
      if(distance(p,point)>r) continue;
      detach(p);
      if(p.kind==='panel') {
        broken.push({...p,size:p.size.clone().min(new V(2,2,2))});
      } else if(p.kind==='leaf') {
        for(let i=0;i<5;i++) broken.push({...p,size:new V(.46,.34,.56),center:p.center.clone().add(new V().randomDirection())});
      } else split(p,point,r,broken,kept);
    }
    kept.forEach(retain);
    support(point,radius);
    localColliders(point,22);
    // Bound solver work in dense facades and avoid coincident dynamic colliders.
    const occupied=new Set(), stride=Math.max(1,Math.ceil(broken.length/118));
    for(let i=0;i<broken.length;i+=stride) {
      const p=broken[i], id=p.center.clone().multiplyScalar(1.4).round().toArray().join();
      if(!occupied.has(id)){spawn(p,point,radius);occupied.add(id);}
    }
    for(let i=0;i<18+power*9;i++) {
      const size=new V().setScalar(.13+Math.random()*.43);
      const center=point.clone().add(new V().randomDirection().multiplyScalar(.7+Math.random()*1.6));
      spawn({center,size,q:new Q().random(),color:new T.Color(0xb3aca0)},point,radius,true);
    }
    damage.blocks=blocks;
    return radius;
  }
  function tick(dt) {
    if(!bodies.length||age>12) return false;
    age+=dt;
    accumulator=Math.min(accumulator+dt,.1);
    while(accumulator>=step){world.step();accumulator-=step;}
    for(const m of moving) m.count=0;
    const orientation=new Q();
    for(const {body,size,mesh:m,color} of bodies) {
      const i=m.count++;
      m.setMatrixAt(i,mat.compose(body.translation(),orientation.copy(body.rotation()),size));
      m.setColorAt(i,color);
    }
    for(const m of moving) if(m.count) m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true;
    return true;
  }
  function reset() {
    for(const p of changed) {
      if(p.original){p.mesh.setMatrixAt(p.i,p.original);p.mesh.instanceMatrix.needsUpdate=true;}
      else p.mesh.visible=true;
      register(p);
    }
    changed.clear();
    for(const set of grid.values()) for(const p of set) if(p.mesh===remnants) set.delete(p);
    for(const {body} of bodies) world.removeRigidBody(body);
    for(const col of fixed.values()) world.removeCollider(col,false);
    fixed.clear();bodies.length=0;
    for(const m of moving) m.count=0;
    slots.length=remnants.count=0;
    damage.blocks=null;accumulator=0;
  }
  return {trace,blast,tick,reset};
}
