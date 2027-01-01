import * as THREE from 'three';
import { OBB } from 'three/addons/math/OBB.js';

export function createTraffic(campus,street,eastRoad,westRoad) {
  const paint=[0xe7e9e4,0x567795,0xb45041,0x344457,0xe2dac7,0x6c8487];
  const cars=[];
  function lane(path,offset,speed,starts) {
    const length=path.getLength();
    for(const start of starts) cars.push({path,length,offset,speed,start:start%length,distance:start%length,pace:Math.abs(speed),pitch:0,roll:0,
      inverse:new THREE.Matrix4(),velocity:new THREE.Vector3(),destroyed:false});
  }
  lane(street,5.2,18,[49,211,369,465,628,839,1045]);
  lane(street,-5.2,-21,[122,288,549,684,918,1124]);
  lane(eastRoad,3.2,13,[12,220,369]);
  lane(eastRoad,-3.2,-16,[136,292,427]);
  if(westRoad) {
    lane(westRoad,4,12,[45,272,421]);
    lane(westRoad,-4,-14,[142,365,493]);
  }
  const body=new THREE.MeshStandardMaterial({roughness:.52});
  const lamps=new THREE.MeshBasicMaterial();
  const shade=new THREE.MeshBasicMaterial({color:0x131921,transparent:true,opacity:.38,depthWrite:false});
  const groups=[];
  function batch(geometry,material,parts) {
    const mesh=new THREE.InstancedMesh(geometry,material,cars.length*parts.length);
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const transforms=parts.map(([left,height,depth,width,tall,length,color,tilt=0],part)=>{
      for(let index=0;index<cars.length;index++) mesh.setColorAt(index*parts.length+part,new THREE.Color(color??paint[index%paint.length]));
      const matrix=new THREE.Matrix4().makeRotationZ(tilt);
      matrix.scale(new THREE.Vector3(width,tall,length));
      return matrix.setPosition(left,height,depth);
    });
    campus.add(mesh);
    groups.push({mesh,transforms});
  }
  const black=0x222d37,windowTint=0x3e5668;
  const panels=[
    [0,1.13,0,8.05,1.05,3.32],[-.15,1.67,0,7.4,.15,3.22],[-.45,2.16,0,3.9,1.03,3.06,windowTint],
    [-.5,2.75,0,3.88,.19,3.12],[1.82,2.16,0,1.48,.16,3.06,windowTint,-.86],[-2.75,2.16,0,1.4,.15,3.04,windowTint,.89],
    [0,.66,0,8.18,.3,3.18,black],[4.04,1.04,0,.06,.5,1.46,black],[-4.04,1.05,0,.06,.33,.86,0x366193]
  ];
  const wheels=[],lights=[];
  for(const side of [-1,1]) {
    panels.push([-.53,2.18,1.54*side,.2,1.08,.08,black],[1.33,1.9,1.76*side,.43,.2,.37,black]);
    panels.push([1.85,2.22,1.53*side,1.5,.11,.1,undefined,-.86],[-2.75,2.2,1.53*side,1.45,.19,.1,undefined,.89]);
    for(const axle of [-2.61,2.61]) {
      wheels.push([axle,.63,1.52*side,1.27,1.27,.49,0x1c2229],[axle,.63,1.78*side,.75,.75,.05,0xb4bcc1]);
    }
    lights.push([4.04,1.34,1.14*side,.06,.32,.79,0xfff2c9],[-4.04,1.33,1.17*side,.06,.32,.84,0xff3824]);
  }
  batch(new THREE.BoxGeometry(),body,panels);
  batch(new THREE.CylinderGeometry(.5,.5,1,14).rotateX(Math.PI/2),body,wheels);
  batch(new THREE.BoxGeometry(),lamps,lights);
  batch(new THREE.PlaneGeometry().rotateX(-Math.PI/2),shade,[[0,.15,0,8.25,.1,3.56,0xffffff]]);
  const pose=new THREE.Matrix4(),world=new THREE.Matrix4();
  let time=0,terrain=null,physics=null;
  const tilt=new THREE.Matrix4(),roll=new THREE.Matrix4();
  const {clamp,euclideanModulo,damp}=THREE.MathUtils;
  const braking=22,acceleration=7;
  function position(car){
    const t=car.distance/car.length;
    car.path.getPointAt(t,car.point);
    car.path.getTangentAt(t,car.tangent);
    // Tuck into the lane at the tight bend by the west entrance.
    const offset=car.path===street&&street.isCatmullRomCurve3&&car.offset<0
      ?car.offset+2.25*(1-THREE.MathUtils.smoothstep(Math.abs(car.distance-56),10,36)):car.offset;
    car.point.x-=car.tangent.z*offset;
    car.point.z+=car.tangent.x*offset;
  }
  for(const car of cars){
    car.point=new THREE.Vector3();car.tangent=new THREE.Vector3();
    car.bounds=new OBB(new THREE.Vector3(),new THREE.Vector3(4.12,1.28,1.8));
    position(car);
  }
  const ahead=new THREE.Vector3();
  // Anticipate crossing traffic. The arrival windows include the time each
  // car needs to clear the junction. Late arrivals still collide physically.
  function yieldSpeed(car,other){
    const a=car.tangent,b=other.tangent,den=a.x*b.z-a.z*b.x;
    if(Math.abs(den)<.6)return Infinity;
    const x=other.point.x-car.point.x,z=other.point.z-car.point.z;
    if(Math.abs(x)>65||Math.abs(z)>65)return Infinity;
    const gap=(x*b.z-z*b.x)/den*Math.sign(car.speed);
    const cross=(x*a.z-z*a.x)/den*Math.sign(other.speed);
    if(gap<6||gap>36||cross< -8||cross>60)return Infinity;
    const approaching=Math.max(car.pace,6),through=Math.max(other.pace,1);
    if((gap-7)/approaching>(cross+8)/through||(gap+7)/approaching<(cross-8)/through)return Infinity;
    return Math.sqrt(2*braking*Math.max(0,gap-9));
  }
  function advance(dt,pedestrian){
    // Decide all target speeds before moving any vehicle, so following distance
    // does not depend on the drawing order of the instanced cars.
    for(const car of cars){
      if(car.destroyed)continue;
      const {point,tangent,speed,path,distance,length,pace}=car,sign=Math.sign(speed);
      const look=clamp(distance+sign*12,0,length);
      path.getTangentAt(look/length,ahead);
      const turn=sign*(tangent.x*ahead.z-tangent.z*ahead.x)/12;
      let goal=Math.min(Math.abs(speed),Math.sqrt(2.8/Math.max(.0001,Math.abs(turn))));
      if(pedestrian){
        const x=pedestrian.x-point.x,z=pedestrian.z-point.z;
        const gap=sign*(x*tangent.x+z*tangent.z);
        if(gap>0&&Math.abs(x*tangent.z-z*tangent.x)<3.15){
          goal=Math.min(goal,Math.sqrt(2*braking*Math.max(0,gap-7)));
        }
      }
      for(const other of cars){
        if(other===car||other.destroyed)continue;
        if(path!==street&&other.path===street)goal=Math.min(goal,yieldSpeed(car,other));
        if(other.path!==path||other.offset!==car.offset)continue;
        const gap=euclideanModulo((other.distance-distance)*sign,length);
        if(gap<42)goal=Math.min(goal,Math.sqrt(Math.max(0,other.pace**2+2*braking*(gap-13))));
      }
      if(physics)goal=Math.min(goal,physics.speedLimit(point,tangent,sign,braking));
      car.next=pace+clamp(goal-pace,-braking*dt,acceleration*dt);
      car.roll=damp(car.roll,clamp(-turn*pace*pace*.014,-.1,.1),6,dt);
    }
    for(const car of cars){
      if(car.destroyed)continue;
      const sign=Math.sign(car.speed);
      car.distance=euclideanModulo(car.distance+sign*(car.pace+car.next)*dt*.5,car.length);
      car.pitch=damp(car.pitch,(car.next-car.pace)/dt*.0028,9,dt);
      car.pace=car.next;
      position(car);
    }
  }
  function drawCar(car,index){
    const {point:{x,z},tangent:direction,speed,pace,pitch,roll:bank,inverse,velocity,bounds}=car;
    pose.makeRotationY(-Math.atan2(direction.z,direction.x)+(speed<0?Math.PI:0));
    pose.setPosition(x,.78,z);
    bounds.center.set(x,2.25,z);
    bounds.rotation.setFromMatrix4(pose);
    // The suspension moves the body and lamps while tyres stay on the road.
    const chassis=tilt.makeRotationZ(pitch).multiply(roll.makeRotationX(bank)).premultiply(pose);
    inverse.copy(chassis).invert();
    velocity.copy(direction).multiplyScalar(Math.sign(speed)*pace);
    groups.forEach(({mesh,transforms},group)=>transforms.forEach((matrix,part)=>{
      mesh.setMatrixAt(index*transforms.length+part,world.multiplyMatrices(group===0||group===2?chassis:pose,matrix));
    }));
  }
  // Four tyre tracks plus the leading edge. Transfer before a wheel loses support,
  // never snap a whole axle to the bottom of the crater.
  function brokenRoad({point,tangent,speed}){
    if(!terrain?.hasCuts)return false;
    for(const along of [-2.61,2.61,3.8*Math.sign(speed)])for(const side of [-1.52,1.52]){
      const y=terrain.cutHeight(point.x+along*tangent.x-side*tangent.z,point.z+along*tangent.z+side*tangent.x);
      if(y!=null&&y<.66)return true;
    }
    return false;
  }
  const transfers=new Set();
  function collisions(){
    transfers.clear();
    for(let i=0;i<cars.length;i++){
      const car=cars[i];
      if(car.destroyed)continue;
      if(brokenRoad(car)||physics.obstacle(car.bounds))transfers.add(i);
      for(let j=0;j<i;j++){
        const other=cars[j];
        if(other.destroyed||car.point.distanceToSquared(other.point)>86)continue;
        if(car.bounds.intersectsOBB(other.bounds)){
          transfers.add(i);transfers.add(j);
        }
      }
    }
    for(const i of transfers){
      cars[i].crashed=true;
      physics.release(extract(i,cars[i].bounds.center));
    }
  }
  function update(seconds,pedestrian=null) {
    const elapsed=Math.max(0,seconds-time);time=seconds;
    const steps=Math.max(1,Math.ceil(elapsed/.05));
    for(let i=0;i<steps;i++){
      if(elapsed)advance(elapsed/steps,pedestrian);
      for(let j=0;j<cars.length;j++)if(!cars[j].destroyed)drawCar(cars[j],j);
      if(physics&&elapsed)collisions();
    }
    for(const {mesh} of groups) mesh.instanceMatrix.needsUpdate=true;
  }
  const hulls=[
    new THREE.Box3(new THREE.Vector3(-4.1,.18,-1.76),new THREE.Vector3(4.1,1.75,1.76)),
    new THREE.Box3(new THREE.Vector3(-2.9,1.75,-1.56),new THREE.Vector3(2.1,2.85,1.56))
  ];
  const ray=new THREE.Ray(),hit=new THREE.Vector3(),hidden=new THREE.Matrix4().makeScale(0,0,0);
  function trace(origin,direction,max) {
    for(const car of cars) if(!car.destroyed) {
      ray.set(origin,direction).applyMatrix4(car.inverse);
      for(const hull of hulls) {
        if(hull.containsPoint(ray.origin))return 0;
        if(ray.intersectBox(hull,hit))max=Math.min(max,hit.distanceTo(ray.origin));
      }
    }
    return max;
  }
  function breakCars(point,radius,parts) {
    cars.forEach((car,index)=>{
      if(car.destroyed)return;
      hit.copy(point).applyMatrix4(car.inverse);
      if(hulls.every(h=>h.distanceToPoint(hit)>radius*.78))return;
      car.destroyed=true;car.origin=point.clone();
      groups.forEach(({mesh,transforms},group)=>{
        transforms.forEach((_,part)=>{
          const i=index*transforms.length+part;
          // Drop the shell, glazing and four tyres. Omit hubcaps, trim and projected shadows.
          if((group===0&&part<=5)||(group===1&&part%2===0)) {
            const center=new THREE.Vector3(),size=new THREE.Vector3(),q=new THREE.Quaternion(),color=new THREE.Color();
            mesh.getMatrixAt(i,world);world.decompose(center,q,size);mesh.getColorAt(i,color);
            parts.push({center,size,q,color,kind:group===1?'wheel':[2,4,5].includes(part)?'glass':'steel',velocity:car.velocity});
          }
          mesh.setMatrixAt(i,hidden);
        });
        mesh.instanceMatrix.needsUpdate=true;
      });
    });
  }
  // Lift the complete car out of the instanced traffic stream.
  function take(point,radius) {
    const index=cars.findIndex(car=>{
      if(car.destroyed)return false;
      hit.copy(point).applyMatrix4(car.inverse);
      return hulls.some(h=>h.distanceToPoint(hit)<=radius);
    });
    if(index<0)return;
    return extract(index,point);
  }
  function extract(index,point){
    const car=cars[index],parts=[];
    car.destroyed=true;car.origin=point.clone();
    for(const {mesh,transforms} of groups) {
      transforms.forEach((_,j)=>{
        const i=index*transforms.length+j;
        if(mesh.castShadow||mesh.geometry.type!=='PlaneGeometry') {
          const matrix=new THREE.Matrix4(),color=new THREE.Color();
          mesh.getMatrixAt(i,matrix);mesh.getColorAt(i,color);
          parts.push({matrix,color,geometry:mesh.geometry});
        }
        mesh.setMatrixAt(i,hidden);
      });
      mesh.instanceMatrix.needsUpdate=true;
    }
    return {parts,velocity:car.velocity.clone(),q:new THREE.Quaternion().setFromRotationMatrix(world.setFromMatrix3(car.bounds.rotation))};
  }
  function blocks(x,z){
    for(const car of cars){
      if(car.destroyed||Math.abs(car.point.x-x)>5||Math.abs(car.point.z-z)>5)continue;
      hit.set(x,2.12,z).applyMatrix4(car.inverse);
      if(hulls[0].distanceToPoint(hit)<.54)return true;
    }
    return false;
  }
  function repair(point,radius) {
    for(const car of cars)if(car.destroyed&&car.origin?.distanceTo(point)<=radius)car.destroyed=car.crashed=false;
    update(time);
  }
  function reset() {
    const restart=cars.some(car=>car.crashed);
    for(const car of cars){
      if(restart){
        car.distance=car.start;car.pace=Math.abs(car.speed);car.pitch=car.roll=0;
        position(car);
      }
      car.destroyed=car.crashed=false;
    }
    update(time);
  }
  update(0);
  return {update,trace,breakCars,take,repair,reset,blocks,
    connect(value){physics=value;terrain=value?.terrain;},
    setNight(amount){lamps.color.setScalar(.7+amount*2);}};
}
