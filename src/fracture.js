import { interactions } from './interactions.js';
import { createWater } from './water.js';
import * as T from 'three';
import R from '@dimforge/rapier3d-compat';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { createTerrain } from './terrain.js';
import { roleOf,settleStructure } from './support.js';
import { OBB } from 'three/addons/math/OBB.js';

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
export async function fracture(campus,damage,onImpact,play) {
  await (ready??=R.init());
  const world=new R.World({x:0,y:-19.6,z:0});
  const events=new R.EventQueue(true);
  const materials=new Map(),hits=new Map();
  const vehicles=new Set(),walls=new Map(),crashes=new Map();
  // Ignore resting contacts. Keep only the strongest impact per material each frame.
  function contact(event) {
    const first=event.collider1(),second=event.collider2();
    const a=materials.get(first),b=materials.get(second);
    const impulse=event.totalForceMagnitude()*step;
    if(a?.group)recordCrash(a,first,second,b,impulse);
    if(b?.group)recordCrash(b,second,first,a,impulse);
    if(!play)return;
    const part=!a||b&&b.mass>a.mass?b:a;
    if(!part||part.held||part.rewind||part.frozen)return;
    const speed=impulse/part.mass;
    if(speed<2.7)return;
    const name=part.icy?'glass':part.sound;
    const volume=clamp(Math.sqrt(speed/18)*Math.pow(part.mass,.16),.08,1.12);
    if((hits.get(name)?.volume??0)>=volume)return;
    hits.set(name,{volume,part});
  }
  world.timestep=step;
  const grid=new Map(), changed=new Set(), fixed=new Map(), bodies=[],assemblies=new Map();
  const water=damage.water;
  const terrain=damage.land?createTerrain(campus,world,damage.land,surface,water):null;
  const spans=new Map();
  damage.terrain=terrain;
  const rubble=new T.InstancedMesh(stone,surfaces,limit);
  const bars=new T.InstancedMesh(cube,surfaces,limit);
  const chips=new T.InstancedMesh(grit,surfaces,limit);
  const tyres=new T.InstancedMesh(new T.CylinderGeometry(.5,.5,1,14).rotateX(Math.PI/2),surfaces,limit);
  const moving=[rubble,bars,chips,tyres];
  const remnants=new T.InstancedMesh(cube,surfaces,4096);
  const slots=[];
  for(const mesh of [...moving,remnants]) {
    mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    campus.add(mesh);
  }
  const waterFx=water&&createWater(campus,water,play);
  // Standalone scenes without a height field use a flat floor.
  const floorY=.65;
  const floor=!terrain&&world.createCollider(new R.ColliderDesc(new R.HalfSpace(new V(0,1,0)))
    .setTranslation(0,floorY,0).setFriction(.85));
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
    if(p.tag) {
      const key=p.tag.frame??p.tag;
      if(!assemblies.has(key)) assemblies.set(key,new Set());
      assemblies.get(key).add(p);
    }
    const m=new M().compose(p.center,p.q,p.size);
    p.inv=p.q.clone().invert();
    p.bounds=new T.Box3(new V(-.5,-.5,-.5),new V(.5,.5,.5)).applyMatrix4(m);
    p.role=roleOf(p);
    if((p.role==='column'||p.role==='post')&&p.size.x<=3&&p.size.z<=3)p.originalArea??=p.size.x*p.size.z;
    cells(p.bounds,key=>{
      if(!grid.has(key)) grid.set(key,new Set());
      grid.get(key).add(p);
    });
    return p;
  }
  for(const {mesh,kind,count,tags,roles,contextStart} of damage.batches) {
    for(let i=0;i<count;i++) {
      mesh.getMatrixAt(i,mat);
      const center=new V(),q=new Q(),size=new V(),color=new T.Color();
      mat.decompose(center,q,size);
      if(i>=contextStart&&center.y+size.y*.5<1.65)continue;
      mesh.getColorAt(i,color);
      if(kind==='pole'||kind==='leaf') size.multiply(new V(2,kind==='leaf'&&mesh.geometry.type!=='ConeGeometry'?2:1,2));
      if(size.x*size.y*size.z<.0001) continue;
      const tag=tags?.get(i);
      if(!tag?.frame&&!tag?.plant&&!tag?.shore&&kind!=='steel'&&center.y+size.y*.5<1.65) {
        if(kind==='box'&&center.y+size.y*.5>(terrain ? .1 : .68)&&size.x*size.z>8)
          register({center,q,size,kind:'base'});
        continue;
      }
      const type=kind==='box'&&[0x48647a,0x365970].includes(color.getHex())?'glass':kind;
      if(tag?.pier) {
        const span=spans.get(tag.frame)??{left:Infinity,right:-Infinity,area:0,axis:tag.axis??'x'};
        span.left=Math.min(span.left,center[span.axis]);span.right=Math.max(span.right,center[span.axis]);
        span.area+=size.x*size.z;
        spans.set(tag.frame,span);
      }
      register({mesh,i,center,q,size,color,kind:type,role:roles?.get(i),
        tag:tag?.pier?{...tag,area:size.x*size.z,foot:center.y-size.y*.5}:tag});
    }
  }
  for(const mesh of damage.panels) {
    mesh.geometry.computeBoundingBox();
    const size=mesh.geometry.boundingBox.getSize(new V());
    size.z=Math.max(size.z,.12);
    const center=mesh.geometry.boundingBox.getCenter(new V()).applyQuaternion(mesh.quaternion).add(mesh.position);
    register({mesh,center,q:mesh.quaternion.clone(),size,color:new T.Color(0xa2b7bd),kind:'panel',tag:mesh.userData.assembly});
  }
  const sample=new V();
  function surface(x,z) {
    const lower=damage.lowerSurface?.(x,z);
    if(lower!==undefined)return lower;
    let h=damage.baseHeight??0;
    for(const p of grid.get(Math.floor(x/16)*4096+Math.floor(z/16))??[]) {
      if(p.kind!=='base'||p.bounds.max.y<=h) continue;
      sample.set(x,p.center.y,z).sub(p.center).applyQuaternion(p.inv);
      if(Math.abs(sample.x)<=p.size.x*.5&&Math.abs(sample.z)<=p.size.z*.5)h=p.bounds.max.y;
    }
    return h;
  }

  function distance(p,point) {
    temp.copy(point).sub(p.center).applyQuaternion(p.inv);
    return Math.hypot(...axes.map(k=>Math.max(0,Math.abs(temp[k])-p.size[k]*.5)));
  }
  // Only surviving pieces support a walker. Do not convert decks into terrain,
  // so fragments can pass through the opening and into the river underneath.
  function deckAt(x,z){
    let top;
    for(const p of grid.get(Math.floor(x/16)*4096+Math.floor(z/16))??[]){
      if(!p.tag?.deck||x<p.bounds.min.x||x>p.bounds.max.x||z<p.bounds.min.z||z>p.bounds.max.z)continue;
      if(distance(p,sample.set(x,p.center.y,z))<.001)top=Math.max(top??-Infinity,p.bounds.max.y);
    }
    return top;
  }
  if(spans.size)damage.deckAt=deckAt;
  // Test a short vertical column against surviving floors, walls and overhangs.
  // Probe from both ends to follow pitched roofs without using their full AABB.
  const probe=new T.Ray(),unitBox=new T.Box3(),contactPoint=new V();
  function clearance(x,z,y,stepUp=.04){
    const bed=damage.water?.contains(x,z)?-Infinity:terrain?.height(x,z)??-Infinity;
    let floor=bed,roof=Infinity;
    for(const p of grid.get(Math.floor(x/16)*4096+Math.floor(z/16))??[]){
      const {min,max}=p.bounds;
      if(p.kind==='base'||p.kind==='leaf'||p.tag?.plant||x<min.x||x>max.x||z<min.z||z>max.z||
        max.y<floor||min.y>roof)continue;
      let low=min.y,high=max.y;
      if(p.q.x||p.q.z){
        unitBox.max.copy(p.size).multiplyScalar(.5);unitBox.min.copy(unitBox.max).negate();
        probe.origin.set(x,high+1,z).sub(p.center).applyQuaternion(p.inv);
        probe.direction.set(0,-1,0).applyQuaternion(p.inv);
        if(!probe.intersectBox(unitBox,contactPoint))continue;
        high+=1-probe.origin.distanceTo(contactPoint);
        probe.origin.set(x,low-1,z).sub(p.center).applyQuaternion(p.inv);
        probe.direction.negate();
        if(!probe.intersectBox(unitBox,contactPoint))continue;
        low+=probe.origin.distanceTo(contactPoint)-1;
      }else if(distance(p,sample.set(x,p.center.y,z))>.001)continue;
      if(high<=y+stepUp)floor=Math.max(floor,high);
      else roof=Math.min(roof,low);
    }
    return {floor,roof};
  }
  function blocks(x,z) {
    const v=new V(x,2.44,z);
    box.setFromCenterAndSize(v,temp.set(1.35,1.9,1.35));
    for(const p of query(box)) {
      if(p.kind==='leaf'||p.tag?.deck||p.bounds.max.y<2.3||p.bounds.min.y>3.06) continue;
      if(distance(p,v)<.63) return true;
    }
    return false;
  }
  function trace(a,b,camera=false) {
    const dir=b.clone().sub(a);
    let d=dir.length(),target=null;
    dir.normalize();
    if(terrain) {
      const t=terrain.trace(a,dir,d);
      if(t<d){target=terrain;d=t;}
    } else if(dir.y<0&&a.y>floorY) {
      const t=(floorY-a.y)/dir.y;
      if(t<d){target=floor;d=t;}
    }
    const local=new T.Ray(), unit=new T.Box3(), hit=new V();
    for(const p of query(new T.Box3().setFromPoints([a,b]))) {
      if(p.tag?.plant||(camera&&p.kind==='leaf')||(terrain&&p.kind==='base')) continue;
      local.origin.copy(a).sub(p.center).applyQuaternion(p.inv);
      local.direction.copy(dir).applyQuaternion(p.inv);
      unit.max.copy(p.size).multiplyScalar(.5);
      // Close rounding gaps along panel seams without moving the hit surface.
      if(p.mesh===remnants)for(const axis of axes)if(Math.abs(local.direction[axis])<1e-8)unit.max[axis]+=1e-6;
      unit.min.copy(unit.max).negate();
      const t=unit.containsPoint(local.origin)?0:local.intersectBox(unit,hit)?hit.distanceTo(local.origin):Infinity;
      if(t<d){target=p;d=t;}
    }
    if(damage.traffic?.trace) {
      const t=damage.traffic.trace(a,dir,d);
      if(t<d){target=damage.traffic;d=t;}
    }
    if(!camera&&bodies.length) {
      const hit=world.castRay(new R.Ray(a,dir),d,true,R.QueryFilterFlags.ONLY_DYNAMIC);
      if(hit){d=hit.timeOfImpact;target=hit.collider;}
    }
    return target?a.clone().addScaledVector(dir,d):null;
  }

  // Keep the identity of the initial instance through repeated subdivision.
  const retained=new Set();
  function detach(p) {
    if(p.mesh===remnants)retained.delete(p);
    else p.source=p;
    if(p.tag)assemblies.get(p.tag.frame??p.tag).delete(p);
    cells(p.bounds,key=>grid.get(key).delete(p));
    if(fixed.has(p)){
      walls.delete(fixed.get(p).handle);
      world.removeCollider(fixed.get(p),true);fixed.delete(p);
    }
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
    const {center,q,size,color,kind,tag,role,originalArea}=piece;
    const p={center,q,size,color,kind,tag,role,originalArea,source:piece.source};
    retained.add(p);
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
    return register(p);
  }
  function localColliders(area) {
    for(const p of query(area)) {
      if(fixed.has(p)||p.tag?.plant||p.kind==='leaf'||p.kind==='panel'||(terrain&&p.kind==='base')) continue;
      const {x,y,z}=p.center, h=p.size.clone().multiplyScalar(.5);
      const desc=R.ColliderDesc.cuboid(h.x,h.y,h.z).setTranslation(x,y,z).setRotation(p.q);
      const collider=world.createCollider(desc);
      fixed.set(p,collider);
      walls.set(collider.handle,p);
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
  function remove(b) {
    const i=bodies.indexOf(b);
    if(i<0)return;
    bodies.splice(i,1);
    vehicles.delete(b);
    for(let j=0;j<b.body.numColliders();j++)materials.delete(b.body.collider(j).handle);
    world.removeRigidBody(b.body);
    if(b.group) {
      campus.remove(b.group);
      for(const child of b.group.children)child.material.dispose();
    }
    if(!bodies.length)for(const m of moving)m.count=0;
  }
  function spawn(p,point,radius,chip=false,structural=false,delay=0) {
    if(bodies.length>=limit) {
      let index=bodies.findIndex(b=>!b.group&&!b.held&&!b.rewind&&(!b.structural||b.body.isSleeping()));
      if(index<0)index=bodies.findIndex(b=>!b.group&&!b.held&&!b.rewind);
      if(index<0)index=0;
      remove(bodies[index]);
    }
    const size=p.size.clone().multiplyScalar(p.group?1:chip ? .98 : structural ? .94 : .83).max(new V(.11,.11,.11));
    const {x,y,z}=p.center;
    const minHeight=(terrain?.height(x,z)??floorY)+(chip?size.x*.48:.12);
    const desc=R.RigidBodyDesc.dynamic().setTranslation(x,Math.max(minHeight,y),z)
      .setRotation(p.q).setAngularDamping(.75).setLinearDamping(.21).setCcdEnabled(true);
    if(p.velocity)desc.setLinvel(p.velocity.x,p.velocity.y,p.velocity.z);
    if(chip)desc.setSoftCcdPrediction(.45);
    const body=world.createRigidBody(desc);
    const h=size.clone().multiplyScalar(.48);
    const masonry=!chip&&p.kind==='box'&&Math.min(size.x,size.y,size.z)>.42&&(!structural||size.y>1.5);
    let shape;
    if(p.group) {
      // Keep the underside off the road. Four rounded tyre contacts follow
      // different heights at the lip of a crater and allow pitching and roll.
      const h=size.clone().multiplyScalar(.5),alongX=h.x>=h.z;
      const w=alongX?h.x:h.z,d=alongX?h.z:h.x;
      shape=R.ColliderDesc.roundCuboid(h.x-.35,h.y-.6,h.z-.35,.3).setTranslation(0,.27,0);
      for(const i of [-1,1])for(const j of [-1,1]){
        const x=i*w*.64,z=j*(d-.43);
        world.createCollider(R.ColliderDesc.ball(.6).setTranslation(alongX?x:z,.6-h.y,alongX?z:x)
          .setFriction(.14).setRestitution(.05).setDensity(1.3),body);
      }
      body.setLinearDamping(.085);
    } else if(p.kind==='wheel') {
      shape=R.ColliderDesc.cylinder(h.z,h.x).setRotation(new Q().setFromAxisAngle(new V(1,0,0),Math.PI/2));
    } else if(masonry) {
      const vertices=stone.attributes.position.array.map((n,i)=>n*size[axes[i%3]]);
      shape=R.ColliderDesc.convexHull(vertices);
    } else shape=chip?R.ColliderDesc.ball(h.x):R.ColliderDesc.cuboid(h.x,h.y,h.z);
    const density={leaf:.18,glass:.65,steel:4.8,pole:2.1,panel:.45}[p.kind]??1.5;
    const collider=world.createCollider(shape.setDensity(density)
      .setFriction(.77).setRestitution(chip ? .32 : .15),body);
    if(radius)impulse(body,point,radius);
    age=0;
    if(structural&&body.angvel().x===0)body.setAngvel(new V().randomDirection().multiplyScalar(.42),true);
    if(delay>0)body.setEnabled(false);
    const entry={body,size,structural,chip,delay,fallSpeed:0,group:p.group,source:p.source,origin:p.center.clone(),
      floats:!!p.tag?.plant||p.kind==='leaf',
      mesh:chip?chips:masonry?rubble:p.kind==='wheel'?tyres:bars,
      color:p.color.clone().multiplyScalar(structural ? .88 : .55+Math.random()*.44)};
    if(p.group){
      entry.hull=collider;entry.previous=new V(x,y,z);entry.previousQ=p.q.clone();
      entry.cooldown=0;
      vehicles.add(entry);
    }
    for(let j=0;j<body.numColliders();j++)materials.set(body.collider(j).handle,entry);
    if(play||p.group){
      entry.mass=Math.max(.005,body.mass());
      entry.collider=collider.handle;
      entry.sound=p.kind==='glass'?'glass':['vehicle','steel','pole'].includes(p.kind)?'metal':
        chip||entry.mass<.28?'grit':'stone';
      for(let j=0;j<body.numColliders();j++){
        const c=body.collider(j);
        c.setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS);
        c.setContactForceEventThreshold(entry.mass*(p.group?1:2.7)/step);
      }
    }
    bodies.push(entry);
    return entry;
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

  // Evaluate the entire span, even when a long lintel leaves the blast neighbourhood.
  function checkFrame(key,falling) {
    const parts=assemblies.get(key), anchored=new Set();
    const touches=(a,b,gap=.045)=>box.copy(a.bounds).expandByScalar(gap).intersectsBox(b.bounds);
    function flood(queue,accept) {
      for(const p of queue)anchored.add(p);
      while(queue.length) {
        const a=queue.pop();
        for(const b of parts)if(!anchored.has(b)&&accept(b)&&touches(a,b)) {
          anchored.add(b);queue.push(b);
        }
      }
    }
    // A pier must have a continuous path to its own footing, independent of the roof.
    const feet=new Set([...parts].filter(p=>p.tag.pier&&p.bounds.min.y<=Math.min(1.1,p.tag.foot+.045)&&
      (terrain?.cutHeight(p.center.x,p.center.z)??1)>=p.bounds.min.y-.5));
    flood([...feet],p=>p.tag.pier);
    // A narrow skin on the back of a hollowed column cannot carry its original load.
    const capacity=new Map();
    for(const pier of new Set([...anchored].map(p=>p.tag))) {
      const column=[...anchored].filter(p=>p.tag===pier);
      let area=column.reduce((a,p)=>a+(feet.has(p)?p.size.x*p.size.z:0),0);
      for(const p of column){
        const y=p.bounds.max.y-.001;
        let section=0;
        for(const q of column)if(q.bounds.min.y<=y&&q.bounds.max.y>y)section+=q.size.x*q.size.z;
        area=Math.min(area,section);
      }
      if(area<pier.area*.32)for(const p of column)anchored.delete(p);
      else capacity.set(pier,area);
    }
    const beams=[...parts].filter(p=>!p.tag.pier&&!p.tag.trim);
    const bearings=[...anchored].filter(p=>beams.some(b=>touches(p,b)));
    // Heavy spans tip if all remaining bearings are on the same side of their centre.
    const span=spans.get(key);
    if(!span)return;
    const center=(span.left+span.right)/2;
    const area=[...new Set(bearings.map(p=>p.tag))].reduce((a,pier)=>a+capacity.get(pier),0);
    if(area>=span.area*.24&&bearings.some(p=>p.center[span.axis]<center)&&bearings.some(p=>p.center[span.axis]>center)) {
      flood(bearings,p=>!p.tag.trim&&!p.tag.pier);
      // Rails can hold their own posts, but cannot hold up a missing deck.
      if(beams.some(p=>p.tag.deck))flood([...anchored],p=>p.tag.trim);
    }
    for(const p of parts) {
      if(anchored.has(p))continue;
      if(p.tag.trim&&[...anchored].some(a=>touches(a,p,.24)))continue;
      detach(p);
      // Break long spans into manageable sections so they can rotate and land separately.
      const axis=p.size.x>p.size.z?'x':'z', n=Math.ceil(p.size[axis]/13);
      for(let i=0;i<n;i++) {
        const size=p.size.clone(),offset=new V();
        size[axis]/=n;offset[axis]=(i-(n-1)/2)*size[axis];
        falling.push({...p,size,center:p.center.clone().add(offset.applyQuaternion(p.q))});
      }
    }
  }
  let accumulator=0,age=0,dustCooldown=0;
  function blast(point,power,radius=[3.4,6.2,9.6][power],collision=false) {
    const broken=[],kept=[];
    const frames=new Set(),cars=new Set(),falling=[],wreck=[];
    const wet=!collision&&water?.contains(point.x,point.z)&&Math.abs(point.y-water.level)<Math.max(.6,radius*.55);
    if(wet)waterFx.splash(point,radius);
    const crater=!collision&&terrain?.dig(point,radius);
    if(!collision){
      actions.breakIce(point,radius);
      damage.traffic?.breakCars?.(point,radius,wreck);
      for(const {body} of bodies)impulse(body,point,radius);
    }
    age=0;
    const region=new T.Box3().setFromCenterAndSize(point,new V().setScalar(radius*2.8));
    for(const p of query(region)) {
      if(p.kind==='base') continue;
      const thin=Math.min(p.size.x,p.size.y,p.size.z)<.7;
      const r=radius*(p.kind==='glass'||p.kind==='leaf'?1.32:p.kind==='steel' ? .92 : thin?1.11:.81);
      if(distance(p,point)>r) continue;
      if(p.tag?.car){if(!collision)cars.add(p.tag);continue;}
      if(p.tag?.frame)frames.add(p.tag.frame);
      detach(p);
      if(p.kind==='panel') {
        broken.push({...p,size:p.size.clone().min(new V(2,2,2))});
      } else if(p.kind==='leaf') {
        for(let i=0;i<5;i++) broken.push({...p,size:new V(.46,.34,.56),center:p.center.clone().add(new V().randomDirection())});
      } else split(p,point,r,broken,kept);
    }
    for(const car of cars)for(const p of assemblies.get(car)){
      detach(p);
      wreck.push({...p,kind:p.kind==='glass'?'glass':'steel'});
    }
    kept.forEach(retain);
    for(const key of frames)checkFrame(key,falling);
    settleStructure(broken,query,detach,retain,terrain,falling);
    if(play){
      const level=clamp(radius/6,.28,1);
      if(!wet&&(crater||broken.length))play('crack',point,level);
      if(wreck.length||broken.some(p=>p.kind==='steel'||p.kind==='pole'))play('metal',point,.82);
      if(broken.some(p=>p.kind==='glass')||wreck.some(p=>p.kind==='glass'))play('glass',point,.91);
      if(falling.length)play('collapse',point,clamp(falling.length/18,.46,1.3));
    }
    localColliders(new T.Box3().setFromCenterAndSize(point,temp.setScalar(44)));
    if(falling.length) {
      const area=new T.Box3().setFromPoints(falling.map(p=>p.center)).expandByScalar(10);
      area.min.y=Math.min(0,area.min.y);
      localColliders(area);
    }
    // Bound solver work in dense facades and avoid coincident dynamic colliders.
    const occupied=new Set(), stride=Math.max(1,Math.ceil(broken.length/118));
    for(let i=0;i<broken.length;i+=stride) {
      const p=broken[i], id=p.center.clone().multiplyScalar(1.4).round().toArray().join();
      if(!occupied.has(id)){spawn(p,point,collision?0:radius);occupied.add(id);}
    }
    if(crater) {
      // Eject pavement slabs from across the footprint, leaving the centre free for falling debris.
      for(let i=0;i<7+power*4;i++) {
        const a=i*2.39996,d=radius*(.19+Math.random()*.31);
        const x=point.x+Math.cos(a)*d,z=point.z+Math.sin(a)*d;
        if(terrain.cutHeight(x,z)==null)continue;
        const center=new V(x,surface(x,z)+.15,z);
        const size=new V(.57+Math.random()*.85,.24+Math.random()*.24,.45+Math.random()*.7);
        const q=new Q().setFromAxisAngle(new V(0,1,0),a);
        const color=new T.Color(i%2?0x776551:0x99968d);
        spawn({center,size,q,color,kind:'box'},point,radius);
      }
    }
    for(let i=0;i<(wet||collision?0:radius<2?3:18+power*9);i++) {
      const size=new V().setScalar(.13+Math.random()*.43);
      const center=point.clone().add(new V().randomDirection().multiplyScalar(.7+Math.random()*1.6));
      spawn({center,size,q:new Q().random(),color:new T.Color(crater?0x96765b:0xb3aca0)},point,radius,true);
    }
    for(const p of wreck)spawn(p,point,radius);
    // Prefer heavy sections over repeated mullions when an entire wing collapses.
    const volume=p=>p.size.x*p.size.y*p.size.z;
    falling.sort((a,b)=>volume(b)-volume(a));
    let fragments=0,sections=0;
    for(const p of falling){
      const structural=p.tag?!p.tag.trim:p.role!=='skin'&&volume(p)>.65;
      if(structural?++sections>180:++fragments>50)continue;
      const delay=p.tag||falling.length<3?0:clamp((p.center.y-point.y-2)*.016+
        Math.hypot(point.x-p.center.x,point.z-p.center.z)*.009,0,1.25);
      spawn(p,point,collision?0:radius,false,structural,delay);
    }
    damage.blocks=blocks;
    return radius;
  }
  // A ray aimed through a hole should find the missing wall before the wall behind it.
  function repairTarget(origin,direction,fallback) {
    const ray=new T.Ray(origin,direction),hit=new V();
    let best=fallback?origin.distanceTo(fallback):185,point=fallback;
    for(const p of changed) {
      if(!ray.intersectBox(p.bounds,hit))continue;
      const d=hit.distanceTo(origin);
      if(d<best){best=d;point=hit.clone();}
    }
    return point;
  }
  function restorePart(p) {
    if(p.original){p.mesh.setMatrixAt(p.i,p.original);p.mesh.instanceMatrix.needsUpdate=true;}
    else p.mesh.visible=true;
    register(p);
  }
  function repair(point,radius) {
    const sources=new Set([...changed].filter(p=>distance(p,point)<=radius));
    const tags=new Set([...sources].filter(p=>p.tag?.car).map(p=>p.tag));
    for(const p of changed)if(tags.has(p.tag))sources.add(p);
    for(const p of retained)if(sources.has(p.source))detach(p);
    for(const p of sources){restorePart(p);changed.delete(p);}
    for(const b of [...bodies])if(sources.has(b.source)||b.origin.distanceTo(point)<=radius)remove(b);
    terrain?.repair(point,radius);
    damage.traffic?.repair?.(point,radius);
    play?.('restore',point);
    age=0;
  }
  const actions=interactions({campus,damage,bodies,query,distance,assemblies,detach,spawn,remove,play,
    wake(){age=0;damage.blocks=blocks;},colliders:localColliders,blast});
  const obstacleBox=new OBB(),area=new T.Box3(),rotation=new M(),bodyQ=new Q();
  const approachingCar=new OBB();
  const range=new V(10,3.1,10),carRange=new V(14,11,14);
  function obstacle(hull){
    const c=hull.center;
    for(const b of bodies){
      if(b.chip||b.delay>0||b.rewind||b.frozen||(!b.group&&b.size.lengthSq()<4))continue;
      const pos=b.body.translation();
      if(c.distanceToSquared(pos)>(5+b.size.length()*.5)**2)continue;
      obstacleBox.center.copy(pos);
      obstacleBox.rotation.setFromMatrix4(rotation.makeRotationFromQuaternion(bodyQ.copy(b.body.rotation())));
      obstacleBox.halfSize.copy(b.size).multiplyScalar(.5);
      if(hull.intersectsOBB(obstacleBox))return true;
    }
    area.setFromCenterAndSize(c,range);
    for(const p of query(area)){
      if(p.kind==='base'||p.kind==='leaf'||p.kind==='lamp'||p.tag?.plant||p.bounds.max.y<1.7)continue;
      obstacleBox.center.copy(p.center);
      obstacleBox.rotation.setFromMatrix4(rotation.makeRotationFromQuaternion(p.q));
      obstacleBox.halfSize.copy(p.size).multiplyScalar(.5);
      if(hull.intersectsOBB(obstacleBox))return true;
    }
    return false;
  }
  function speedLimit(point,tangent,sign,braking){
    let goal=Infinity;
    for(const car of vehicles){
      if(car.held||car.frozen||car.rewind||!car.stopped)continue;
      const pos=car.group.position,dx=pos.x-point.x,dz=pos.z-point.z;
      if(Math.abs(dx)>35||Math.abs(dz)>35||pos.y>5)continue;
      const gap=sign*(dx*tangent.x+dz*tangent.z);
      if(gap>0&&Math.abs(dx*tangent.z-dz*tangent.x)<5.6)
        goal=Math.min(goal,Math.sqrt(2*braking*Math.max(0,gap-11)));
    }
    return goal;
  }
  damage.traffic?.connect?.({terrain,obstacle,speedLimit,release:actions.releaseCar});
  damage.vehicleBlocks=(x,z)=>{
    for(const b of vehicles){
      if(b.held||b.rewind||b.delay>0)continue;
      const c=b.body.translation();
      if(Math.abs(c.x-x)>6||Math.abs(c.z-z)>6)continue;
      const y=terrain?.height(x,z)??floorY;
      if(b.hull.projectPoint(sample.set(x,y+1.4,z),true)?.isInside)return true;
    }
    return false;
  };
  // Collect contacts during the solver callback. Only change geometry after it returns.
  function recordCrash(car,own,other,part,impulse){
    if(car.held||car.rewind||car.frozen||car.cooldown>0||part&&!part.group)return;
    const wall=walls.get(other),speed=impulse/car.mass;
    if(speed<(wall?4.5:part?3:1.15))return;
    const old=crashes.get(car);
    if(old&&(old.wall&&!wall||!!old.wall===!!wall&&old.speed>=speed))return;
    crashes.set(car,{own,other,speed,wall,part});
  }
  function resolveCrashes(){
    const jobs=[];
    for(const [car,{own,other,speed,wall,part}] of crashes){
      let point;
      world.contactPair(world.getCollider(own),world.getCollider(other),m=>{
        if(!point&&m.numSolverContacts())point=new V().copy(m.solverContactPoint(0));
      });
      if(!point)point=new V().copy(car.body.translation());
      const crater=!wall&&!part&&terrain?.cutHeight(point.x,point.z)!=null;
      if(!wall&&!part&&!crater)continue;
      car.cooldown=.32;
      jobs.push({car,speed,point,wall,crater});
    }
    crashes.clear();
    for(const {car,speed,point,wall,crater} of jobs){
      if(!vehicles.has(car))continue;
      const strength=clamp(speed*.21,1.5,5);
      if(wall&&!wall.tag?.car)blast(point,0,strength,true);
      play?.('metal',point,clamp(speed*.15,.45,1));
      onImpact?.(point,strength);
      // Break off bodywork at the contact side. The chassis keeps its momentum.
      if(speed<5&&!crater)continue;
      const {group,body}=car;
      if(group.children.length<3)continue;
      const q=new Q().copy(body.rotation()),c=new V().copy(body.translation());
      const local=point.clone().sub(c).applyQuaternion(q.clone().invert());
      const panel=group.children.filter(m=>m.scale.length()<6)
        .sort((a,b)=>a.position.distanceToSquared(local)-b.position.distanceToSquared(local))[0];
      if(!panel)continue;
      const center=panel.position.clone().applyQuaternion(q).add(c);
      group.remove(panel);
      spawn({center,size:panel.scale,q:q.multiply(panel.quaternion),color:panel.material.color,
        kind:panel.geometry.type==='CylinderGeometry'?'wheel':'steel',velocity:body.linvel()},point,0);
      panel.material.dispose();
    }
  }
  function prepareVehicle(car){
    const {body}=car,position=body.translation();
    const v=body.linvel();
    car.stopped=v.x*v.x+v.z*v.z<4;
    car.previous.copy(position);car.previousQ.copy(body.rotation());
    car.cooldown-=step;
    if(terrain)for(const x of [-5,5])for(const z of [-5,5])
      terrain.cover({x:position.x+x,z:position.z+z});
    area.setFromCenterAndSize(position,carRange);
    // Only wake parked cars within the moving chassis' next step.
    if(v.x*v.x+v.y*v.y+v.z*v.z>1){
      approachingCar.center.copy(position).addScaledVector(v,step);
      approachingCar.halfSize.copy(car.size).multiplyScalar(.5).addScalar(.15);
      approachingCar.rotation.setFromMatrix4(rotation.makeRotationFromQuaternion(car.previousQ));
      for(const p of query(area)){
        if(p.tag?.car&&approachingCar.intersectsBox3(p.bounds))actions.parkedCar(p.tag);
      }
    }
    localColliders(area);
  }
  function tick(dt,target) {
    const pending=actions.repairs.length>0||actions.fields.length>0||actions.frost.length>0;
    actions.update(dt,target,repair);
    const ripples=waterFx?.tick(dt);
    if(!bodies.length||age>12&&![...vehicles].some(v=>!v.body.isSleeping()))return pending||!!ripples;
    age+=dt;
    accumulator=Math.min(accumulator+dt,.1);
    while(accumulator>=step){
      dustCooldown-=step;
      for(const part of bodies){
        const {body}=part;
        if(part.delay>0){
          part.delay-=step;
          if(part.delay>0)continue;
          if(!part.frozen&&!part.rewind){body.setEnabled(true);body.wakeUp();}
        }
        if(body.isSleeping()||!body.isEnabled())continue;
        if(part.group)prepareVehicle(part);
        if(terrain){
          const pos=body.translation();
          terrain.cover(pos);
          waterFx?.immerse(part,pos,step);
        }
        if(onImpact&&part.structural){
          const speed=-body.linvel().y;
          if(!part.wet&&part.fallSpeed>7&&part.fallSpeed-speed>5&&dustCooldown<=0){
            onImpact(new V().copy(body.translation()),Math.min(9,part.fallSpeed*.42));
            dustCooldown=.065;
          }
          part.fallSpeed=speed;
        }
      }
      world.step(events);
      events.drainContactForceEvents(contact);
      if(crashes.size)resolveCrashes();
      accumulator-=step;
    }
    for(const [name,{part,volume}] of hits){
      if(part.body.isValid())play(name,part.body.translation(),volume*.63,clamp(part.mass**(-.08),.68,1.42));
    }
    hits.clear();
    for(const m of moving) m.count=0;
    const orientation=new Q();
    for(const {body,size,mesh:m,color,group,icy,frozen,previous,previousQ,rewind} of bodies) {
      if(group) {
        const alpha=rewind||body.isSleeping()||!body.isEnabled()?1:accumulator/step;
        group.position.copy(previous).lerp(body.translation(),alpha);
        group.quaternion.copy(previousQ).slerp(orientation.copy(body.rotation()),alpha);
        continue;
      }
      const i=m.count++;
      m.setMatrixAt(i,mat.compose(body.translation(),orientation.copy(body.rotation()),size));
      m.setColorAt(i,icy||frozen>0?actions.ice:color);
    }
    for(const m of moving) if(m.count) m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true;
    return true;
  }
  function reset() {
    waterFx?.clear();
    events?.clear();hits.clear();
    actions.clear();retained.clear();
    terrain?.reset();
    damage.traffic?.reset?.();
    for(const parts of assemblies.values())for(const p of parts)if(p.mesh===remnants)parts.delete(p);
    for(const p of changed)restorePart(p);
    changed.clear();
    for(const set of grid.values()) for(const p of set) if(p.mesh===remnants) set.delete(p);
    while(bodies.length)remove(bodies.at(-1));
    for(const col of fixed.values()) world.removeCollider(col,false);
    fixed.clear();walls.clear();crashes.clear();bodies.length=0;
    for(const m of moving) m.count=0;
    slots.length=remnants.count=0;
    damage.blocks=null;accumulator=dustCooldown=0;
  }
  return {actions,repairTarget,trace,blast,tick,reset,waterFx,clearance,dispose(){damage.traffic?.connect?.(null);events.free();world.free();}};
}
