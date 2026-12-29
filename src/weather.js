import * as THREE from 'three';

const climates={
  clear:  {cover:0,   direct:1,   ambient:1,   density:.00165, near:310,  far:1850, haze:0xd5edf4},
  cloudy: {cover:.48, direct:.59, ambient:1.1, density:.0026,  near:40,   far:1500, haze:0xbad0df},
  rain:   {cover:.94, direct:.11, ambient:.83, density:.005,   near:-320, far:1270, haze:0x889fb2},
  fog:    {cover:.96, direct:.08, ambient:1.1, density:.011,   near:-630, far:1040, haze:0xd0dde1},
  snow:   {cover:.84, direct:.28, ambient:1.1, density:.0042,  near:-275, far:1150, haze:0xc1d4e5}
};

export function cloudTexture() {
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=256;
  const brush=canvas.getContext('2d');
  const pixels=brush.createImageData(canvas.width,canvas.height);
  const noise=new Float32Array(canvas.width*canvas.height);
  let seed=7423;
  for(let cells=8;cells<=256;cells*=2) {
    const values=Float32Array.from({length:cells*cells},()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296-.5;
    });
    const sample=(col,row)=>values[(row%cells)*cells+col%cells];
    const weight=(8/cells)**.7;
    for(let index=0;index<noise.length;index++) {
      const horizontal=index%512*cells/512,vertical=Math.floor(index/512)*cells/256;
      const col=Math.floor(horizontal),row=Math.floor(vertical);
      const mix=THREE.MathUtils.smoothstep(horizontal-col,0,1);
      const blend=line=>THREE.MathUtils.lerp(sample(col,line),sample(col+1,line),mix);
      noise[index]+=weight*THREE.MathUtils.lerp(blend(row),blend(row+1),THREE.MathUtils.smoothstep(vertical-row,0,1));
    }
  }
  for(let index=0;index<noise.length;index++) {
    pixels.data.fill(255,index*4,index*4+3);
    pixels.data[index*4+3]=255*THREE.MathUtils.smoothstep(noise[index],-.17,.51);
  }
  brush.putImageData(pixels,0,0);
  return canvas;
}

export function createWeather(mist,aerialMist,orbitRadius,refresh) {
  const layer=document.getElementById('atmosphere');
  const buttons=document.querySelectorAll('[data-weather]');
  const brush=layer.getContext('2d');
  let name='clear',clouds,daylight=1,previous=-1,dirty=true;
  for(const button of buttons) button.onclick=()=>{
    name=button.dataset.weather;
    for(const option of buttons) option.setAttribute('aria-pressed',option===button);
    document.getElementById('walkWeather').textContent=button.textContent;
    refresh();
  };
  function apply(day) {
    daylight=day;
    const climate=climates[name];
    mist.density=climate.density;
    mist.color.lerp(new THREE.Color(0x22344a).lerp(new THREE.Color(climate.haze),day),climate.cover);
    aerialMist.near=orbitRadius+climate.near;
    aerialMist.far=orbitRadius+climate.far;
    layer.hidden=name==='clear';
    if(!layer.hidden) clouds??=cloudTexture();
    dirty=true;
    return climate;
  }
  function sky(brush,view) {
    if(name==='clear') return;
    const width=Math.max(innerWidth,innerHeight*1.7);
    const offset=(view?.rotation.y??0)*width/Math.PI;
    const start=offset-Math.ceil(offset/width)*width;
    const top=(view?.rotation.x??0)*innerHeight*.45-innerHeight*.6;
    brush.globalAlpha=climates[name].cover*(name==='cloudy'?.38:.94);
    brush.fillStyle='#'+mist.color.getHexString();
    brush.fillRect(0,0,innerWidth,innerHeight);
    brush.globalAlpha=(name==='cloudy'?.8:.22)*(.08+.92*daylight);
    for(let left=start;left<innerWidth;left+=width) brush.drawImage(clouds,left,top,width,innerHeight*2.2);
    brush.globalAlpha=1;
  }
  const particles=Array.from({length:1200},(_,index)=>({
    left:index*.618034%1,top:index*.7548777%1,size:.38+.62*(index*.414214%1)
  }));
  function draw(time,walking,still) {
    if(layer.hidden) return;
    const snow=name==='snow',falling=snow||name==='rain';
    if(!dirty&&(still||!falling||time-previous<32)) return;
    previous=time;dirty=false;
    const width=innerWidth,height=innerHeight;
    if(layer.width!==width||layer.height!==height) {layer.width=width;layer.height=height;}
    brush.clearRect(0,0,width,height);
    if(!walking) {
      brush.globalAlpha=(name==='cloudy'?.16:.075)*(.25+.75*daylight);
      brush.drawImage(clouds,0,0,width,height);
    }
    if(!falling) return;
    const seconds=still?0:time/1000;
    const count=Math.min(particles.length,Math.ceil(width*height/(snow?2100:1350)));
    brush.strokeStyle='#d9efff';brush.fillStyle='#f7fcff';
    for(let index=0;index<count;index++) {
      const particle=particles[index],size=particle.size;
      const fall=seconds*size*(snow?64:760);
      const wind=snow?Math.sin(seconds*1.2+index)*17+fall*.3:fall*.22;
      const left=(particle.left*(width+48)+wind+width+48)%(width+48)-24;
      const top=(particle.top*(height+48)+fall)%(height+48)-24;
      brush.globalAlpha=size*(snow?.93:.53);
      brush.beginPath();
      if(snow) {
        brush.arc(left,top,size*(walking?3.3:2.25),0,Math.PI*2);brush.fill();
      } else {
        const length=size*(walking?24:15);
        brush.lineWidth=.45+size;brush.moveTo(left,top);brush.lineTo(left+length*.22,top+length);brush.stroke();
      }
    }
    brush.globalAlpha=1;
  }
  return {apply,sky,draw,get name(){return name;},invalidate(){dirty=true;}};
}
