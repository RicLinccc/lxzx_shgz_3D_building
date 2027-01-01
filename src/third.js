import { tools } from './toys.js';
import { toyEffects } from './toyEffects.js';
import * as T from 'three';
import { fracture } from './fracture.js';
import { toddler } from './toddler.js';
import { effects } from './blast.js';

const V=T.Vector3, id=k=>document.getElementById(k);
// Positions in the original campus map, indexed like the overview bookmarks.
const lingxiSpawns=[
  [474,524,0,.23],[704,335,0,.28],[211,380,Math.PI/2,.21],
  [474,398,-Math.PI/2,.04],[907,248,Math.PI/2,.046],[474,524,0,.21],
  [728,451,0,.23],[812,379,0,.035],[969,302,-Math.PI/2,.1],
  [75,436,2.36,.08],[460,367,0,.25],[700,261,Math.PI,.23],
  [692,331,0,.24],[133,388,0,.21],[348,332,0,.27],
  [912,304,Math.PI/2,.012],[676,415,Math.PI/2,0],[464,398,Math.PI/2,.12],
  [250,450,0,.17],[475,382,-Math.PI/2,0],[536,330,-.64,.12],
  [290,135,-Math.PI/2,.07],[392,319,0,.14],[211,388,Math.PI/2,.10],
  [676,437,1.12,.22]
];
export async function createGame(campus,damage,ground,spawns=lingxiSpawns,sound,weather) {
  const physics=await fracture(campus,damage,(point,size)=>{
    if(!active)return;
    for(let i=0;i<6;i++){
      const angle=i*Math.PI/3+Math.random()*.4;
      const drift=new V(Math.sin(angle),.2+Math.random()*.45,Math.cos(angle));
      fx.puff(point,drift.multiplyScalar(size),size*(.7+Math.random()*.65),1.2+Math.random());
    }
    shake=Math.max(shake,Math.min(.013,.045*size/(12+local.distanceTo(point))));
  },sound?.play);
  const player=toddler(),fx=effects(campus);
  campus.add(player.root);
  const local=new V(),forward=new V(),right=new V(),listenerRight=new V();
  let boom=1,previousView='',wading=false;
  const shots=[],spares=[fx.rocket];
  const {actions}=physics;
  const visuals=toyEffects(campus,actions);
  const timers=tools.map(()=>0);
  const slots=[...document.querySelectorAll('#hotbar button')];
  let power=1,kick=0,active=false,shake=0,firstPerson=false;
  let slot=0,laser=null,feedback=0,viewCamera;
  function release(){laser=null;sound?.stopLoop('laser');}
  function equip(i) {
    release();
    if(i!==slot){
      actions.drop();sound?.stopLoop('carry');kick=0;
      if(active)sound?.play('equip',null,.65);
    }
    slot=i;feedback=0;
    player.equip(i);
    id('fire').disabled=slot!==3&&timers[slot]>0;
  }
  function hint(text) {
    id('toolHint').textContent=text;
    feedback=1.35;
  }
  const controls=[...document.querySelectorAll('#power button')];
  function select(i) {
    if(power!==i)sound?.play('equip',null,.55,.86+i*.14);
    power=i;
    controls.forEach((el,j)=>el.setAttribute('aria-pressed',j===power));
  }
  controls.forEach((el,i)=>el.onclick=()=>select(i));
  function home(index) {
    release();actions.drop();sound?.stopLoop('carry');
    previousView='';wading=false;
    const [x,z,yaw,pitch]=spawns[index]??spawns[0];
    for(let r=0;r<=25;r++) for(let i=0;i<16;i++){
      const left=x+r*Math.cos(i*Math.PI/8),depth=z+r*Math.sin(i*Math.PI/8);
      const h=ground(left,depth);
      if(h!==null&&!ground.vehicleAt?.(left,depth))return {left,depth,base:h,heading:yaw,pitch};
    }
    const [left,depth,heading]=spawns[0];
    return {left,depth,base:ground(left,depth)??.8,heading,pitch:.21};
  }
  function view(camera,x,h,z,yaw,pitch,dt,speed,state) {
    viewCamera=camera;
    firstPerson=state.first;
    const width=Math.min(1,camera.aspect/.94);
    const distance=5.83+(1-width)*.39;
    const lift=2.1;
    player.root.position.set(x,h,z);player.root.rotation.y=yaw;
    const stepped=player.pose(dt,speed,pitch,kick,state);
    const wet=damage.water&&h<damage.water.level&&ground.inWater(x,z);
    if(active&&wet&&(!wading||stepped))physics.waterFx.splash(player.root.position,wading?.53:1.64,true);
    if(active&&!wet&&stepped)sound?.play('step',null,speed>10?.94:.7,speed>10?.91:1);
    wading=wet;
    forward.set(0,0,-1).applyEuler(new T.Euler(pitch,yaw,0,'YXZ'));
    right.set(Math.cos(yaw),0,-Math.sin(yaw));
    const anchor=new V(x,h+lift,z);
    if(state.first) {
      local.set(x,h+1.99,z);
    } else if(state.inspect) {
      anchor.y=h+1.08;
      local.copy(anchor).addScaledVector(right,-2.59).addScaledVector(new V(-Math.sin(yaw),0,-Math.cos(yaw)),2.27);
      local.y+=.24;
    } else {
      local.copy(anchor).addScaledVector(right,1.99*width).addScaledVector(forward,-distance);
      local.y=Math.max(h+.44,local.y-Math.min(2,state.altitude)*.35);
    }
    const viewMode=state.first?'first':state.inspect?'inspect':'shoulder';
    if(!state.first){
      if(wet)local.y=Math.max(local.y,damage.water.level+.45);
      const obstruction=physics.trace(anchor,local,true);
      const available=obstruction?Math.max(0,anchor.distanceTo(obstruction)-.16)/anchor.distanceTo(local):1;
      // Pull in immediately to stay in front of a wall, ease out after clearing its edge.
      if(available<boom||viewMode!==previousView)boom=available;
      else boom=T.MathUtils.damp(boom,available,10,dt);
      local.lerp(anchor,1-boom);
    }
    previousView=viewMode;
    player.root.visible=active&&!state.first&&local.distanceTo(anchor)>1.16;
    camera.position.copy(local).add(campus.position);
    if(state.inspect)camera.lookAt(anchor.add(campus.position));
    else camera.rotation.set(pitch+kick*.028+(Math.random()-.5)*shake,yaw,0,'YXZ');
    sound?.listen(local,listenerRight.set(1,0,0).applyQuaternion(camera.quaternion));
  }
  function muzzle(camera) {
    if(firstPerson)return new V(.24,-.23,-1.12).applyQuaternion(camera.quaternion).add(local);
    return player.muzzle.getWorldPosition(new V()).sub(campus.position);
  }
  function fire(camera) {
    if(!active)return;
    if(slot===3)laser=camera;
    if(timers[slot]>0)return;
    const cue=['launch','hammer',actions.held?'throw':'grab','zap','frost','pull','bubble','gust','rewind'][slot];
    if(cue)sound?.play(cue);
    const dir=camera.getWorldDirection(new V());
    const from=muzzle(camera),color=tools[slot][2];
    const far=local.clone().addScaledVector(dir,slot===0?550:185);
    const wall=physics.trace(firstPerson?local:player.root.position.clone().add(new V(0,1.46,0)),from);
    let target=wall??physics.trace(local,far);
    if(slot===4&&!wall)target=actions.iceTarget(local,dir,target);
    if(slot===8)target=physics.repairTarget(local,dir,target);
    const point=target??local.clone().addScaledVector(dir,28);
    if(slot===1){
      const feet=player.root.position.clone();
      const swing=feet.clone().addScaledVector(new V(dir.x,0,dir.z).normalize(),3.6);
      swing.y=ground(swing.x,swing.z)??feet.y;
      point.copy(target&&target.distanceTo(feet)<6?target:swing);
    }
    if(slot===2&&actions.held) {
      sound?.stopLoop('carry');
      hint(actions.grab(point,dir));
    } else if(slot>0) {
      if(slot!==1)visuals.connect(from,point,color,slot===3?.19:.14);
      if(!target&&[2,3,4,6].includes(slot)){
        if(slot!==3)hint('请瞄准场景内的物体');
      } else switch(slot) {
        case 1:
          physics.blast(point,0,4.15);
          point.y+=.35;
          visuals.pulse(point,color,8,true);shake=.028;break;
        case 2:hint(actions.grab(point,dir));break;
        case 3:
          physics.blast(point,0,1.13);
          fx.puff(point,new V(0,1,0),1.55,.17,true);break;
        case 4:hint(actions.freeze(point));visuals.pulse(point,color,4.8);break;
        case 5:actions.vortex(point,dir,false);break;
        case 6:if(!actions.bubble(point))hint('请瞄准车辆或碎块');break;
        case 7:actions.vortex(point,dir,true);break;
        case 8:actions.rewind(point);break;
      }
    }
    timers[slot]=tools[slot][3];
    kick=slot===3?.12:slot===1?1:.36;
    if(slot!==0)return;
    const rocket=spares.pop()??fx.rocket.clone();
    campus.add(rocket);
    rocket.position.copy(from);
    if(wall)rocket.position.copy(wall).lerp(player.root.position,.002);
    const velocity=(target??far).clone().sub(rocket.position).normalize().multiplyScalar(96);
    rocket.quaternion.setFromUnitVectors(new V(0,0,-1),velocity.clone().normalize());
    shots.push({rocket,velocity,charge:power,flight:0});
    rocket.visible=true;kick=1;
    fx.puff(rocket.position,new V(),1.9,.18,true);
    id('fire').disabled=true;
  }
  function tick(dt,elapsed=dt) {
    const carry=actions.held?local.clone().addScaledVector(forward,firstPerson?10:16):null;
    if(carry)carry.y=Math.max(carry.y,player.root.position.y+3.6);
    const busy=physics.tick(dt,carry);
    visuals.tick(dt);
    if(!active&&!busy) return false;
    kick*=Math.exp(-dt*(slot===1?13:19));shake*=Math.exp(-dt*15);
    if(kick<.0001) kick=0;
    if(shake<.0001) shake=0;
    for(let i=0;i<timers.length;i++)if(timers[i]>0){
      // A slow physics frame should not stretch the trigger interval.
      timers[i]=timers[i]<=elapsed+1e-8?0:timers[i]-elapsed;
      slots[i].style.setProperty('--cool',timers[i]/tools[i][3]);
    }
    if(feedback>0&&(feedback-=dt)<=0)id('toolHint').textContent=tools[slot][1];
    if(laser){
      if(!timers[slot]){
        fire(laser);
        slots[slot].style.setProperty('--cool',1);
      }else{
        const far=local.clone().addScaledVector(laser.getWorldDirection(new V()),185);
        visuals.connect(muzzle(laser),physics.trace(local,far)??far,tools[slot][2],.07);
      }
    }
    if(active&&sound){
      if(laser)sound.follow('laser','laser');
      if(actions.held)sound.follow('carry','carry',actions.held.body.translation());
      for(const f of actions.fields)sound.follow(f,f.wind?'wind':'gravity',f.center,Math.min(1,f.time*3));
      if(weather?.name==='rain')sound.follow('rain','rain',null,.63);
    }
    if(actions.held)visuals.connect(muzzle(viewCamera),
      new V().copy(actions.held.body.translation()),tools[2][2]);
    for(let i=shots.length-1;i>=0;i--) {
      const {rocket,velocity,charge}=shots[i];
      shots[i].flight+=dt;
      const a=rocket.position,b=a.clone().addScaledVector(velocity,dt);
      const hit=physics.trace(a,b);
      const count=Math.ceil(a.distanceTo(hit??b)/.74);
      for(let i=0;i<count;i++)fx.puff(a.clone().lerp(hit??b,i/count),new V(0,.56,0),1.02,.49);
      a.copy(hit??b);
      if(hit) {
        const radius=physics.blast(hit,charge);
        sound?.play('boom',hit,.92+charge*.2,1.12-charge*.12);
        if(!damage.water?.contains(hit.x,hit.z)||Math.abs(hit.y-damage.water.level)>.12)
          fx.explode(hit,radius);
        shake=Math.min(.045,.19*radius/(6+local.distanceTo(hit)));
      }
      if(hit||shots[i].flight>5.8) {
        rocket.visible=false;
        spares.push(rocket);shots.splice(i,1);
      }else sound?.follow(rocket,'jet',a,.82);
    }
    sound?.frame();
    fx.tick(dt);
    id('fire').disabled=slot!==3&&timers[slot]>0;
    return true;
  }
  function clearShots() {
    for(const {rocket} of shots){rocket.visible=false;spares.push(rocket);}
    shots.length=0;
    release();actions.drop();visuals.clear();sound?.clear();
    timers.fill(0);slots.forEach(el=>el.style.removeProperty('--cool'));
    id('toolHint').textContent=tools[slot][1];
    fx.reset();kick=shake=feedback=0;id('fire').disabled=false;
  }
  function reset() {physics.reset();clearShots();if(active)sound?.play('restore');}
  function ceiling(x,y,z,dy) {
    return physics.trace(new V(x,y,z),new V(x,y+dy+.035,z),true);
  }
  return {home,view,fire,tick,reset,ceiling,clearance:physics.clearance,drawHands:player.drawHands,equip,release,
    cyclePower(){if(slot===0)select((power+1)%3);},enable(v){
    active=v;player.root.visible=v;
    if(!v) clearShots();
  }};
}
