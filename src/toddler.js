import { toy } from './toys.js';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V=T.Vector3, yellow=0xffc431,tip=0x77500e,steel=0x293748,olive=0x65723b,brass=0xffb42d;
const paint=new Map(),ball=new T.SphereGeometry(1,32,22);
function add(parent,geometry,color,x=0,y=0,z=0) {
  if(!paint.has(color)) paint.set(color,new T.MeshStandardMaterial({
    color:color??0xffffff,vertexColors:color==null,
    roughness:color===steel ? .32 : .62,metalness:color===steel ? .48 : 0
  }));
  const m=new T.Mesh(geometry,paint.get(color));
  m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;parent.add(m);return m;
}
function oval(parent,c,x,y,z,w,h,d) {
  const m=add(parent,ball,c,x,y,z);m.scale.set(w,h,d);return m;
}
function box(parent,c,x,y,z,w,h,d) {
  return add(parent,new RoundedBoxGeometry(w,h,d,2,.02),c,x,y,z);
}
function surface(parent,rows,segments,sample) {
  const pos=[],colors=[],indices=[];
  for(let i=0;i<=rows;i++)for(let j=0;j<segments;j++){
    const [v,color]=sample(i/rows,2*Math.PI*j/segments);
    pos.push(...v.toArray());colors.push(...color.toArray());
    if(i<rows){
      const a=i*segments+j,b=i*segments+(j+1)%segments;
      indices.push(a,b,a+segments,b,b+segments,a+segments);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);g.computeVertexNormals();
  return add(parent,g,null);
}
const smooth=T.MathUtils.smoothstep;
const honey=new T.Color(yellow),toast=new T.Color(tip),cream=new T.Color(0xffdf91);
// Each cross-section specifies height, half width, and the front and back contours.
function body(parent) {
  const rows=[
    [.565,.001,-.04,-.038],[.58,.156,-.224,.14],[.626,.295,-.36,.25],
    [.71,.392,-.462,.366],[.836,.461,-.533,.436],[.985,.482,-.562,.464],
    [1.14,.461,-.54,.449],[1.314,.413,-.47,.409],[1.49,.351,-.36,.336],
    [1.64,.293,-.283,.248],[1.725,.265,-.276,.194],[1.81,.249,-.31,.15],
    [1.88,.237,-.36,.104],[1.95,.214,-.344,.066],[2.027,.171,-.303,.006],
    [2.083,.106,-.251,-.055],[2.105,.05,-.198,-.103],[2.11,.001,-.152,-.15]
  ];
  const curve=col=>new T.CatmullRomCurve3(rows.map(row=>new V(row[1],row[0],row[col])),false,'catmullrom',.43);
  const front=curve(2),back=curve(3);
  surface(parent,144,128,(t,a)=>{
    const {x:r,y,z:f}=front.getPoint(t),b=back.getPoint(t).z;
    const x=-r*Math.sin(a),z=(f+b)/2-(b-f)/2*Math.cos(a);
    const belly=Math.hypot(x/.39,(y-1.176)/.362);
    const color=honey.clone().lerp(new T.Color(0xffab1c),.48*(1-smooth(y,.7,1.93)));
    if(Math.cos(a)>0)color.lerp(cream,1-smooth(belly,.96,1.045));
    const underArm=Math.hypot((Math.abs(x)-.335)/.12,(y-1.22)/.25,(z+.25)/.205);
    color.multiplyScalar((.79+.21*smooth(y,.57,.89))*(.61+.39*smooth(underArm,.32,1.28)));
    return [new V(x,y,z),color];
  });
  for(const s of [-1,1]){
    const eye=new T.Group();parent.add(eye);eye.position.set(s*.146,1.983,-.248);
    eye.rotation.y=-s*.71;
    oval(eye,0x91b945,0,0,0,.066,.061,.046);
    oval(eye,0x4e8128,0,-.002,-.019,.053,.052,.035);
    oval(eye,0x11100d,-s*.007,-.004,-.043,.035,.036,.02);
    oval(eye,0xfff8d7,-.016,.011,-.061,.006,.006,.003);
  }
  oval(parent,0xe9a13b,0,1.876,-.35,.121,.024,.028);
  oval(parent,0x482713,0,1.874,-.362,.104,.006,.018);
}
// Elliptical sections along a curved limb with a smooth amber-to-brown extremity.
function limb(parent,points,radii,end=.8,flatten=1) {
  const path=new T.CatmullRomCurve3(points.map(p=>new V(...p)));
  const frames=path.computeFrenetFrames(32,false);
  return surface(parent,32,20,(t,a)=>{
    const i=Math.round(t*32),u=t*(radii.length-1),j=Math.min(Math.floor(u),radii.length-2);
    const r=T.MathUtils.lerp(radii[j],radii[j+1],u-j);
    const v=path.getPointAt(t).addScaledVector(frames.normals[i],r*Math.cos(a))
      .addScaledVector(frames.binormals[i],r*Math.sin(a)*flatten);
    return [v,honey.clone().lerp(toast,smooth(t,end,1))];
  });
}
function hand(parent,x,y,z,side) {
  oval(parent,tip,x,y,z,.091,.098,.08);
  for(let i=0;i<3;i++)oval(parent,0x67480f,x-side*.042,y+.048-i*.049,z-.043,.08,.028,.044);
  oval(parent,0x836019,x-side*.037,y+.077,z+.023,.063,.037,.043).rotation.z=side*.41;
}
function launcher() {
  const gun=new T.Group();
  function barrel(c,z,r,h,r2=r,x=0,y=0) {
    const m=add(gun,new T.CylinderGeometry(r,r2,h,36),c,x,y,z);
    m.rotation.x=Math.PI/2;return m;
  }
  barrel(olive,-.37,.166,2.49);
  for(const z of [-1.58,-1.47,-.83,-.33,.46,.77]) barrel(steel,z,.184,.084);
  for(const z of [-1.32,-1.2,.34,.62]) barrel(brass,z,.171,.065);
  barrel(steel,.948,.235,.293,.17);
  barrel(0x10141c,1.098,.2,.012);
  barrel(0x593c29,1.106,.153,.01);
  barrel(0x080a10,1.115,.126,.01);
  for(let i=0;i<8;i++) barrel(0x95a19a,1.1,.011,.018,.011,.217*Math.cos(i*Math.PI/4),.217*Math.sin(i*Math.PI/4));
  for(const z of [-.73,-.21])box(gun,steel,0,-.224,z,.125,.27,.132);
  box(gun,steel,0,.183,-.53,.127,.12,.46);
  barrel(steel,-.57,.083,.65,.083,0,.264);
  barrel(0x467888,-.237,.064,.023,.064,0,.264);
  barrel(0x88e4e6,-.223,.049,.006,.049,0,.264);
  barrel(brass,-.32,.087,.034,.087,0,.264);
  for(let i=0;i<6;i++)box(gun,steel,0,.169,-1.05+i*.032,.077,.021,.017);
  return gun;
}

export function toddler() {
  const root=new T.Group(),torso=new T.Group(),figure=new T.Group();
  root.add(torso);torso.add(figure);
  body(figure);
  const resting=new T.Group(),holding=new T.Group(),feet=[];
  figure.add(resting);torso.add(holding);
  for(const s of [-1,1]) {
    const leg=new T.Group();root.add(leg);leg.position.set(s*.179,.694,0);
    limb(leg,[[0,0,0],[s*.012,-.19,0],[s*.02,-.38,.017],[s*.025,-.56,.046],[s*.024,-.647,.043]],
      [.089,.152,.158,.139,.116,.084,.046,.045],.53);
    const foot=new T.Group();leg.add(foot);foot.position.set(s*.024,-.621,.041);foot.rotation.y=-s*.16;
    oval(foot,0x956813,0,0,-.079,.12,.074,.21);
    for(let i=-1;i<=1;i++)oval(foot,0x73510d,i*.067,-.018,-.235+.015*Math.abs(i),.046,.051,.105);
    feet.push(leg);
    limb(resting,[[s*.245,1.514,-.025],[s*.379,1.384,-.11],[s*.422,1.195,-.249],[s*.325,1.127,-.432],[s*.201,1.111,-.517]],
      [.061,.124,.126,.113,.124,.118,.079],.83);
    hand(resting,s*.189,1.108,-.524,s);
  }
  const gun=new T.Group();holding.add(gun);
  const shoulder=new T.Group();
  torso.add(shoulder);shoulder.position.set(0,1.458,-.061);
  shoulder.add(holding);holding.position.set(0,-1.458,.061);
  gun.position.set(.523,1.458,-.061);
  const muzzle=new T.Object3D();muzzle.position.z=-1.66;gun.add(muzzle);
  limb(holding,[[.281,1.476,.015],[.452,1.261,.047],[.573,1.132,-.128],[.557,1.208,-.276]],[.07,.137,.128,.111,.081]);
  limb(holding,[[-.261,1.476,-.002],[-.348,1.24,-.266],[-.176,1.118,-.536],[.167,1.135,-.697],[.439,1.21,-.797]],[.081,.122,.112,.116,.121,.11,.078]);
  hand(gun,.036,-.241,-.21,1);hand(gun,-.048,-.242,-.73,-1);
  // A separate depth pass keeps the first-person weapon visible close to walls.
  const hands=new T.Scene(),lens=new T.PerspectiveCamera(58,1,.015,6);
  const rig=gun.clone(),sun=new T.DirectionalLight(0xfff2cd,2.35);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  rig.scale.setScalar(.82);
  sun.position.set(-2,5,1);
  hands.add(rig,sun,new T.HemisphereLight(0xfff9ee,0xb8c6d5,1.86));
  limb(rig,[[-.681,-.553,-.021],[-.433,-.387,-.343],[-.223,-.338,-.634],[-.066,-.252,-.727]],[.13,.142,.12,.09,.082],.82);
  const models=new Map();
  let phase=0,t=0,slot=-1,swap=0,showHands=false;
  function equip(index) {
    if(index===slot)return;
    if(slot>=0)for(const item of models.get(slot))item.visible=false;
    slot=index;
    if(!models.has(slot)) {
      const model=slot===0?launcher():toy(slot,{add,oval,box});
      const copy=model.clone();
      gun.add(model);rig.add(copy);
      models.set(slot,[model,copy]);
    }
    for(const item of models.get(slot))item.visible=true;
    muzzle.position.z=[-1.66,-1.68,-1.56,-1.62,-1.57,-1.57,-1.34,-1.47,-1.72][slot];
    swap=reduced.matches?0:1;
  }
  equip(0);
  function pose(dt,speed,aim,kick,{first,inspect,altitude,lean,flying}) {
    const air=flying||altitude>0;
    if(!reduced.matches)t+=dt;
    const lastStep=Math.floor(phase/Math.PI);
    phase+=Math.min(speed*1.24,15)*dt;
    const stride=air?0:Math.min(speed/7,1);
    feet.forEach((leg,i)=>leg.rotation.x=flying?-.33+(i?.13:-.13)+.06*Math.sin(t*3+i):
      air?(i ? .45 : -.57):(i?1:-1)*Math.sin(phase)*stride*.54);
    const bob=.009*Math.sin(t*3)+.045*stride*Math.abs(Math.sin(phase));
    torso.position.y=bob;torso.position.z=kick*.068;
    const side=reduced.matches?0:lean?.x??0,drive=reduced.matches?0:lean?.y??0;
    torso.rotation.set(-drive*.091,0,-side*.105);
    figure.rotation.y=inspect?0:-.39+.04*Math.sin(t*1.8);
    swap=Math.max(0,swap-dt*8);
    const swing=slot===1?Math.sin(kick*Math.PI)*.96:0;
    holding.visible=!inspect;
    resting.visible=!holding.visible;
    shoulder.rotation.x=aim+kick*.16-swap*.7+swing*.51;
    shoulder.rotation.y=swing*.88;
    gun.rotation.y=-.042;
    showHands=first;
    rig.position.set(.46+stride*Math.sin(phase)*.017,-.405+bob*.43-kick*.014-.38*swap,-.63+kick*.128);
    rig.position.x-=side*.027;rig.position.z+=drive*.034;
    rig.rotation.set(.074+kick*.105+swing*.29,.164+swing*.52,-.08-swap*.42-swing*.51,'YXZ');
    // A foot plants at each half cycle, including in first-person view.
    return !air&&Math.floor(phase/Math.PI)!==lastStep;
  }
  function drawHands(renderer,camera) {
    if(!showHands)return;
    lens.aspect=camera.aspect;
    lens.fov=Math.max(58,T.MathUtils.radToDeg(2*Math.atan(.505/lens.aspect)));
    lens.updateProjectionMatrix();
    const clear=renderer.autoClear;
    renderer.autoClear=false;
    renderer.clearDepth();
    renderer.render(hands,lens);
    renderer.autoClear=clear;
  }
  return {root,muzzle,pose,drawHands,equip};
}
