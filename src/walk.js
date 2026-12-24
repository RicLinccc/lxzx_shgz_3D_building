import * as THREE from 'three';

const id=name=>document.getElementById(name);
export function createWalk(canvas,ground,exit,render) {
  const camera=new THREE.PerspectiveCamera(54,1,.08,1800);
  const stick=id('stick'),keys=new Set(),axis=new THREE.Vector2();
  let game,active=false,drag=null,pad=null,heading=0,pitch=.11;
  let left=474,depth=534,base=.51,altitude=0,verticalSpeed=0;
  let first=false,inspect=false,slot=0,blocked=!canvas.requestPointerLock,lastUnlock=-Infinity;
  const locked=()=>document.pointerLockElement===canvas;
  function resize() {
    camera.aspect=innerWidth/innerHeight;
    camera.fov=THREE.MathUtils.clamp(62/camera.aspect,54,76);
    camera.updateProjectionMatrix();
  }
  function position(dt=0,speed=0) {
    game?.view(camera,left,base+altitude,depth,heading,pitch,dt,speed,{first,inspect,altitude});
  }
  function resetPad() {
    pad=null;axis.set(0,0);
    stick.firstElementChild.style.transform='';
  }
  function release() {
    keys.clear();drag=null;resetPad();inspect=false;
  }
  function home(index=0) {
    release();
    ({left,depth,base,heading,pitch}=game.home(index));
    altitude=verticalSpeed=0;
    position();render();
  }
  function switchCamera() {
    if(!active)return;
    first=!first;inspect=false;
    id('perspective').textContent=first?'第一人称':'第三人称';
    position();render();
  }
  function jump() {
    if(active&&altitude===0&&verticalSpeed===0) verticalSpeed=9.3;
  }
  function fire() {
    if(active&&!inspect&&slot===0) game.fire(camera);
  }
  function choose(index) {
    slot=(index+9)%9;
    Array.from(id('hotbar').children).forEach((button,i)=>button.setAttribute('aria-pressed',i===slot));
    document.body.classList.toggle('unarmed',slot!==0);
    game?.equip(slot===0);
  }
  for(let i=0;i<9;i++) {
    const button=document.createElement('button');
    button.title=(i?'空物品栏':'火箭筒')+' ('+(i+1)+')';
    button.setAttribute('aria-label',button.title);
    button.innerHTML='<span>'+(i+1)+'</span>';
    if(i===0)button.append(id('launcherIcon').content.cloneNode(true));
    button.onclick=()=>choose(i);
    id('hotbar').append(button);
  }
  choose(0);
  id('perspective').onclick=switchCamera;
  id('jump').onpointerdown=e=>{e.preventDefault();jump();};
  id('fire').onclick=fire;
  function hint() {
    id('mouseHint').textContent=locked()?'Esc  释放鼠标':blocked?'拖动瞄准 · 点击发射':'点击画面锁定鼠标';
  }
  function failed() {
    blocked=true;hint();
    // Chromium may reject a new request briefly after the user presses Escape.
    if(performance.now()-lastUnlock<1600)setTimeout(()=>{blocked=false;hint();},1800);
  }
  function lock() {
    if(locked()||!canvas.requestPointerLock) return;
    try {canvas.requestPointerLock()?.catch(failed);} catch {failed();}
  }
  document.addEventListener('pointerlockerror',failed);
  document.addEventListener('pointerlockchange',()=>{
    if(locked()){
      blocked=false;
      document.body.classList.remove('show-time');
      id('walkTime').setAttribute('aria-expanded','false');
      canvas.focus({preventScroll:true});
    }else lastUnlock=performance.now();
    release();hint();
  });
  canvas.tabIndex=-1;
  hint();
  function look(horizontal,vertical) {
    if(inspect) return;
    heading-=horizontal;
    pitch=THREE.MathUtils.clamp(pitch-vertical,-1.34,1.31);
    position();render();
  }
  document.addEventListener('mousemove',event=>{
    if(active&&locked())look(event.movementX*.0021,event.movementY*.0021);
  });
  canvas.addEventListener('pointerdown',event=>{
    if(!active||drag||event.button!==0) return;
    if(locked()){fire();return;}
    if(event.pointerType==='mouse'&&!blocked){lock();return;}
    canvas.setPointerCapture(event.pointerId);
    drag={id:event.pointerId,left:event.clientX,top:event.clientY,distance:0};
  });
  canvas.addEventListener('pointermove',event=>{
    if(drag?.id!==event.pointerId||locked())return;
    const rate=1.7/Math.min(innerHeight,900);
    const dx=event.clientX-drag.left,dy=event.clientY-drag.top;
    drag.distance+=Math.hypot(dx,dy);
    look(dx*rate,dy*rate);
    drag.left=event.clientX;drag.top=event.clientY;
  });
  canvas.addEventListener('contextmenu',event=>{if(active)event.preventDefault();});
  canvas.addEventListener('pointerup',event=>{
    if(drag?.id!==event.pointerId)return;
    if(drag.distance<6)fire();
    drag=null;
  });
  canvas.addEventListener('lostpointercapture',event=>{if(drag?.id===event.pointerId) drag=null;});
  canvas.addEventListener('wheel',event=>{
    if(!active||!event.deltaY)return;
    event.preventDefault();choose(slot+Math.sign(event.deltaY));
  },{passive:false});
  function moveStick(event) {
    if(pad!==event.pointerId)return;
    const rect=stick.getBoundingClientRect(),radius=rect.width*.32;
    axis.set(event.clientX-rect.left-rect.width/2,event.clientY-rect.top-rect.height/2).divideScalar(radius).clampLength(0,1);
    stick.firstElementChild.style.transform='translate('+axis.x*radius+'px,'+axis.y*radius+'px)';
  }
  stick.onpointerdown=event=>{pad=event.pointerId;stick.setPointerCapture(pad);moveStick(event);};
  stick.onpointermove=moveStick;
  stick.onlostpointercapture=resetPad;
  const actions=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight'];
  addEventListener('keydown',event=>{
    if(!active||event.altKey||event.ctrlKey||event.metaKey||event.isComposing)return;
    const code=event.code;
    if(code==='Escape') {
      if(locked()) document.exitPointerLock();
      else if(!event.repeat)exit();
      return;
    }
    if(event.target.matches?.('input,select')&&!locked())return;
    if(actions.includes(code)){event.preventDefault();keys.add(code);return;}
    if(code==='Space')event.preventDefault();
    if(event.repeat)return;
    if(code==='Space') jump();
    if(code==='KeyV') switchCamera();
    if(code==='KeyC'&&!first){inspect=true;position();}
    if(code==='KeyM')exit();
    if(code==='KeyR')id('restore').click();
    if(code==='KeyQ')game.cyclePower();
    if(/^Digit[1-9]$/.test(code))choose(Number(code.slice(-1))-1);
  });
  addEventListener('keyup',event=>{
    keys.delete(event.code);
    if(event.code==='KeyC'&&inspect){inspect=false;position();}
  });
  addEventListener('blur',release);
  document.addEventListener('visibilitychange',release);
  function tick(delta) {
    if(!active)return false;
    document.body.classList.toggle('inspecting',inspect);
    const turn=keys.has('ArrowRight')-keys.has('ArrowLeft');
    if(turn) heading-=turn*delta*1.68;
    const forward=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'))-axis.y;
    const right=keys.has('KeyD')-keys.has('KeyA')+axis.x;
    const distance=(keys.has('ShiftLeft')||keys.has('ShiftRight')?22:9)*delta/Math.max(1,Math.hypot(forward,right));
    const steps=Math.max(1,Math.ceil(distance/.48));
    const across=(right*Math.cos(heading)-forward*Math.sin(heading))*distance/steps;
    const along=(-forward*Math.cos(heading)-right*Math.sin(heading))*distance/steps;
    const oldX=left,oldZ=depth;
    for(let step=0;step<steps;step++) {
      if(ground(left+across,depth)!==null) left+=across;
      if(ground(left,depth+along)!==null) depth+=along;
    }
    base=THREE.MathUtils.damp(base,ground(left,depth)??base,14,delta);
    if(verticalSpeed||altitude) {
      const rise=verticalSpeed*delta-11*delta*delta;
      verticalSpeed-=22*delta;
      const hit=rise>0&&game.ceiling(left,base+altitude+2.08,depth,rise);
      if(hit) verticalSpeed=0;
      else altitude=Math.max(0,altitude+rise);
      if(!altitude&&verticalSpeed<0)verticalSpeed=0;
    }
    position(delta,Math.hypot(left-oldX,depth-oldZ)/Math.max(.001,delta));
    return true;
  }
  resize();
  return {camera,resize,home,tick,lock,attach(value){
    game=value;choose(0);
  },enable(value){
    active=value;release();game?.enable(value);
    document.body.classList.remove('inspecting');
    if(!value&&locked())document.exitPointerLock();
    if(value)position();
  }};
}
