import * as T from 'three';
import { fracture } from './fracture.js';
import { toddler } from './toddler.js';
import { effects } from './blast.js';

const V=T.Vector3, id=k=>document.getElementById(k);
// Positions in the original campus map, indexed like the overview bookmarks.
const lingxiSpawns=[
  [474,524,0,.23],[704,335,0,.28],[204,380,Math.PI/2,.21],
  [474,398,-Math.PI/2,.04],[907,248,Math.PI/2,.046],[474,524,0,.21],
  [728,451,0,.23],[812,379,0,.035],[969,302,-Math.PI/2,.1],
  [75,436,2.36,.08],[460,367,0,.25],[700,261,Math.PI,.23],
  [694,331,0,.28],[133,388,0,.21],[348,332,0,.27],
  [912,304,Math.PI/2,.012],[676,415,Math.PI/2,0],[464,398,Math.PI/2,.12],
  [250,450,0,.17],[475,382,-Math.PI/2,0],[536,330,-.64,.12]
];
export async function createGame(campus,damage,ground,spawns=lingxiSpawns) {
  const physics=await fracture(campus,damage);
  const player=toddler(),fx=effects(campus);
  campus.add(player.root);
  const local=new V(),forward=new V(),right=new V();
  let boom=1,previousView='';
  const shots=[],spares=[fx.rocket];
  let power=1,kick=0,delay=0,active=false,shake=0,firstPerson=false;
  const controls=[...document.querySelectorAll('#power button')];
  function select(i) {
    power=i;
    controls.forEach((el,j)=>el.setAttribute('aria-pressed',j===power));
  }
  controls.forEach((el,i)=>el.onclick=()=>select(i));
  function home(index) {
    previousView='';
    const [x,z,yaw,pitch]=spawns[index]??spawns[0];
    for(let r=0;r<=25;r++) for(let i=0;i<16;i++){
      const left=x+r*Math.cos(i*Math.PI/8),depth=z+r*Math.sin(i*Math.PI/8);
      const h=ground(left,depth);
      if(h!==null) return {left,depth,base:h,heading:yaw,pitch};
    }
    const [left,depth,heading]=spawns[0];
    return {left,depth,base:ground(left,depth)??.8,heading,pitch:.21};
  }
  function view(camera,x,h,z,yaw,pitch,dt,speed,state) {
    firstPerson=state.first;
    const width=Math.min(1,camera.aspect/.94);
    const distance=5.83+(1-width)*.39;
    const lift=2.1;
    player.root.position.set(x,h,z);player.root.rotation.y=yaw;
    player.pose(dt,speed,pitch,kick,state);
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
      local.y=Math.max(h+.44,local.y-state.altitude*.35);
    }
    const viewMode=state.first?'first':state.inspect?'inspect':'shoulder';
    if(!state.first){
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
  }
  function fire(camera) {
    if(!active||delay>0) return;
    const rocket=spares.pop()??fx.rocket.clone();
    campus.add(rocket);
    const dir=camera.getWorldDirection(new V());
    const far=local.clone().addScaledVector(dir,550);
    const target=physics.trace(local,far)??far;
    if(firstPerson)rocket.position.set(.24,-.23,-1.12).applyQuaternion(camera.quaternion).add(local);
    else player.muzzle.getWorldPosition(rocket.position).sub(campus.position);
    const wall=physics.trace(firstPerson?local:player.root.position.clone().add(new V(0,1.46,0)),rocket.position);
    if(wall) rocket.position.copy(wall).lerp(player.root.position,.002);
    const velocity=(wall??target).clone().sub(rocket.position).normalize().multiplyScalar(96);
    rocket.quaternion.setFromUnitVectors(new V(0,0,-1),velocity.clone().normalize());
    shots.push({rocket,velocity,charge:power,flight:0});
    rocket.visible=true;kick=1;delay=.85;
    fx.puff(rocket.position,new V(),1.9,.18,true);
    id('fire').disabled=true;
  }
  function tick(dt) {
    const busy=physics.tick(dt);
    if(!active&&!busy) return false;
    kick*=Math.exp(-dt*11);shake*=Math.exp(-dt*10);
    if(kick<.0001) kick=0;
    if(shake<.0001) shake=0;
    delay=Math.max(0,delay-dt);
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
        fx.explode(hit,radius);
        shake=Math.min(.045,.19*radius/(6+local.distanceTo(hit)));
      }
      if(hit||shots[i].flight>5.8) {
        rocket.visible=false;
        spares.push(rocket);shots.splice(i,1);
      }
    }
    fx.tick(dt);
    id('fire').disabled=delay>0;
    return true;
  }
  function clearShots() {
    for(const {rocket} of shots){rocket.visible=false;spares.push(rocket);}
    shots.length=0;
    fx.reset();kick=shake=delay=0;id('fire').disabled=false;
  }
  function reset() {physics.reset();clearShots();}
  function ceiling(x,y,z,dy) {
    return physics.trace(new V(x,y,z),new V(x,y+dy+.035,z),true);
  }
  return {home,view,fire,tick,reset,ceiling,drawHands:player.drawHands,equip:player.equip,
    cyclePower(){select((power+1)%3);},enable(v){
    active=v;player.root.visible=v;
    if(!v) clearShots();
  }};
}
