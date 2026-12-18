import * as THREE from 'three';

export function createWalk(canvas,ground,exit,render) {
  const camera=new THREE.PerspectiveCamera(60,1,.12,1800);
  const stick=document.getElementById('stick');
  const keys=new Set(),axis=new THREE.Vector2();
  let active=false,drag=null,pad=null,heading=0,pitch=.11;
  let left=474,depth=534,height=3.55;
  function resize() {
    camera.aspect=innerWidth/innerHeight;
    camera.fov=THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2*Math.atan(.88/camera.aspect)),49,86);
    camera.updateProjectionMatrix();
  }
  function position() {
    camera.rotation.set(pitch,heading,0,'YXZ');
    camera.position.set(left-564,height,depth-290);
  }
  function resetPad() {
    pad=null;axis.set(0,0);
    stick.firstElementChild.style.transform='';
  }
  function release() {
    keys.clear();drag=null;resetPad();
  }
  function home() {
    release();
    left=474;depth=534;height=3.55;heading=0;pitch=.11;
    position();render();
  }
  function look(horizontal,vertical) {
    heading-=horizontal;
    pitch=THREE.MathUtils.clamp(pitch-vertical,-1.3,1.3);
    position();render();
  }
  canvas.addEventListener('pointerdown',event=>{
    if(!active||event.button!==0||drag) return;
    canvas.setPointerCapture(event.pointerId);
    drag={id:event.pointerId,left:event.clientX,top:event.clientY};
  });
  canvas.addEventListener('pointermove',event=>{
    if(drag?.id!==event.pointerId) return;
    const rate=2.5/Math.min(innerHeight,900);
    look((event.clientX-drag.left)*rate,(event.clientY-drag.top)*rate);
    drag.left=event.clientX;drag.top=event.clientY;
  });
  canvas.addEventListener('lostpointercapture',event=>{if(drag?.id===event.pointerId) drag=null;});
  function moveStick(event) {
    if(pad!==event.pointerId) return;
    const rect=stick.getBoundingClientRect();
    const radius=rect.width*.32;
    axis.set(event.clientX-rect.left-rect.width/2,event.clientY-rect.top-rect.height/2).divideScalar(radius).clampLength(0,1);
    stick.firstElementChild.style.transform=`translate(${axis.x*radius}px,${axis.y*radius}px)`;
  }
  stick.onpointerdown=event=>{
    pad=event.pointerId;stick.setPointerCapture(pad);moveStick(event);
  };
  stick.onpointermove=moveStick;
  stick.onlostpointercapture=resetPad;
  const actions=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight'];
  addEventListener('keydown',event=>{
    if(!active||event.altKey||event.ctrlKey||event.metaKey||event.isComposing) return;
    if(event.code==='Escape') {exit();return;}
    if(!actions.includes(event.code)||event.target.matches('input,select')) return;
    event.preventDefault();keys.add(event.code);
  });
  addEventListener('keyup',event=>keys.delete(event.code));
  addEventListener('blur',release);
  document.addEventListener('visibilitychange',release);
  function tick(delta) {
    if(!active) return false;
    const turn=keys.has('ArrowRight')-keys.has('ArrowLeft');
    if(turn) heading-=turn*delta*1.68;
    const forward=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'))-axis.y;
    const right=keys.has('KeyD')-keys.has('KeyA')+axis.x;
    if(!forward&&!right&&!turn) return false;
    const distance=(keys.has('ShiftLeft')||keys.has('ShiftRight')?28:11)*delta/Math.max(1,Math.hypot(forward,right));
    const steps=Math.max(1,Math.ceil(distance/.58));
    const across=(right*Math.cos(heading)-forward*Math.sin(heading))*distance/steps;
    const along=(-forward*Math.cos(heading)-right*Math.sin(heading))*distance/steps;
    for(let step=0;step<steps;step++) {
      if(ground(left+across,depth)!==null) left+=across;
      if(ground(left,depth+along)!==null) depth+=along;
    }
    height=THREE.MathUtils.damp(height,(ground(left,depth)??.51)+3.04,14,delta);
    position();
    return true;
  }
  resize();home();
  return {camera,resize,home,tick,enable(value){active=value;release();}};
}
