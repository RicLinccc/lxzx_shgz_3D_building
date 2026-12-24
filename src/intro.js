import { MathUtils } from 'three';
import { cloudTexture } from './weather.js';
import earthUrl from './earth.jpg';

const {smootherstep:smooth,lerp}=MathUtils;
const destination={latitude:27.50202,longitude:120.41961,textureX:.505,textureY:.493};

export function createIntro(reduce,onEnter) {
  const scene=document.getElementById('intro');
  const canvas=document.getElementById('introScene');
  const brush=canvas.getContext('2d');
  const button=document.getElementById('skip');
  const earth=new Image();
  const stars=Array.from({length:650},(_,index)=>({
    left:(index*.618034)%1,top:(index*.414214)%1,size:.3+Math.pow((index*.71689)%1,5)*1.1
  }));
  let start=null,entering=false,clouds;
  const choices=scene.querySelectorAll('[data-school]');
  let school='lingxi';
  function select(value) {
    if(entering) return;
    school=value;
    const shuren=school==='shuren';
    for(const choice of choices) choice.setAttribute('aria-pressed',choice.dataset.school===school);
    scene.querySelector('strong').textContent=shuren?'树人中学':'灵溪中学';
    scene.querySelector('small').textContent=shuren?'SHUREN HIGH SCHOOL':'LINGXI HIGH SCHOOL';
    scene.querySelector('span').textContent=shuren?'浙江苍南':'三禾高中';
    scene.querySelector('.coordinates').textContent=shuren?'≈ 27.50° N   /   120.42° E':
      `${destination.latitude}° N   /   ${destination.longitude}° E`;
  }
  for(const choice of choices) choice.onclick=()=>select(choice.dataset.school);
  select(new URLSearchParams(location.search).get('school')==='shuren'?'shuren':'lingxi');
  function drawSpace(width,height,progress) {
    const stacked=width<=height*1.15;
    const zoom=smooth(progress,0,.72);
    const radius=Math.min(width*(stacked?.355:.245),height*(stacked?.218:.39))*18**zoom;
    const left=width*lerp(stacked?.5:.704,.5,smooth(progress,0,.41));
    const top=height*lerp(stacked?.277:.5,.5,smooth(progress,0,.41));
    const centerX=left-radius*(2*destination.textureX-1);
    const centerY=top-radius*(2*destination.textureY-1);
    const background=brush.createRadialGradient(centerX,centerY,0,centerX,centerY,Math.max(width,height)*.79);
    background.addColorStop(0,'#174672');background.addColorStop(.61,'#08162a');background.addColorStop(1,'#020711');
    brush.fillStyle=background;brush.fillRect(0,0,width,height);
    brush.fillStyle='#ddf2ff';
    for(const star of stars) {
      brush.globalAlpha=.12+star.size*.45;
      brush.beginPath();brush.arc(star.left*width,star.top*height,star.size,0,Math.PI*2);brush.fill();
    }
    brush.globalAlpha=1;
    const halo=brush.createRadialGradient(centerX,centerY,radius*.98,centerX,centerY,radius*1.34);
    halo.addColorStop(0,'#95f1ff');halo.addColorStop(.09,'#3aa6ff6b');halo.addColorStop(.4,'#247cda24');halo.addColorStop(1,'#236bbb00');
    brush.fillStyle=halo;brush.fillRect(0,0,width,height);
    brush.save();
    brush.beginPath();brush.arc(centerX,centerY,radius,0,Math.PI*2);brush.clip();
    if(earth.naturalWidth) brush.drawImage(earth,centerX-radius,centerY-radius,radius*2,radius*2);
    else {brush.fillStyle='#164575';brush.fillRect(0,0,width,height);}
    const shade=brush.createLinearGradient(centerX-radius,centerY-radius,centerX+radius,centerY+radius);
    shade.addColorStop(.24,'#00102700');shade.addColorStop(.55,'#02193733');shade.addColorStop(.85,'#010615eb');
    brush.fillStyle=shade;brush.fillRect(0,0,width,height);
    brush.restore();
    if(progress>=.36) return;
    brush.save();
    brush.globalAlpha=1-smooth(progress,.18,.36);
    brush.strokeStyle='#ffe1a7';brush.fillStyle='#ffe1a7';
    brush.shadowColor='#ffb236';brush.shadowBlur=10;
    brush.beginPath();brush.arc(left,top,4,0,Math.PI*2);brush.fill();
    brush.beginPath();brush.arc(left,top,10,0,Math.PI*2);brush.stroke();
    brush.shadowBlur=0;
    const reach=Math.min(66,width*.08);
    brush.beginPath();brush.moveTo(left+7,top-7);brush.lineTo(left+reach,top-reach);brush.lineTo(left+reach+16,top-reach);brush.stroke();
    brush.font='500 12px Microsoft YaHei, sans-serif';brush.fillStyle='#fff5dc';
    brush.fillText('浙江 · 苍南',left+reach+22,top-reach+4);
    brush.restore();
  }

  function draw(progress) {
    const width=innerWidth,height=innerHeight,scale=Math.min(devicePixelRatio,2);
    if(canvas.width!==Math.round(width*scale)||canvas.height!==Math.round(height*scale)) {
      canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
      brush.setTransform(scale,0,0,scale,0,0);
    }
    brush.clearRect(0,0,width,height);
    if(progress<.56) drawSpace(width,height,progress);
    if(progress<=.25) return;
    brush.fillStyle='#cbdfeb';
    brush.globalAlpha=smooth(progress,.31,.55)*(1-smooth(progress,.57,.82));
    brush.fillRect(0,0,width,height);
    for(const delay of [0,.12,.24]) {
      const phase=(progress-.25-delay)/.5;
      if(phase<=0||phase>=1) continue;
      const size=Math.max(width,height)*5**phase;
      brush.globalAlpha=smooth(phase,0,.35)*(1-smooth(phase,.53,1));
      brush.drawImage(clouds,(width-size*1.6)/2,(height-size)/2+delay*height,size*1.6,size);
    }
    brush.globalAlpha=1;
  }
  function resize() {if(start===null) draw(0);}
  addEventListener('resize',resize);
  earth.onload=earth.onerror=()=>{
    draw(0);
    scene.classList.add('ready');
    button.disabled=false;
  };
  earth.src=earthUrl;
  draw(0);
  function enter() {
    if(button.disabled||entering) return;
    entering=true;
    button.disabled=true;
    for(const choice of choices) choice.disabled=true;
    scene.classList.remove('ready');
    onEnter(school);
  }
  button.onclick=enter;
  function keyboard(event) {
    if(!['Escape','Space','Enter'].includes(event.code))return;
    if(event.target instanceof Element&&event.target.matches('[data-school]')&&
      (event.code==='Space'||event.target.dataset.school!==school))return;
    event.preventDefault();
    enter();
  }
  addEventListener('keydown',keyboard);
  return {
    campusReady(){
      removeEventListener('keydown',keyboard);
      removeEventListener('resize',resize);
      clouds=cloudTexture();
      start=performance.now();
      scene.classList.add('launching');
    },
    tick(time) {
      if(start===null) return 0;
      const progress=reduce.matches?1:MathUtils.clamp((time-start)/5600,0,1);
      if(progress<1) draw(progress);
      else {
        scene.hidden=true;
        canvas.width=canvas.height=0;
        clouds=null;
        earth.removeAttribute('src');
      }
      return smooth(progress,.55,1);
    }
  };
}
