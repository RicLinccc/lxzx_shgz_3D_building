import assert from 'node:assert/strict';
import * as T from 'three';
import {createGame} from '../src/third.js';
import {createWalk} from '../src/walk.js';

// Exercise the real input handlers, cooldowns and shots without a GPU.
const brush=new Proxy({}, {get:(o,k)=>o[k]??(()=>brush)});
function element(){
  const listeners={},children=[];
  return {children,style:{setProperty(k,v){this[k]=v;},removeProperty(k){delete this[k];}},
    firstElementChild:{style:{}},classList:{toggle(){},remove(){}},
    getContext:()=>brush,content:{cloneNode(){}},setPointerCapture(){},
    addEventListener(k,f){(listeners[k]??=[]).push(f);},
    emit(k,e){for(const fn of listeners[k]??[])fn(e);},
    querySelectorAll:()=>children,append(child){children.push(child);},
    insertAdjacentHTML(){},setAttribute(k,v){this[k]=v;}};
}
const ui={},id=k=>ui[k]??=element();
const win=element(),canvas=element();
Object.assign(globalThis,{innerWidth:1200,innerHeight:800,matchMedia:()=>({matches:true}),
  addEventListener:win.addEventListener,document:{...element(),body:element(),getElementById:id,
    createElement:element,querySelectorAll:selector=>id(selector.split(' ')[0].slice(1)).children}});
const ground=(x,z)=>z< -6?null:.65;
const played=[],loops=new Set();
const sound={
  play(name){played.push(name);},listen(){},frame(){},clear(){loops.clear();},
  follow(key,name){loops.add(name);},stopLoop(key){loops.delete(key);}
};
const walk=createWalk(canvas,ground,()=>{},()=>{},sound);
const game=await createGame(new T.Group(),{batches:[],panels:[]},ground,[[0,0,0,-.45]],sound);
walk.attach(game);walk.home();walk.enable(true);
const select=n=>win.emit('keydown',{code:'Digit'+n,target:canvas});
const advance=(frames=30)=>{for(let i=0;i<frames;i++){game.tick(1/60);walk.tick(1/60);}};
const cooling=()=>id('hotbar').children[3].style['--cool']>0;
const mouse={pointerType:'mouse',pointerId:1,button:0,clientX:10,clientY:10};
select(4);
assert.equal(id('toolName').textContent,'激光枪');
assert.ok(id('power').hidden);
canvas.emit('pointerdown',mouse);advance();assert.ok(cooling());
assert.ok(loops.has('laser'));
assert.equal(played.filter(k=>k==='zap').length,2);
canvas.emit('pointerup',mouse);win.emit('pointerup',mouse);advance();assert.ok(!cooling());
assert.ok(!loops.has('laser'));
document.pointerLockElement=canvas;
canvas.emit('pointerdown',mouse);advance();assert.ok(cooling());
win.emit('pointerup',mouse);advance();assert.ok(!cooling());
document.pointerLockElement=null;
const touch=()=>id('fire').onpointerdown({...mouse,pointerType:'touch'});
touch();advance();assert.ok(cooling());
id('fire').onlostpointercapture();advance();assert.ok(!cooling());
touch();advance();select(1);advance();assert.ok(!cooling());
assert.equal(id('power').hidden,false);
canvas.emit('wheel',{deltaY:-1,preventDefault(){}});
assert.equal(id('toolName').textContent,'时光回溯枪');
select(4);touch();advance();win.emit('blur');advance();assert.ok(!cooling());
game.reset();
const press=code=>win.emit('keydown',{code,target:canvas,preventDefault(){}});
press('KeyW');advance();assert.ok(played.includes('step'));
advance();played.length=0;advance();assert.deepEqual(played,[]);
win.emit('keyup',{code:'KeyW'});
press('Space');advance();advance();
assert.deepEqual(played,['jump','land']);
walk.home();
for(const [i,name] of ['launch','hammer','grab','zap','frost','pull','bubble','gust','rewind'].entries()){
  select(i+1);played.length=0;
  const tap=()=>{touch();id('fire').onlostpointercapture();};
  tap();advance(29);
  assert.equal(played[0],name);
  const count=played.length;
  tap();assert.equal(played.length,count,name+' fired before 0.5s');
  advance(1);
  if(!i)assert.ok(played.includes('boom'));
  played.length=0;tap();
  assert.ok(played[0]===name||(i===2&&played[0]==='throw'),name+' blocked at 0.5s');
  game.reset();
}
select(1);touch();game.tick(.1,.5);played.length=0;touch();
assert.equal(played[0],'launch');
game.reset();
console.log('All nine 0.5s cooldowns, slow frames, laser hold, release, pointer lock, touch, wheel, slot changes and blur passed.');

const up=code=>win.emit('keyup',{code});
const run=(frames,fps=60)=>{for(let i=0;i<frames;i++)walk.tick(1/fps);};
walk.home();press('KeyD');run(3);
assert.ok(walk.pedestrian.x>0&&walk.pedestrian.x<.2,'accelerates from rest');
run(27);const releaseX=walk.pedestrian.x;up('KeyD');run(30);
const stopped=walk.pedestrian.x;
assert.ok(stopped>releaseX+.5&&stopped<releaseX+.8,'coasts after release');
run(30);assert.equal(walk.pedestrian.x,stopped);
walk.home();press('KeyD');run(15,30);up('KeyD');run(15,30);
assert.ok(Math.abs(walk.pedestrian.x-stopped)<.001,'frame independent');
walk.home();press('KeyD');run(20);up('KeyD');press('KeyA');
const turn=walk.pedestrian.x;run(2);assert.ok(walk.pedestrian.x>turn);
run(16);assert.ok(walk.pedestrian.x<turn);
walk.home();press('KeyD');run(25);press('Space');up('KeyD');
const takeoff=walk.pedestrian.x;run(21);
assert.ok(walk.pedestrian.x>takeoff+2.7,'air carries momentum');
walk.home();run(10);assert.deepEqual(walk.pedestrian,{x:0,z:0});
press('KeyW');press('ShiftLeft');run(30);
assert.ok(walk.pedestrian.z>=-6&&walk.pedestrian.z< -5.8,'sprint stops at wall');
press('KeyD');run(20);
assert.ok(walk.pedestrian.z>=-6&&walk.pedestrian.x>1,'slide along wall');
win.emit('blur');const paused=walk.pedestrian;run(10);
assert.deepEqual(walk.pedestrian,paused);
console.log('Walk acceleration, coasting, reversal, jumping, collision and blur passed.');

// The deck can disappear between frames with no movement input.
let deck=true,feet;
const crossing=()=>deck?.71:-5.86;
crossing.inWater=()=>!deck;
const swimmer=createWalk(element(),crossing,()=>{},()=>{});
swimmer.attach({home:()=>({left:0,depth:0,base:.71,heading:0,pitch:0}),
  view(camera,x,h){feet=h;},enable(){},release(){},equip(){}});
swimmer.home();swimmer.enable(true);deck=false;
swimmer.tick(1/60);assert.ok(feet>.69&&feet<.71,'fall starts under gravity');
for(let i=0;i<60;i++)swimmer.tick(1/60);
assert.ok(Math.abs(feet+5.86)<.001);
deck=true;swimmer.tick(1/60);assert.equal(feet,.71);
console.log('Bridge collapse, wading height and restored footing passed.');
