import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildCampus } from './campus.js';
import { createDaylight } from './daylight.js';
import { createWalk } from './walk.js';
import { createWeather } from './weather.js';
import { createOrbitMotion } from './orbitMotion.js';
import { createIntro } from './intro.js';

const byId = name => document.getElementById(name);
const message = byId('message');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const intro=createIntro(reduce);
const places = [
  ['校园总览',558,296,0,0,-.26,.79,'M3 8 12 3l9 5v9l-9 5-9-5zM3 8l9 5 9-5M12 13v9'],
  ['教学区',610,256,44,515,-.36,.58,'M2 8 12 3l10 5-10 5zM6 11v6q6 5 12 0v-6M22 8v8'],
  ['西侧楼群',207,282,48,455,.47,.66,'M3 21V4h11v17M14 9h7v12M2 21h20M7 8h3M7 12h3M7 16h3M17 13h1M17 17h1'],
  ['荷花河道',576,389,3,365,-.43,.96,'M12 16Q4 15 3 7q7 0 9 9 2-9 9-9-1 8-9 9ZM9 8l3-5 3 5M3 20q2-2 5 0t5 0 5 0 4 0'],
  ['运动场',955,311,3,405,-.48,.98,'M9 3a7 7 0 0 0-7 7v4a7 7 0 0 0 7 7h6a7 7 0 0 0 7-7v-4a7 7 0 0 0-7-7zM9 7h6a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3v-4a3 3 0 0 1 3-3Z'],
  ['校门',474,477,20,320,.15,.56,'M2 21h20M4 21V7h16v14M2 7l10-4 10 4M8 21V11h8v10'],
  // 第 9 项为 true 的只生成 3D 标签、不占底栏按钮
  ['体育馆',727,390,26,208,-.97,.51,'M3 20V9l9-5 9 5v11M3 20h18M7 20v-7h10v7M7 16h10',true],
  ['篮球场',818,406,2,240,-.12,.86,'M4 4h16v16H4zM4 12h16M12 4v16M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',true],
  ['升旗广场',1072,302,22,240,.28,.74,'M6 21V4M6 5h11l-2 3.5 2 3.5H6',true],
  ['西门',58,453,8,220,.55,.62,'M4 21V7l8-4 8 4v14M2 21h20M9 21v-6h6v6',true],
  ['综合楼',460,268,48,218,.24,.49,'M3 21V8l9-5 9 5v13M3 21h18M8 21v-6h8v6',true],
  ['教学内院',700,260,4,211,-.08,1.34,'',true],
  ['走廊与楼梯',700,306,21,112,-.32,.34,'',true],
  ['宿舍花园',136,388,3,118,.02,1.55,'',true],
  ['食堂外梯',340,314,13,107,.13,.62,'',true],
  ['看台雨棚',870,300,12,225,1.24,.73,'',true],
  ['湖畔小道',640,414,4,355,-1.49,.89,'',true],
  ['玉苍报告厅',412,403,10,142,1.39,.30,'',true],
  ['宿舍南侧',245,435,15,443,-.37,.48,'',true],
  ['亲水台阶',552,380,0,123,1.15,.58,'',true],
  ['跨河连廊',561,297,10,132,-.21,.29,'',true]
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
    renderer.shadowMap.needsUpdate=true;
    message.textContent='';
    render();
  });
  const scene=new THREE.Scene();
  const orbitRadius=30000;
  const camera=new THREE.OrthographicCamera(-600,600,350,-350,1,orbitRadius*2);
  camera.position.set(0,1000,1000);
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.screenSpacePanning=false;
  controls.maxPolarAngle=Math.PI/2;
  controls.maxTargetRadius=2000;
  controls.minZoom=.28;
  controls.maxZoom=16;
  controls.rotateSpeed=.65;
  controls.zoomSpeed=1.3;
  const orbit=createOrbitMotion(controls,orbitRadius);
  const {bounds,setNight,ground,traffic}=buildCampus(scene);
  const mist=new THREE.FogExp2(0xd4e5eb,.00165);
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
  const aerialMist=new THREE.Fog(0xd4e5eb,orbitRadius+310,orbitRadius+1850);
  aerialMist.color=mist.color;
  const weather=createWeather(mist,aerialMist,orbitRadius,()=>sky.refresh());
  const sky=createDaylight(scene,renderer,setNight,render,mist,weather);
  const nav=document.querySelector('nav');
  const details=byId('detail');
  for(const index of [10,19,20,11,12,13,18,17,14,6,16,15]) details.add(new Option(places[index][0],String(index)));
  details.onchange=()=>focus(Number(details.value));
  const needle=byId('compass').querySelector('svg');
  let selected=0, overhead=false, animation=0, frame=0, manual=false;
  let walking=false,opening=true,previous=0,lastTraffic=0,elapsed=0;
  let landing=0,flight=null,firstFrame=true;
  const walk=createWalk(renderer.domElement,ground,switchWalkToOverview,render);
  const descent=camera.clone(),flightView=walk.camera.clone();
  const flightMist=aerialMist.clone();
  flightMist.color=mist.color;
  const tilt=byId('tilt'),tiltPanel=byId('tiltPanel');
  let tiltYaw=null;
  function showTilt(visible) {
    tiltPanel.hidden=!visible;
    byId('tiltToggle').setAttribute('aria-expanded',visible);
    if(!visible) return;
    stop();
    if(tiltYaw===null) {
      tiltYaw=controls.getAzimuthalAngle();
      tilt.value=Math.round(90-THREE.MathUtils.radToDeg(controls.getPolarAngle()));
    }
    byId('tiltValue').textContent=tilt.value+'°';
  }
  byId('tiltToggle').onclick=()=>showTilt(tiltPanel.hidden);
  tilt.oninput=()=>{
    const degrees=Number(tilt.value);
    const pitch=Math.max(.0001,THREE.MathUtils.degToRad(Math.abs(90-degrees)));
    const yaw=tiltYaw+Math.PI*THREE.MathUtils.smoothstep(degrees,90,125);
    if(!manual&&!selected) {
      bounds.getCenter(controls.target);
      const available=Math.max(innerHeight*.62,innerHeight-208);
      camera.zoom=THREE.MathUtils.clamp(fitZoom(yaw,pitch,innerWidth/available,1.08),controls.minZoom,controls.maxZoom);
      camera.updateProjectionMatrix();
    }
    camera.position.setFromSphericalCoords(orbitRadius,pitch,yaw).add(controls.target);
    controls.update();
    overhead=degrees===90;
    byId('plan').setAttribute('aria-pressed',overhead);
    byId('tiltValue').textContent=degrees+'°';
    render();
  };
  function mode(enabled) {
    walking=enabled;
    showTilt(false);
    weather.invalidate();
    walk.enable(enabled&&!opening);
    controls.enabled=!enabled&&!opening&&!flight;
    scene.fog=enabled?mist:aerialMist;
    document.body.classList.toggle('walking',enabled);
    document.body.classList.remove('show-time');
    byId('walkTime').setAttribute('aria-expanded','false');
    render();
  }
  byId('map').onclick=switchWalkToOverview;
  function switchWalkToOverview() {
    switchView(false);
  }
  byId('walk').onclick=()=>switchView(true);
  function switchView(toWalk) {
    if(opening||flight||walking===toWalk) return;
    stop();
    if(toWalk) walk.home();
    if(!reduce.matches) {
      flight={toWalk,start:performance.now(),duration:toWalk?2400:2000};
      document.body.classList.add('in-flight');
    }
    mode(toWalk&&!flight);
    if(!toWalk) focus(0,false,true);
  }
  function flightCamera(time) {
    const {toWalk,start,duration}=flight;
    const elapsed=reduce.matches?1:THREE.MathUtils.clamp((time-start)/duration,0,1);
    const view=orbit.camera;
    if(elapsed===1) {
      flight=null;
      document.body.classList.remove('in-flight');
      mode(toWalk);
      return toWalk?walk.camera:view;
    }
    const {smootherstep:smooth,lerp}=THREE.MathUtils;
    const progress=toWalk?1-elapsed:elapsed;
    const pull=smooth(progress,.08,.98);
    const halfHeight=view.top/view.zoom;
    const perspectiveDistance=halfHeight/Math.tan(THREE.MathUtils.degToRad(walk.camera.fov/2));
    flightView.copy(walk.camera);
    let depth;
    if(toWalk) {
      const align=smooth(progress,.4,1);
      const yaw=Math.atan2(Math.sin(orbit.yaw.value),Math.cos(orbit.yaw.value))*align;
      const gatePitch=Math.PI/2+walk.camera.rotation.x;
      const pitch=lerp(lerp(gatePitch,Math.PI/4,smooth(progress,0,.54)),orbit.pitch.value,align);
      const gateDistance=64;
      const target=walk.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(gateDistance).add(walk.camera.position);
      target.lerp(orbit.target,smooth(progress,.28,.95));
      const distance=gateDistance*(perspectiveDistance/gateDistance)**smooth(progress,0,.94);
      const flatten=smooth(progress,.62,1);
      const clearance=Math.max(0,180-perspectiveDistance)*Math.sin(Math.PI*progress)**2;
      depth=distance*(orbitRadius/perspectiveDistance)**flatten+clearance;
      flightView.position.setFromSphericalCoords(depth,pitch,yaw).add(target);
      flightView.lookAt(target);
      flightView.fov=THREE.MathUtils.radToDeg(2*Math.atan(halfHeight/perspectiveDistance*(perspectiveDistance/orbitRadius)**flatten));
    } else {
      const distance=lerp(perspectiveDistance,orbitRadius,smooth(progress,.48,1));
      depth=distance*pull;
      flightView.quaternion.slerp(view.quaternion,smooth(progress,0,.73));
      flightView.position.lerp(orbit.target,pull);
      flightView.position.y+=95*smooth(progress,0,.38)*(1-pull);
      flightView.position.addScaledVector(view.position.clone().sub(orbit.target).normalize(),depth);
      flightView.fov=THREE.MathUtils.radToDeg(2*Math.atan(halfHeight/distance));
    }
    flightView.near=Math.max(.12,depth-2200);
    flightView.far=depth+3000;
    flightView.updateProjectionMatrix();
    const haze=smooth(progress,.03,.55);
    flightMist.near=depth+lerp(0,aerialMist.near-orbitRadius,haze);
    flightMist.far=depth+lerp(1.65/mist.density,aerialMist.far-orbitRadius,haze);
    scene.fog=flightMist;
    render();
    return flightView;
  }
  function landingCamera() {
    descent.copy(orbit.camera);
    descent.position.setFromSphericalCoords(orbitRadius,orbit.pitch.value*landing,orbit.yaw.value).add(orbit.target);
    descent.lookAt(orbit.target);
    descent.zoom*=.38**(1-landing);
    descent.updateProjectionMatrix();
    return descent;
  }
  byId('returnGate').onclick=walk.home;
  byId('walkTime').onclick=()=>{
    const expanded=document.body.classList.toggle('show-time');
    byId('walkTime').setAttribute('aria-expanded',expanded);
  };
  addEventListener('keydown',event=>{
    if(opening&&['Escape','Space','Enter'].includes(event.code)) {event.preventDefault();intro.enter();}
  });
  function tick(time) {
    const delta=previous?Math.min(.1,(time-previous)/1000):0;
    previous=time;
    if(opening) {
      landing=intro.tick(time);
      if(landing>0) render();
      if(landing===1) {
        opening=false;
        controls.enabled=true;
        document.body.classList.remove('opening');
      }
      requestAnimationFrame(tick);
      return;
    }
    if(walk.tick(delta)) render();
    weather.draw(time,walking,reduce.matches);
    if(!reduce.matches) {
      elapsed+=delta;
      if(time-lastTraffic>=(walking?32:85)) {
        traffic.update(elapsed);lastTraffic=time;render();
      }
    }
    requestAnimationFrame(tick);
  }
  const markers=places.map((place,index)=>{
    const [name,left,depth,height]=place;
    const button=document.createElement('button');
    button.innerHTML=`<svg viewBox="0 0 24 24"><path d="${place[7]}"/></svg>${name}`;
    button.dataset.index=String(index);
    button.onclick=()=>focus(index);
    if(!place[8]) nav.append(button);
    if(!index||index>=11) return null;
    const marker=document.createElement('button');
    marker.className='marker';
    marker.textContent=name;
    marker.onclick=button.onclick;
    byId('labels').append(marker);
    return {marker,point:new THREE.Vector3(index===1?136:left-564,height,depth-290)};
  });
  function draw(time) {
    frame=0;
    if(!walking&&!flight&&orbit.update(time,reduce.matches)) render();
    const view=walking?walk.camera:flight?flightCamera(time):opening?landingCamera():orbit.camera;
    sky.orient(view.isPerspectiveCamera?view:null);
    const nearHorizon=view===orbit.camera&&Math.cos(orbit.pitch.value)*orbitRadius<view.top/view.zoom;
    if(nearHorizon) {
      const horizon=50+50*orbit.target.y*view.zoom/view.top;
      const groundColor=mist.color.clone().multiplyScalar(.51).getHexString();
      const foreground=mist.color.clone().multiplyScalar(.28).getHexString();
      byId('view').style.background=`linear-gradient(transparent ${horizon}%,#${groundColor} ${horizon}%,#${foreground} 100%)`;
    } else if(byId('view').style.background) byId('view').style.background='';
    renderer.render(scene,view);
    if(firstFrame) {
      firstFrame=false;
      message.textContent='';
      intro.campusReady();
    }
    if(walking||opening||flight) return;
    needle.style.transform=`rotate(${orbit.yaw.value}rad)`;
    const visible=[];
    const order=[selected,...places.map((_,index)=>index).filter(index=>index&&index!==selected)];
    for(const index of order) {
      if(!markers[index]) continue;
      const {marker,point}=markers[index];
      const coords=point.clone().project(view);
      const left=(coords.x+1)*innerWidth/2, top=(1-coords.y)*innerHeight/2;
      // 先显示再量真实尺寸，避免固定像素阈值在窄屏上把标签大面积误判为重叠
      marker.hidden=false;
      const width=marker.offsetWidth, height=marker.offsetHeight;
      const hidden=selected>=11||index===selected||left<48||left>innerWidth-80||top<126||top>innerHeight-92
        ||(left<322&&top<305)||(left>innerWidth-226&&top<198)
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
  controls.addEventListener('start',()=>{manual=true;stop();tiltYaw=null;showTilt(false);});
  controls.addEventListener('end',()=>{
    overhead=controls.getPolarAngle()<.015;
    byId('plan').setAttribute('aria-pressed',overhead);
  });
  function focus(index,flat=false,instant=false) {
    stop();
    tiltYaw=null;
    showTilt(false);
    if(walking) {mode(false);instant=true;}
    manual=false;
    selected=index;
    details.value=index>=10||index===6?String(index):'';
    overhead=flat;
    byId('plan').setAttribute('aria-pressed',flat);
    Array.from(nav.children).forEach(button=>{
      const active=Number(button.dataset.index)===index;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',active);
    });
    const [,left,depth,level,width,azimuth,elevation]=places[index];
    const target=new THREE.Vector3(left-564,index>=11?level:index?14:10,depth-290);
    const aspect=innerWidth/innerHeight;
    const portrait=aspect<.72;
    // 竖屏时让校园长轴竖直排布，避免斜放后上下留出大片空白
    const yaw=flat?0:portrait&&!index?-Math.PI/2:azimuth;
    const pitch=flat?.0001:Math.PI/2-elevation;
    const compact=innerWidth<=760;
    const topSpace=Math.min(innerHeight*.34,compact?221:innerHeight*.155);
    const bottomSpace=Math.min(innerHeight*.15,compact?88:76);
    const available=innerHeight-topSpace-bottomSpace;
    const zoom=index?Math.min(14,1200/Math.max(width,aspect*width*.78)):fitZoom(yaw,pitch,innerWidth/available,flat?1.12:1.06);
    if(!index) {
      const offset=(topSpace-bottomSpace)*600/(innerWidth*zoom);
      target.addScaledVector(new THREE.Vector3(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)),offset);
    }
    const begin=performance.now();
    const initial=orbit.target.clone(),angle=orbit.yaw.value,polar=orbit.pitch.value,initialZoom=orbit.camera.zoom;
    const delta=Math.atan2(Math.sin(yaw-angle),Math.cos(yaw-angle));
    function animate(time) {
      const progress=instant||reduce.matches?1:THREE.MathUtils.clamp((time-begin)/790,0,1);
      const ease=THREE.MathUtils.smootherstep(progress,0,1);
      controls.target.lerpVectors(initial,target,ease);
      camera.position.setFromSphericalCoords(orbitRadius,polar+(pitch-polar)*ease,angle+delta*ease).add(controls.target);
      camera.zoom=initialZoom*(zoom/initialZoom)**ease;
      camera.updateProjectionMatrix();
      controls.update();
      orbit.update(time,true);
      render();
      animation=progress<1?requestAnimationFrame(animate):0;
    }
    animate(begin);
  }
  function resize() {
    if(opening) intro.resize();
    const oldTop=camera.top;
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    renderer.setSize(innerWidth,innerHeight);
    camera.top=600*innerHeight/innerWidth;
    camera.bottom=-camera.top;
    walk.resize();
    sky.refresh();
    if(walking) return;
    if(tiltYaw!==null&&!manual) {tilt.oninput();return;}
    if(!manual) { focus(selected,overhead,true); return; }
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
  renderer.domElement.ondblclick=()=>{if(controls.enabled) focus(0);};
  byId('full').hidden=!document.fullscreenEnabled;
  byId('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
  document.addEventListener('fullscreenchange',()=>byId('full').setAttribute('aria-pressed',!!document.fullscreenElement));
  for(const [name,factor] of [['plus',1.3],['minus',1/1.3]]) byId(name).onclick=()=>{
    manual=true;
    stop();
    camera.zoom=THREE.MathUtils.clamp(camera.zoom*factor,controls.minZoom,controls.maxZoom);
    camera.updateProjectionMatrix();
    render();
  };
  mode(false);
  resize();
  requestAnimationFrame(tick);
}
requestAnimationFrame(()=>requestAnimationFrame(()=>{
  try {start();} catch(error) {
    byId('intro').hidden=true;
    document.body.classList.remove('opening');
    message.innerText='三维场景加载失败，请使用支持 WebGL 2 的浏览器并启用硬件加速。';
    console.error(error);
  }
}));
