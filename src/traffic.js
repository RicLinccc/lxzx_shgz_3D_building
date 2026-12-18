import * as THREE from 'three';

export function createTraffic(campus,street,eastRoad) {
  const paint=[0xe7e9e4,0x567795,0xb45041,0x344457,0xe2dac7,0x6c8487];
  const cars=[];
  function lane(path,offset,speed,starts) {
    const length=path.getLength();
    for(const start of starts) cars.push({path,length,offset,speed,start});
  }
  lane(street,5.2,18,[49,211,369,465,628,839,1045]);
  lane(street,-5.2,-21,[122,288,549,684,918,1124]);
  lane(eastRoad,3.2,13,[12,220,369]);
  lane(eastRoad,-3.2,-16,[136,292,427]);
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
  function update(seconds) {
    cars.forEach(({path,length,offset,speed,start},index)=>{
      const fraction=THREE.MathUtils.euclideanModulo(start+speed*seconds,length)/length;
      const point=path.getPointAt(fraction),direction=path.getTangentAt(fraction);
      pose.makeRotationY(-Math.atan2(direction.z,direction.x)+(speed<0?Math.PI:0));
      pose.setPosition(point.x-direction.z*offset,.78,point.z+direction.x*offset);
      for(const {mesh,transforms} of groups) transforms.forEach((matrix,part)=>{
        mesh.setMatrixAt(index*transforms.length+part,world.multiplyMatrices(pose,matrix));
      });
    });
    for(const {mesh} of groups) mesh.instanceMatrix.needsUpdate=true;
  }
  update(0);
  return {update,setNight(amount){lamps.color.setScalar(.7+amount*2);}};
}
