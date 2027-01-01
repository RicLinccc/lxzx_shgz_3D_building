import * as THREE from 'three';

const interpolate=(start,end,amount)=>new THREE.Color(start).lerp(new THREE.Color(end),amount);
const smooth=THREE.MathUtils.smoothstep;
const clock=minutes=>`${String(Math.floor(minutes/60)).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`;

// A small linear panorama for diffuse skylight and filtered specular reflections.
// Three builds the roughness mip chain once, independent of the clock slider.
function skyLight() {
  const w=256,h=w/2,pixels=new Uint8ClampedArray(w*h*4);
  const ground=new THREE.Color(0x807768),zenith=new THREE.Color(0x659cdb);
  const horizon=new THREE.Color(0xfbf3e2),color=new THREE.Color();
  for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
    const elevation=(y/h-.5)*Math.PI,angle=x/w*2*Math.PI;
    const height=Math.sin(elevation);
    const cloud=.5+.5*Math.sin(angle*6+height*22+Math.sin(angle*13));
    const light=Math.max(0,Math.cos(angle)*Math.cos(elevation-.32))**22;
    color.copy(horizon).lerp(height>0?zenith:ground,
      height>0?Math.sqrt(height)*(1-.22*cloud):Math.min(1,-height*5));
    const i=4*(y*w+x);
    pixels[i]=255*(color.r+.48*light);
    pixels[i+1]=255*(color.g+.37*light);
    pixels[i+2]=255*(color.b+.25*light);
    pixels[i+3]=255;
  }
  const map=new THREE.DataTexture(new Uint8Array(pixels.buffer),w,h);
  map.mapping=THREE.EquirectangularReflectionMapping;
  map.magFilter=map.minFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  return map;
}

function paintSky(canvas,day,twilight,phase,weather,view) {
  const width=innerWidth, height=innerHeight, scale=Math.min(devicePixelRatio,2);
  if(canvas.width!==Math.round(width*scale)||canvas.height!==Math.round(height*scale)) {
    canvas.width=Math.round(width*scale);
    canvas.height=Math.round(height*scale);
  }
  const brush=canvas.getContext('2d');
  brush.setTransform(scale,0,0,scale,0,0);
  const focal=view?height/(2*Math.tan(THREE.MathUtils.degToRad(view.fov/2))):0;
  const direction=new THREE.Vector3();
  const inverse=view?.quaternion.clone().invert();
  function project(azimuth,altitude) {
    direction.set(Math.sin(azimuth)*Math.cos(altitude),Math.sin(altitude),-Math.cos(azimuth)*Math.cos(altitude)).applyQuaternion(inverse);
    if(direction.z>=-.001) return null;
    return [width/2-focal*direction.x/direction.z,height/2+focal*direction.y/direction.z];
  }
  const sky=brush.createLinearGradient(0,0,0,height);
  for(const [stop,night,noon,dusk] of [[0,0x07132d,0x95d2f0,0x797eaf],[.4,0x162c54,0xe2f4fb,0xffb57e],[.74,0x233b5c,0xf3f8f7,0xffd9b9],[1,0x101e36,0xd6e7eb,0xc7adbc]]) {
    sky.addColorStop(stop,'#'+interpolate(night,noon,day).lerp(new THREE.Color(dusk),twilight).getHexString());
  }
  brush.fillStyle=sky;
  brush.fillRect(0,0,width,height);
  function circle(left,top,radius,color) {
    brush.fillStyle=color;
    brush.beginPath();brush.arc(left,top,radius,0,Math.PI*2);brush.fill();
  }
  if(day<1) {
    brush.globalAlpha=(1-day)*(1-twilight);
    for(let index=1;index<width*(view?1.15:.24);index++) {
      const left=(Math.sin(index*19.3)*456.7%1+1)%1;
      const top=(Math.cos(index*3.7)*312.3%1+1)%1;
      const point=view?project(left*2*Math.PI,top*1.5):[left*width,top*height*.91];
      if(point) circle(...point,.36+index%7*.13,index%3?'#b1c9ec':'#fff');
    }
    brush.globalAlpha=1;
  }
  const narrow=width<=760;
  const radius=Math.min(narrow?17:30,height*.043);
  function disk(moon,opacity) {
    if(opacity<=0) return;
    const direction=moon?-1:1;
    const travel=narrow?width*.255:Math.min(width*.185,width/2-298);
    let left=width/2+direction*Math.cos(phase)*travel;
    const peak=narrow?(height<=540?132:169):Math.max(radius+12,height*.065);
    let top=peak+(1-Math.sin(phase)*direction)*(narrow?27:height*.085);
    if(view) {
      const point=project(direction*Math.cos(phase)*.44,.08+direction*Math.sin(phase)*.37);
      if(!point) return;
      [left,top]=point;
    }
    const halo=brush.createRadialGradient(left,top,radius*.8,left,top,radius*5.7);
    halo.addColorStop(0,moon?'#cae8ff80':'#fffccaca');
    halo.addColorStop(.45,moon?'#90bbff25':'#fff1b747');
    halo.addColorStop(1,moon?'#90bbff00':'#fff1b700');
    brush.globalAlpha=opacity;
    circle(left,top,radius*5.7,halo);
    const color=brush.createLinearGradient(left,top-radius,left,top+radius);
    color.addColorStop(0,moon?'#ffffff':'#fffef2');
    color.addColorStop(1,moon?'#abcded':twilight>.3?'#ffb556':'#ffde7a');
    circle(left,top,radius,color);
    if(moon) {
      for(const [horizontal,vertical,size] of [[-.43,-.35,.24],[.34,.39,.18],[-.19,.2,.1],[.55,-.13,.14],[-.35,.53,.09]]) {
        circle(left+horizontal*radius,top+vertical*radius,size*radius,'#7692be45');
      }
    } else {
      brush.strokeStyle='#fffad5bb';brush.lineWidth=1.4;
      brush.beginPath();brush.arc(left,top,radius*1.24,0,Math.PI*2);brush.stroke();
    }
    brush.globalAlpha=1;
  }
  const sunlight=smooth(Math.sin(phase),-.115,.055);
  disk(false,sunlight);
  disk(true,1-sunlight);
  weather.sky(brush,view);
}

export function createDaylight(scene,renderer,setNight,render,mist,weather) {
  const slider=document.getElementById('time');
  const toggle=document.getElementById('cycle');
  const sky=document.getElementById('sky');
  const key=new THREE.DirectionalLight();
  const fill=new THREE.HemisphereLight();
  const lighting={day:1,twilight:0,cover:0};
  // PMREM needs a renderable half-float target. Retain full hemisphere fill
  // on WebGL devices limited to 8-bit colour buffers.
  if(renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float'))
    scene.environment=skyLight();
  key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-635,right:635,top:635,bottom:-635,near:50,far:2050});
  key.shadow.mapSize.setScalar(Math.min(renderer.capabilities.maxTextureSize,innerWidth<750?1024:2048));
  key.shadow.normalBias=.64;
  key.shadow.bias=-.00026;
  scene.add(key,fill,key.target);
  const sunOffset=new THREE.Vector3();
  function follow(point) {
    const span=point?68:635;
    if(point) key.target.position.copy(point);
    else key.target.position.set(0,0,0);
    key.position.copy(sunOffset).add(key.target.position);
    const camera=key.shadow.camera;
    Object.assign(camera,{left:-span,right:span,top:span,bottom:-span});
    camera.updateProjectionMatrix();
    key.shadow.normalBias=point?.052:.64;
    key.shadow.bias=point?-.000025:-.00026;
    renderer.shadowMap.needsUpdate=true;
  }
  let playing=false,cycleTime=0,lastYaw,lastPitch,skyState,followClock=true;
  const realTime=document.getElementById('realTime');
  const beijing=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  function realMinutes() {
    const parts=beijing.formatToParts(new Date());
    return Number(parts.find(part=>part.type==='hour').value)*60+Number(parts.find(part=>part.type==='minute').value);
  }
  function syncRealTime() {
    if(!followClock) return;
    const minutes=realMinutes();
    if(Number(slider.value)!==minutes||!realTime.classList.contains('live')) {
      slider.value=minutes;
      refresh();
    }
  }
  function orient(view) {
    if(lastYaw===view?.rotation.y&&lastPitch===view?.rotation.x) return;
    lastYaw=view?.rotation.y;
    lastPitch=view?.rotation.x;
    paintSky(sky,...skyState,view);
  }
  function refresh() {
    const minutes=Number(slider.value),hour=minutes/60;
    const phase=((hour%24)-6)*Math.PI/12;
    const altitude=Math.sin(phase);
    const day=smooth(altitude,-.27,.22);
    const twilight=1-smooth(Math.abs(altitude),0,.4);
    const night=1-smooth(altitude,-.15,.18);
    const label=hour<5||hour>=22?'深夜':hour<7?'日出':hour<11?'上午':hour<13?'正午':hour<17?'午后':hour<19?'日落':'夜晚';
    document.getElementById('readout').textContent=clock(minutes);
    document.getElementById('walkReadout').textContent=clock(minutes);
    realTime.textContent=followClock?'实时':'手动';
    realTime.classList.toggle('live',followClock);
    realTime.setAttribute('aria-pressed',followClock);
    mist.color.copy(interpolate(0x17294a,0xd5edf4,day).lerp(new THREE.Color(0xffbd96),twilight));
    const climate=weather.apply(day);
    Object.assign(lighting,{day,twilight,cover:climate.cover});
    document.getElementById('period').textContent=label;
    slider.setAttribute('aria-valuetext',`${clock(minutes)} ${label}`);
    document.body.classList.toggle('night',day<.45);
    key.position.set(Math.cos(phase)*(altitude<0?-1:1),Math.max(.14,Math.abs(altitude)),.47).setLength(1050);
    sunOffset.copy(key.position);
    key.position.add(key.target.position);
    key.color.copy(interpolate(0x92bcff,0xfff4de,day).lerp(new THREE.Color(0xff9851),twilight));
    key.intensity=(.52+day*1.77)*(.28+.72*smooth(Math.abs(altitude),0,.42))*smooth(Math.abs(altitude),0,.06);
    fill.color.copy(interpolate(0x8caee9,0xd7e8ff,day)).lerp(new THREE.Color(0xfcb69c),twilight*.62);
    fill.groundColor.copy(interpolate(0x646f98,0xe5d4bd,day));
    key.intensity*=climate.direct;
    fill.color.lerp(mist.color,climate.cover*.42);
    fill.intensity=(.59+1.13*day)*climate.ambient*(scene.environment ? .72 : 1);
    scene.environmentIntensity=(.04+.27*day)*(1-.42*climate.cover);
    scene.environmentRotation.y=Math.atan2(sunOffset.z,-sunOffset.x);
    setNight(night);
    skyState=[day,twilight,phase,weather];
    lastYaw=NaN;
    renderer.shadowMap.needsUpdate=true;
    render();
  }
  function tick(dt) {
    if(!playing)return;
    cycleTime+=dt;
    const steps=Math.floor((cycleTime+1e-9)/.15);
    if(!steps)return;
    cycleTime-=steps*.15;
    let minutes=Number(slider.value);
    for(let i=0;i<steps;i++)minutes=minutes>=1440?0:Math.min(minutes+5,1440);
    slider.value=minutes;
    refresh();
  }
  function cycle(play) {
    playing=play;
    cycleTime=0;
    toggle.setAttribute('aria-pressed',play);
    toggle.title=play?'暂停时间':'播放一天';
    toggle.setAttribute('aria-label',toggle.title);
  }
  toggle.onclick=()=>{followClock=false;cycle(!playing);refresh();};
  slider.oninput=()=>{followClock=false;cycle(false);refresh();};
  for(const preset of document.querySelectorAll('[data-hour]')) preset.onclick=()=>{
    followClock=false;cycle(false);slider.value=Number(preset.dataset.hour)*60;refresh();
  };
  realTime.onclick=()=>{cycle(false);followClock=true;syncRealTime();};
  slider.value=realMinutes();
  function scheduleMinute() {
    setTimeout(()=>{syncRealTime();scheduleMinute();},60000-Date.now()%60000);
  }
  scheduleMinute();
  document.addEventListener('visibilitychange',()=>{if(document.hidden) cycle(false);else syncRealTime();});
  return {refresh,orient,follow,lighting,tick};
}
