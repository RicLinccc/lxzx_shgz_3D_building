import {synthesize} from './soundBank.js';

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const intervals={stone:.105,metal:.14,glass:.18,grit:.16,crack:.15,collapse:.62,ice:.14,pop:.07,bump:.35,splash:.09};
const key='campus.sound.v1';

// All positions are in campus-local units, just like the physics bodies.
export function createSound() {
  const id=k=>document.getElementById(k);
  const button=id('sound'),panel=id('soundPanel'),slider=id('volume'),mute=id('mute');
  const Context=globalThis.AudioContext??globalThis.webkitAudioContext;
  const bank=new Map(),voices=new Set(),loops=new Map(),last=new Map();
  let ctx,input,master,active=false,volume=65,muted=false,listener,right,speed=1;
  try {
    const data=JSON.parse(localStorage.getItem(key));
    if(Number.isFinite(data?.volume))volume=clamp(data.volume,1,100);
    muted=data?.muted===true;
  } catch {} // Some browsers disallow storage for file URLs.
  function level(){return active&&!document.hidden&&!muted?volume/100:0;}
  function unlock(){
    if(!Context||muted||document.hidden)return;
    try {
      if(!ctx){
        ctx=new Context({latencyHint:'interactive'});
        const compressor=ctx.createDynamicsCompressor();
        compressor.threshold.value=-14;compressor.knee.value=9;
        compressor.ratio.value=7;compressor.attack.value=.003;compressor.release.value=.18;
        master=ctx.createGain();master.gain.value=level();
        compressor.connect(master);master.connect(ctx.destination);
        // Keep the limiter ahead of the volume fader.
        input=compressor;
      }
      if(ctx.state!=='running')ctx.resume().catch(()=>{});
    } catch {button.hidden=true;}
  }
  function updateMaster(){
    if(!master)return;
    master.gain.setTargetAtTime(level(),ctx.currentTime,.009);
  }
  function sample(name){
    if(!bank.has(name)){
      const {samples,rate,loop}=synthesize(name);
      const buffer=ctx.createBuffer(1,samples.length,rate);
      buffer.getChannelData(0).set(samples);
      bank.set(name,{buffer,loop});
    }
    return bank.get(name);
  }
  function locate(v,point,amount,initial){
    let pan=0,level=amount;
    if(point&&listener){
      const dx=point.x-listener.x,dy=point.y-listener.y,dz=point.z-listener.z;
      const d=Math.hypot(dx,dy,dz);
      level/=1+Math.max(0,d-7)/45;
      pan=.83*(dx*right.x+dy*right.y+dz*right.z)/Math.max(d,1);
    }
    const t=ctx.currentTime;
    if(initial){
      v.gain.gain.value=v.source.loop?0:level;
      if(v.pan)v.pan.pan.value=pan;
    }else if(v.pan&&Math.abs(pan-v.pan.pan.value)>.005)v.pan.pan.setTargetAtTime(pan,t,.03);
    if(v.source.loop&&(initial||Math.abs(v.target-level)>.002)){
      v.target=level;
      v.gain.gain.setTargetAtTime(level,t,.028);
    }
  }
  function stop(v){
    if(!voices.delete(v))return;
    const t=ctx.currentTime;
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setTargetAtTime(0,t,.009);
    v.source.stop(t+.048);
  }
  function play(name,point=null,amount=1,pitch=1){
    if(!master||!level()||ctx.state!=='running')return;
    const now=ctx.currentTime;
    if(intervals[name]&&now-(last.get(name)??-Infinity)<intervals[name])return;
    // Reserve headroom for the player even when hundreds of pieces land at once.
    if(voices.size>=16&&intervals[name])return;
    if(voices.size>=24){
      const oldest=Array.from(voices).find(v=>!v.source.loop);
      if(!oldest)return;
      stop(oldest);
    }
    const {buffer,loop}=sample(name);
    if(intervals[name])last.set(name,now);
    const source=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner?.();
    source.buffer=buffer;source.loop=loop;
    const rate=pitch*(loop?1:.94+.12*Math.random());
    source.playbackRate.value=rate*speed;
    source.connect(gain);
    if(pan){gain.connect(pan);pan.connect(input);}else gain.connect(input);
    const v={source,gain,pan,rate};
    locate(v,point,amount,true);
    voices.add(v);
    source.onended=()=>{
      voices.delete(v);source.disconnect();gain.disconnect();pan?.disconnect();
    };
    source.start();
    return v;
  }
  function follow(key,name,point,amount=1){
    if(!level()||!master)return;
    let v=loops.get(key);
    if(!v){
      v=play(name,point,amount);
      if(!v)return;
      loops.set(key,v);
    }else locate(v,point,amount,false);
    v.live=true;
  }
  function stopLoop(key){
    const v=loops.get(key);
    if(v){stop(v);loops.delete(key);}
  }
  function frame(){
    for(const [key,v] of loops){
      if(!v.live)stopLoop(key);
      else v.live=false;
    }
  }
  function clear(){
    for(const v of voices)stop(v);
    loops.clear();last.clear();
  }
  function show(open){
    panel.hidden=!open;
    button.setAttribute('aria-expanded',String(open));
  }
  function refresh(){
    slider.value=muted?0:volume;
    id('soundValue').textContent=slider.value+'%';
    mute.textContent=muted?'开启':'静音';
    button.setAttribute('data-muted',String(muted));
    button.title=muted?'音效已静音 · N 开启':'音效 '+volume+'% · N 静音';
    button.setAttribute('aria-label',button.title);
    updateMaster();
    if(muted)clear();
  }
  function save(){
    refresh();
    try{localStorage.setItem(key,JSON.stringify({volume,muted}));}catch{}
    if(!muted)unlock();
  }
  function toggle(){
    muted=!muted;save();
    if(!muted)play('equip',null,.54);
  }
  button.hidden=!Context;
  button.onclick=()=>{
    if(panel.hidden){
      document.body.classList.remove('show-time');
      id('walkTime').setAttribute('aria-expanded','false');
    }
    show(panel.hidden);
  };
  mute.onclick=toggle;
  slider.oninput=()=>{
    muted=Number(slider.value)===0;
    if(!muted)volume=Number(slider.value);
    save();
  };
  slider.onchange=()=>play('equip',null,.54);
  document.addEventListener('pointerdown',e=>{
    if(!active)return;
    if(!panel.hidden&&!panel.contains(e.target)&&!button.contains(e.target))show(false);
    if(ctx?.state!=='running')unlock();
  },true);
  document.addEventListener('keydown',e=>{
    if(!active||button.hidden||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
    if(e.code==='Escape'&&!panel.hidden){
      show(false);button.focus();e.stopPropagation();return;
    }
    if(e.code==='KeyN'&&!e.repeat)toggle();
    else if(ctx?.state!=='running'&&!e.repeat)unlock();
  });
  document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement)show(false);});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)clear();
    updateMaster();
  });
  refresh();
  return {unlock,play,follow,frame,stopLoop,clear,
    setSpeed(value){
      speed=value;
      for(const v of voices)v.source.playbackRate.setTargetAtTime(v.rate*speed,ctx.currentTime,.012);
    },
    listen(position,axis){listener=position;right=axis;},
    enable(value){
      active=value;updateMaster();
      if(!active){show(false);clear();}
    }
  };
}
