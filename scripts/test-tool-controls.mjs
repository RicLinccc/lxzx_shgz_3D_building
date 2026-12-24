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
const ground=()=>.65;
const walk=createWalk(canvas,ground,()=>{},()=>{});
const game=await createGame(new T.Group(),{batches:[],panels:[]},ground,[[0,0,0,-.45]]);
walk.attach(game);walk.home();walk.enable(true);
const select=n=>win.emit('keydown',{code:'Digit'+n,target:canvas});
const advance=()=>{for(let i=0;i<30;i++){game.tick(1/60);walk.tick(1/60);}};
const cooling=()=>id('hotbar').children[3].style['--cool']>0;
const mouse={pointerType:'mouse',pointerId:1,button:0,clientX:10,clientY:10};
select(4);
assert.equal(id('toolName').textContent,'激光枪');
assert.ok(id('power').hidden);
canvas.emit('pointerdown',mouse);advance();assert.ok(cooling());
canvas.emit('pointerup',mouse);win.emit('pointerup',mouse);advance();assert.ok(!cooling());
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
console.log('Laser hold, release, pointer lock, touch, wheel, slot changes and blur passed.');
