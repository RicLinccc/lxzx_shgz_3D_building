import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildCampus } from './campus.js';

const byId = name => document.getElementById(name);
const message = byId('message');
const places = [
  ['校园总览',558,296,0,0,-.26,.79,'M3 8 12 3l9 5v9l-9 5-9-5zM3 8l9 5 9-5M12 13v9'],
  ['教学区',610,256,44,515,-.36,.58,'M2 8 12 3l10 5-10 5zM6 11v6q6 5 12 0v-6M22 8v8'],
  ['西侧楼群',207,282,48,455,.47,.66,'M3 21V4h11v17M14 9h7v12M2 21h20M7 8h3M7 12h3M7 16h3M17 13h1M17 17h1'],
  ['荷花河道',576,389,3,365,-.43,.96,'M12 16Q4 15 3 7q7 0 9 9 2-9 9-9-1 8-9 9ZM9 8l3-5 3 5M3 20q2-2 5 0t5 0 5 0 4 0'],
  ['运动场',942,311,3,405,-.48,.98,'M9 3a7 7 0 0 0-7 7v4a7 7 0 0 0 7 7h6a7 7 0 0 0 7-7v-4a7 7 0 0 0-7-7zM9 7h6a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3v-4a3 3 0 0 1 3-3Z'],
  ['校门',474,477,20,320,.15,.56,'M2 21h20M4 21V7h16v14M2 7l10-4 10 4M8 21V11h8v10'],
  // 第 9 项为 true 的只生成 3D 标签、不占底栏按钮
  ['体育馆',727,390,26,260,.42,.72,'M3 20V9l9-5 9 5v11M3 20h18M7 20v-7h10v7M7 16h10',true],
  ['篮球场',818,406,2,240,-.12,.86,'M4 4h16v16H4zM4 12h16M12 4v16M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',true],
  ['升旗广场',1054,302,22,240,.28,.74,'M6 21V4M6 5h11l-2 3.5 2 3.5H6',true],
  ['西门',58,453,8,220,.55,.62,'M4 21V7l8-4 8 4v14M2 21h20M9 21v-6h6v6',true],
  ['明德楼',460,250,40,330,.28,.72,'M3 21V8l9-5 9 5v13M3 21h18M8 21v-6h8v6',true]
];

function start() {
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});
  byId('view').append(renderer.domElement);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  renderer.domElement.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    message.textContent='图形上下文丢失，正在尝试恢复…';
  });
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    // 阴影只烘焙一次，恢复后必须手动重烘，否则整场没有阴影
    renderer.shadowMap.needsUpdate=true;
    message.textContent='';
    render();
  });
  const scene=new THREE.Scene();
  const camera=new THREE.OrthographicCamera(-600,600,350,-350,1,5000);
  camera.position.set(0,1000,1000);
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.screenSpacePanning=false;
  controls.maxPolarAngle=1.36;
  controls.minZoom=.28;
  controls.maxZoom=16;
  controls.rotateSpeed=.65;
  controls.zoomSpeed=1.3;
  const sun=new THREE.DirectionalLight(0xfff4e0,2.25);
  sun.position.set(-420,790,330);
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-585,right:585,top:570,bottom:-570,near:50,far:1900});
  sun.shadow.mapSize.setScalar(Math.min(4096,renderer.capabilities.maxTextureSize,innerWidth<750?2048:4096));
  sun.shadow.normalBias=.38;
  sun.shadow.bias=-.00012;
  scene.add(sun,new THREE.HemisphereLight(0xf7fbff,0xd7dedc,1.85));
  const bounds=buildCampus(scene);
  // 正交相机横向恒为 1200 单位（left/right=∓600），纵向随窗口比例变化。
  // 按包围盒在相机右/上方向上的投影，算出能完整容纳校园的最大缩放，替代原先按机位手写的视野常数。
  function fitZoom(yaw,pitch,aspect,padding) {
    const half=bounds.getSize(new THREE.Vector3()).multiplyScalar(.5);
    const rightX=Math.cos(yaw), rightZ=-Math.sin(yaw);
    const upX=-Math.sin(yaw)*Math.cos(pitch), upY=Math.sin(pitch), upZ=-Math.cos(yaw)*Math.cos(pitch);
    const projectedWidth=Math.abs(rightX)*half.x+Math.abs(rightZ)*half.z;
    const projectedHeight=Math.abs(upX)*half.x+Math.abs(upY)*half.y+Math.abs(upZ)*half.z;
    return Math.min(600/(projectedWidth*padding),600/(aspect*projectedHeight*padding));
  }
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1800,1400),new THREE.ShadowMaterial({opacity:.14}));
  shadow.rotation.x=-Math.PI/2;
  shadow.position.y=-23;
  shadow.receiveShadow=true;
  scene.add(shadow);
  const nav=document.querySelector('nav');
  const needle=byId('compass').querySelector('svg');
  let selected=0, overhead=false, animation=0, frame=0;
  const markers=places.map((place,index)=>{
    const [name,left,depth,height]=place;
    const button=document.createElement('button');
    button.innerHTML=`<svg viewBox="0 0 24 24"><path d="${place[7]}"/></svg>${name}`;
    button.dataset.index=String(index);
    button.onclick=()=>focus(index);
    if(!place[8]) nav.append(button);
    if(!index) return null;
    const marker=document.createElement('button');
    marker.className='marker';
    marker.textContent=name;
    marker.onclick=button.onclick;
    byId('labels').append(marker);
    return {marker,point:new THREE.Vector3(index===1?136:left-564,height,depth-290)};
  });
  function draw() {
    frame=0;
    renderer.render(scene,camera);
    needle.style.transform=`rotate(${controls.getAzimuthalAngle()}rad)`;
    const visible=[];
    const order=[selected,...places.map((_,index)=>index).filter(index=>index&&index!==selected)];
    for(const index of order) {
      if(!index) continue;
      const {marker,point}=markers[index];
      const coords=point.clone().project(camera);
      const left=(coords.x+1)*innerWidth/2, top=(1-coords.y)*innerHeight/2;
      // 先显示再量真实尺寸，避免固定像素阈值在窄屏上把标签大面积误判为重叠
      marker.hidden=false;
      const width=marker.offsetWidth, height=marker.offsetHeight;
      const hidden=left<48||left>innerWidth-100||top<110||top>innerHeight-92
        ||visible.some(([x,y,w,h])=>Math.abs(left-x)<(width+w)/2+8&&Math.abs(top-y)<(height+h)/2+12);
      marker.hidden=hidden;
      if(!hidden) {
        visible.push([left,top,width,height]);
        marker.style.transform=`translate(${Math.round(left)}px,${Math.round(top)-20}px) translate(-50%,-100%)`;
      }
    }
  }
  function render() {if(!frame) frame=requestAnimationFrame(draw);}
  function stop() {cancelAnimationFrame(animation);animation=0;}
  controls.addEventListener('change',render);
  controls.addEventListener('start',stop);
  controls.addEventListener('end',()=>{
    overhead=controls.getPolarAngle()<.015;
    byId('plan').setAttribute('aria-pressed',overhead);
  });
  function focus(index,flat=false,instant=false) {
    stop();
    selected=index;
    overhead=flat;
    byId('plan').setAttribute('aria-pressed',flat);
    Array.from(nav.children).forEach(button=>{
      const active=Number(button.dataset.index)===index;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',active);
    });
    const [,left,depth,,width,azimuth,elevation]=places[index];
    const target=new THREE.Vector3(left-564,index?14:10,depth-290);
    const aspect=innerWidth/innerHeight;
    const portrait=aspect<.93;
    // 竖屏时让校园长轴竖直排布，避免斜放后上下留出大片空白
    const yaw=flat?0:portrait&&!index?-Math.PI/2:azimuth;
    const pitch=flat?.0001:Math.PI/2-elevation;
    const zoom=index?Math.min(14,1200/Math.max(width,aspect*width*.78)):fitZoom(yaw,pitch,aspect,flat?1.12:1.06);
    const begin=performance.now();
    const initial=controls.target.clone(),angle=controls.getAzimuthalAngle(),polar=controls.getPolarAngle(),initialZoom=camera.zoom;
    const delta=Math.atan2(Math.sin(yaw-angle),Math.cos(yaw-angle));
    function animate(time) {
      const progress=instant||matchMedia('(prefers-reduced-motion: reduce)').matches?1:Math.min(1,(time-begin)/790);
      const ease=progress*progress*(3-2*progress);
      controls.target.lerpVectors(initial,target,ease);
      camera.position.setFromSphericalCoords(1540,polar+(pitch-polar)*ease,angle+delta*ease).add(controls.target);
      camera.zoom=initialZoom*(zoom/initialZoom)**ease;
      camera.updateProjectionMatrix();
      controls.update();
      render();
      animation=progress<1?requestAnimationFrame(animate):0;
    }
    animate(begin);
  }
  let ready=false;
  function resize() {
    const oldTop=camera.top;
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    renderer.setSize(innerWidth,innerHeight);
    camera.top=600*innerHeight/innerWidth;
    camera.bottom=-camera.top;
    if(!ready) { ready=true; focus(selected,overhead,true); return; }
    // 窗口变化只换算缩放以保持纵向可见范围，不重置 target/方位角——用户摆好的视角不能被拉回机位默认值
    camera.zoom*=camera.top/oldTop;
    camera.updateProjectionMatrix();
    render();
  }
  addEventListener('resize',resize);
  byId('tags').onclick=()=>{
    byId('labels').hidden=!byId('labels').hidden;
    byId('tags').setAttribute('aria-pressed',!byId('labels').hidden);
  };
  byId('plan').onclick=()=>focus(0,!overhead);
  byId('compass').onclick=()=>focus(0);
  renderer.domElement.ondblclick=()=>focus(0);
  byId('full').hidden=!document.fullscreenEnabled;
  byId('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
  document.addEventListener('fullscreenchange',()=>byId('full').setAttribute('aria-pressed',!!document.fullscreenElement));
  for(const [name,factor] of [['plus',1.3],['minus',1/1.3]]) byId(name).onclick=()=>{
    stop();
    camera.zoom=THREE.MathUtils.clamp(camera.zoom*factor,controls.minZoom,controls.maxZoom);
    camera.updateProjectionMatrix();
    render();
  };
  resize();
  message.textContent='';
}
try {start();} catch(error) {
  message.innerText='三维场景加载失败，请使用支持 WebGL 2 的浏览器并启用硬件加速。';
  console.error(error);
}
