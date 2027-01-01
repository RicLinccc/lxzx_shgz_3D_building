import assert from 'node:assert/strict';
import {synthesize} from '../src/soundBank.js';
import {createSound} from '../src/sound.js';

const looping='jet laser gravity carry wind rain'.split(' ');
const single='equip launch boom hammer grab throw zap frost ice pull bubble pop gust rewind restore crack collapse glass metal stone grit step jump land bump splash'.split(' ');
for(const name of [...looping,...single]){
  const {samples,rate,loop}=synthesize(name);
  assert.equal(loop,looping.includes(name),name);
  assert.ok(samples.length>rate*.04&&samples.every(x=>Number.isFinite(x)&&Math.abs(x)<=1),name);
  assert.ok(samples.some(x=>Math.abs(x)>.05),name);
  if(!loop)assert.ok(Math.abs(samples.at(-1))<.001,name+' tail');
}

const ui={},handlers={},sources=[];
const param=()=>({value:0,setTargetAtTime(value){this.value=value;},cancelScheduledValues(){}});
const node=()=>({connect(output){this.output=output;},disconnect(){}});
globalThis.document={getElementById:k=>ui[k]??={setAttribute(k,v){this[k]=v;}},
  addEventListener(k,f){handlers[k]=f;}};
globalThis.AudioContext=class {
  state='running';
  currentTime=0;
  createDynamicsCompressor(){return {...node(),threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()};}
  createBuffer(n,length){return {getChannelData:()=>new Float32Array(length)};}
  createGain(){return {...node(),gain:param()};}
  createStereoPanner(){return {...node(),pan:param()};}
  createBufferSource(){
    const source={...node(),playbackRate:param(),start(){sources.push(this);},stop(){this.stopped=true;}};
    return source;
  }
};
let saved;
globalThis.localStorage={getItem:()=>saved,setItem:(k,v)=>saved=v};
const mixer=createSound();
mixer.unlock();mixer.enable(true);
mixer.listen({x:0,y:0,z:0},{x:1,y:0,z:0});
const point=x=>({x,y:0,z:0});
mixer.play('launch',point(-4));
mixer.play('launch',point(90));
assert.ok(sources[0].output.output.pan.value<0&&sources[1].output.output.pan.value>0);
assert.ok(sources[0].output.gain.value>sources[1].output.gain.value);
for(let i=0;i<100;i++)mixer.play('stone',point(3));
assert.equal(sources.length,3);
for(let i=0;i<10;i++){mixer.follow('field','wind',point(i));mixer.frame();}
assert.equal(sources.length,4);
assert.ok(!sources[3].stopped);
const normal=sources[0].playbackRate.value;
mixer.setSpeed(.1);
assert.equal(sources[0].playbackRate.value,normal*.1);
assert.equal(sources[3].playbackRate.value,.1);
mixer.setSpeed(16);
assert.equal(sources[3].playbackRate.value,16);
mixer.setSpeed(1);
assert.equal(sources[0].playbackRate.value,normal);
mixer.frame();assert.ok(sources[3].stopped);
ui.volume.value='31';ui.volume.oninput();ui.mute.onclick();
mixer.play('boom');
assert.equal(sources.length,4);assert.ok(sources.every(s=>s.stopped));
const mutedSettings=saved;
ui.mute.onclick();assert.equal(ui.soundValue.textContent,'31%');
for(let i=0;i<80;i++)mixer.play('launch');
assert.equal(sources.filter(s=>!s.stopped).length,24);
mixer.enable(false);assert.ok(sources.every(s=>s.stopped));
saved=mutedSettings;
createSound();
assert.equal(ui.sound['data-muted'],'true');
ui.mute.onclick();assert.equal(ui.soundValue.textContent,'31%');
console.log('32 synthesized effects, stereo, distance, limiting, mute memory and loop cleanup passed.');
