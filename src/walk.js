import { tools,icon } from './toys.js';
import * as THREE from 'three';
import { createMouseLook } from './look.js';

const id=name=>document.getElementById(name);
export function createWalk(canvas,ground,exit,render,sound) {
  const camera=new THREE.PerspectiveCamera(54,1,.08,1800);
  const stick=id('stick'),keys=new Set(),axis=new THREE.Vector2();
  const velocity=new THREE.Vector2(),wish=new THREE.Vector2(),change=new THREE.Vector2();
  const lean=new THREE.Vector2();
  let game,active=false,drag=null,pad=null,heading=0,pitch=.11;
  let left=474,depth=534,base=.51,altitude=0,verticalSpeed=0,blockedMotion=false;
  let flying=false,elevated=false,lastJump=-Infinity,liftOff=0;
  const headroom=2.26;
  let first=false,inspect=false,slot=0,blocked=!canvas.requestPointerLock,lastUnlock=-Infinity;
  const locked=()=>document.pointerLockElement===canvas;
  const mouse=createMouseLook();
  let pending=false,legacyRequest=false;
  function resize() {
    camera.aspect=innerWidth/innerHeight;
    camera.fov=THREE.MathUtils.clamp(62/camera.aspect,54,76);
    camera.updateProjectionMatrix();
  }
  function position(dt=0,speed=0) {
    game?.view(camera,left,base+altitude,depth,heading,pitch,dt,speed,{first,inspect,altitude,lean,flying});
  }
  function resetPad() {
    pad=null;axis.set(0,0);
    stick.firstElementChild.style.transform='';
  }
  function release() {
    game?.release();
    velocity.set(0,0);lean.set(0,0);blockedMotion=false;
    keys.clear();drag=null;resetPad();inspect=false;
    lastJump=-Infinity;liftOff=0;
    if(flying)verticalSpeed=0;
    mouse.reset(performance.now());
  }
  function home(index=0) {
    release();
    ({left,depth,base,heading,pitch}=game.home(index));
    setFlight(false);elevated=false;
    altitude=verticalSpeed=0;blockedMotion=false;
    position();render();
  }
  function switchCamera() {
    if(!active)return;
    mouse.reset(performance.now());
    first=!first;inspect=false;
    id('perspective').textContent=first?'第一人称':'第三人称';
    position();render();
  }
  function setFlight(enabled){
    flying=enabled;
    document.body.classList.toggle('flying',enabled);
    id('jump').setAttribute('aria-label',enabled?'上升，双击退出飞行':'跳跃，双击飞行');
    id('flightMode').hidden=!enabled;
    id('jumpHelp').textContent=enabled?'上升':'跳跃';
    id('flightHelp').textContent=enabled?'退出飞行':'飞行';
    verticalSpeed=0;
    liftOff=enabled ? .22 : 0;
    if(enabled)elevated=true;
  }
  function jump(now) {
    if(!active)return;
    if(now>=lastJump&&now-lastJump<=320){
      lastJump=-Infinity;
      setFlight(!flying);
      return;
    }
    lastJump=now;
    if(!flying&&altitude===0&&verticalSpeed===0){
      verticalSpeed=9.3;sound?.play('jump');
    }
  }
  function fire() {
    if(!active||inspect)return;
    // Aim with the latest mouse events even when the click precedes the next frame.
    mouse.consume(1/60,(dx,dy)=>{look(dx,dy);position();});
    game.fire(camera);
  }
  function choose(index) {
    game?.release();
    slot=(index+tools.length)%tools.length;
    Array.from(id('hotbar').querySelectorAll('button')).forEach((button,i)=>button.setAttribute('aria-pressed',i===slot));
    const [name,hint,color]=tools[slot];
    id('toolName').textContent=name;
    id('toolHint').textContent=hint;
    id('fire').title=name+' · '+hint;
    id('fire').setAttribute('aria-label',name);
    id('fire').innerHTML=slot?icon(slot):rocketIcon;
    id('fire').classList.toggle('toy',slot>0);
    id('power').hidden=slot!==0;
    id('hotbar').style.setProperty('--accent',color);
    game?.equip(slot);
  }
  const rocketIcon=id('fire').innerHTML;
  for(let i=0;i<tools.length;i++) {
    const button=document.createElement('button');
    button.title=tools[i][0]+' ('+(i+1)+')';
    button.setAttribute('aria-label',button.title);
    button.innerHTML='<span>'+(i+1)+'</span>';
    if(i)button.insertAdjacentHTML('beforeend',icon(i));
    else button.append(id('launcherIcon').content.cloneNode(true));
    button.onclick=()=>choose(i);
    id('hotbar').append(button);
  }
  choose(0);
  id('perspective').onclick=switchCamera;
  for(const name of ['jump','descend']){
    const button=id(name);
    button.onpointerdown=e=>{
      e.preventDefault();button.setPointerCapture(e.pointerId);keys.add(name);
      if(name==='jump')jump(e.timeStamp??performance.now());
    };
    button.onlostpointercapture=()=>keys.delete(name);
  }
  const trigger=id('fire');
  trigger.onpointerdown=e=>{
    if(e.button!==0)return;
    trigger.setPointerCapture(e.pointerId);fire();
  };
  trigger.onlostpointercapture=()=>game?.release();
  trigger.onclick=e=>{if(!e.detail){fire();game?.release();}};
  addEventListener('pointerup',e=>{
    if(e.button===0&&e.pointerType==='mouse')game?.release();
  });
  addEventListener('pointercancel',()=>game?.release());
  function hint() {
    document.body.classList.toggle('mouse-locked',locked());
    id('mouseHint').textContent=locked()?'Esc  释放鼠标':blocked?'拖动瞄准 · 点击发射':'点击画面锁定鼠标';
  }
  function failed() {
    if(locked())return;
    pending=false;
    if(performance.now()-lastUnlock<1600){hint();return;}
    blocked=true;hint();
  }
  function lock(raw=true) {
    if(locked()||pending||!canvas.requestPointerLock)return;
    pending=true;
    // Request raw deltas on supported systems. Some embedded browsers only
    // support ordinary pointer lock, or signal failure exclusively via an event.
    function reject(error) {
      pending=false;
      if(raw&&['NotSupportedError','TypeError'].includes(error.name)) lock(false);
      else failed();
    }
    try {
      const request=raw?canvas.requestPointerLock({unadjustedMovement:true}):canvas.requestPointerLock();
      legacyRequest=!request;
      request?.catch(reject);
    } catch(error){reject(error);}
  }
  document.addEventListener('pointerlockerror',()=>{if(legacyRequest&&pending)failed();});
  document.addEventListener('pointerlockchange',()=>{
    pending=false;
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
  }
  document.addEventListener('mousemove',event=>{
    if(!active||!locked()||inspect||document.hidden||!document.hasFocus())return;
    mouse.move(event.movementX,event.movementY,event.timeStamp);
  });
  canvas.addEventListener('pointerdown',event=>{
    if(!active||drag||event.button!==0) return;
    if(locked()){fire();return;}
    if(event.pointerType==='mouse'&&!blocked){lock();return;}
    canvas.setPointerCapture(event.pointerId);
    const firing=slot===3&&event.pointerType==='mouse';
    if(firing)fire();
    drag={id:event.pointerId,left:event.clientX,top:event.clientY,distance:0,firing};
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
    if(!drag.firing&&drag.distance<6){fire();game.release();}
    drag=null;
  });
  canvas.addEventListener('lostpointercapture',event=>{
    if(drag?.id!==event.pointerId)return;
    if(drag.firing)game.release();
    drag=null;
  });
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
    if(code==='Space'){keys.add(code);jump(event.timeStamp??performance.now());}
    if(code==='KeyV') switchCamera();
    if(code==='KeyC'&&!first){game.release();inspect=true;position();}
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
  addEventListener('focus',release);
  document.addEventListener('visibilitychange',release);
  function spaceAt(x,z,y){
    const terrain=ground.airFloor?ground.airFloor(x,z):ground(x,z);
    if(terrain===null)return null;
    const room=game.clearance?.(x,z,y,flying ? .08 : .48)??{floor:terrain,roof:Infinity};
    room.floor=Math.max(terrain,room.floor);
    return room;
  }
  function free(x,z){
    if(!elevated&&!ground.stairwell?.(x,z))return !ground.vehicleAt?.(x,z)&&ground(x,z)!==null;
    const y=base+altitude,room=spaceAt(x,z,y);
    return !!room&&room.floor<=y+(flying ? .08 : .48)&&room.roof>=Math.max(y,room.floor)+headroom;
  }
  function moveVertical(dt,down){
    const y=base+altitude;
    const room=spaceAt(left,depth,y);
    if(!room)return;
    const {floor,roof}=room;
    let next=y;
    if(flying){
      const up=keys.has('Space')||keys.has('jump')||liftOff>0;
      liftOff=Math.max(0,liftOff-dt);
      const target=down?-20:up?20:0;
      verticalSpeed=THREE.MathUtils.damp(verticalSpeed,target,target?10:17,dt);
      if(!target&&Math.abs(verticalSpeed)<.04)verticalSpeed=0;
      next+=verticalSpeed*dt;
    }else if(verticalSpeed||y-floor>.48){
      next+=verticalSpeed*dt-11*dt*dt;
      verticalSpeed-=22*dt;
    }else next=floor;
    const limit=Math.min(300,roof-headroom);
    if(next>limit){next=limit;verticalSpeed=0;liftOff=0;}
    if(next<=floor){
      if(verticalSpeed< -3&&!ground.inWater?.(left,depth))sound?.play('land',null,Math.min(1,-verticalSpeed/12));
      next=floor;verticalSpeed=0;
      if(flying&&down)setFlight(false);
    }
    base=floor;altitude=next-floor;
    // Keep floor collision active after landing on a rooftop or upper corridor.
    elevated=flying||altitude>0||ground.stairwell?.(left,depth)||
      Math.abs((ground(left,depth)??-Infinity)-floor)>.48;
  }
  function tick(delta,inputTime=delta) {
    if(!active)return false;
    if(locked())mouse.consume(inputTime,look);
    document.body.classList.toggle('inspecting',inspect);
    const turn=keys.has('ArrowRight')-keys.has('ArrowLeft');
    if(turn) heading-=turn*inputTime*1.68;
    const forward=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'))-axis.y;
    const right=keys.has('KeyD')-keys.has('KeyA')+axis.x;
    const wet=!elevated&&ground.inWater?.(left,depth);
    const down=keys.has('ShiftLeft')||keys.has('ShiftRight')||(flying&&keys.has('descend'));
    const speed=flying?32:(down?22:9)*(wet?.56:1);
    const cos=Math.cos(heading),sin=Math.sin(heading);
    // Keep momentum in world space. Looking around must not rotate the velocity.
    wish.set(right*cos-forward*sin,-forward*cos-right*sin).clampLength(0,1).multiplyScalar(speed);
    const airborne=altitude>0||verticalSpeed>0;
    const driving=wish.lengthSq()>.001;
    const acceleration=flying?(driving?78:108):airborne?(driving?14:1.8):!driving?64:velocity.dot(wish)<0?92:70;
    // Keep airborne substeps shorter than a facade panel, even at full speed.
    const rate=elevated?Math.max(60,Math.max(velocity.length(),wish.length())*4):60;
    const steps=Math.max(1,Math.ceil(delta*rate)),dt=delta/steps;
    const vx=velocity.x,vz=velocity.y;
    const oldX=left,oldZ=depth;
    let contact=false;
    for(let step=0;step<steps;step++) {
      change.subVectors(wish,velocity).clampLength(0,acceleration*dt);
      const dx=(velocity.x+change.x*.5)*dt,dz=(velocity.y+change.y*.5)*dt;
      velocity.add(change);
      if(dx&&!free(left+dx,depth)){
        contact=true;velocity.x=0;
      }else left+=dx;
      if(dz&&!free(left,depth+dz)){
        contact=true;velocity.y=0;
      }else depth+=dz;
      if(elevated||ground.stairwell?.(left,depth))moveVertical(dt,down);
    }
    const moved=Math.hypot(left-oldX,depth-oldZ);
    if(contact&&!blockedMotion&&Math.hypot(vx,vz)>3)sound?.play('bump',null,.48);
    blockedMotion=contact;
    const tilt=1/Math.max(.01,delta)/78;
    const ax=(velocity.x-vx)*tilt,az=(velocity.y-vz)*tilt;
    lean.lerp(change.set(ax*cos-az*sin,-ax*sin-az*cos).clampLength(0,1),1-Math.exp(-delta*12));
    if(elevated){
      position(delta,moved/Math.max(.001,delta));
      return true;
    }
    const surface=ground(left,depth)??base;
    const inWater=ground.inWater?.(left,depth);
    if(inWater&&base>surface){
      // The bridge can give way even while standing still. Preserve world height
      // and let gravity carry the player down to the wading level.
      altitude+=base-surface;
      base=surface;
    }else if(surface-base>2&&base<0){
      altitude=Math.max(0,base+altitude-surface);
      base=surface;
      if(!altitude)verticalSpeed=0;
    }else if(base!==surface)base=THREE.MathUtils.damp(base,surface,14,delta);
    if(verticalSpeed||altitude) {
      const rise=verticalSpeed*delta-11*delta*delta;
      verticalSpeed-=22*delta;
      const hit=rise>0&&game.ceiling(left,base+altitude+2.08,depth,rise);
      if(hit){verticalSpeed=0;sound?.play('bump',hit,.55);}
      else altitude=Math.max(0,altitude+rise);
      if(!altitude&&verticalSpeed<0){
        if(!inWater)sound?.play('land',null,Math.min(1,-verticalSpeed/9));
        verticalSpeed=0;
      }
    }
    position(delta,moved/Math.max(.001,delta));
    return true;
  }
  resize();
  return {camera,resize,home,tick,lock,get pedestrian(){return active?{x:left,z:depth}:null;},
    get flying(){return flying;},get height(){return base+altitude;},attach(value){
    game=value;choose(0);
  },enable(value){
    active=value;release();game?.enable(value);
    document.body.classList.remove('inspecting');
    if(!value){setFlight(false);if(locked())document.exitPointerLock();}
    if(value)position();
  }};
}
