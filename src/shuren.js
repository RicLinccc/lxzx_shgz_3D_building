import * as T from 'three';
import { createCampusModel } from './campusModel.js';
import { createTraffic } from './traffic.js';

// 701 × 543 卫星图绕 (350,280) 逆时针转 9° 后读数，建筑和场地共用这一平面。
export const northAngle=Math.PI/20;
export const shurenPlaces=[
  ['校园总览',349,280,14,0,.19,.79,'M3 8 12 3l9 5v9l-9 5-9-5zM3 8l9 5 9-5M12 13v9'],
  ['教学楼',290,385,25,248,-.07,.44,'M2 8 12 3l10 5-10 5zM6 11v6q6 5 12 0v-6M22 8v8'],
  ['内院',268,319,9,186,.26,1.12,'M3 21V4h11v17M14 9h7v12M2 21h20M7 8h3M7 12h3M17 13h1'],
  ['东园',511,296,5,166,.4,.96,'M12 16Q4 15 3 7q7 0 9 9 2-9 9-9-1 8-9 9ZM9 8l3-5 3 5M3 20q2-2 5 0t5 0 5 0 4 0'],
  ['运动场',393,250,3,315,.29,1.05,'M9 3a7 7 0 0 0-7 7v4a7 7 0 0 0 7 7h6a7 7 0 0 0 7-7v-4a7 7 0 0 0-7-7zM9 7h6a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3v-4a3 3 0 0 1 3-3Z'],
  ['校门',292,475,12,108,.02,.38,'M2 21h20M4 21V7h16v14M2 7l10-4 10 4M8 21V11h8v10'],
  ['校名塔楼',292,398,28,95,.12,.24,'',true],
  ['北楼',283,256,24,165,-.38,.68,'M3 21V4h18v17M8 9h8M8 15h8',true],
  ['篮球场',393,253,3,137,-.05,.62,'',true],
  ['东侧楼群',506,181,15,271,.43,.78,'M3 21V4h18v17M8 9h8M8 15h8',true],
  ['林荫道',450,279,6,163,-.91,.57,'',true],
  ['门前广场',292,434,9,124,-.13,.87,'',true],
  ['西侧道路',199,287,14,426,.025,1.04,'',true]
];
const gate=[292,502,0,.21];
const spawns=[
  gate,[292,451,0,.33],[262,354,.04,.23],[515,323,0,.03],
  [393,355,0,.05],gate,[292,440,0,.48],[283,319,0,.27],
  [393,255,0,.035],[499,213,0,.14],[451,325,0,.04],[292,461,0,.24],[193,303,-.28,.095]
];
const boundary=[[101,450],[140,395],[174,319],[194,253],[207,117],[218,84],
  [250,63],[412,37],[493,37],[556,57],[588,86],[604,124],[609,204],
  [601,253],[575,305],[547,342],[485,336],[463,361],[452,405],[461,499],
  [367,517],[128,505],[108,487]];
const red=0xd75840, brick=0xbc4231, ivory=0xf4ebd9, slate=0x414c5a, glass=0x365970;
const paving=0xd6d1c4, grass=0x8db46b, floor=.78, storey=7.8;
const pi=Math.PI;

function panel(model,x,y,z,width,height,paint,flat=false) {
  const canvas=document.createElement('canvas');
  const scale=flat?9:48;
  canvas.width=Math.ceil(width*scale);
  canvas.height=Math.ceil(height*scale);
  const ctx=canvas.getContext('2d');
  ctx.scale(scale,scale);
  paint(ctx);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=8;
  const mesh=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshStandardMaterial({map,alphaTest:.35}));
  if(flat) mesh.rotation.x=-pi/2;
  mesh.position.set(x,y,z);
  mesh.receiveShadow=true;
  model.campus.add(mesh);
  return mesh;
}

function buildings(model) {
  const {put,box,cubes,windows,random,round,steel,bulbs,pools}=model;
  // 正面朝局部 +z。走廊式立面后退窗墙，栏板和立柱保留实际进深。
  function wing(x,z,w,d,floors,bays,style,angle=0,roof=0xe3ded2) {
    const sin=Math.sin(angle),cos=Math.cos(angle);
    const h=floors*storey;
    function part(u,v,y,width,depth,height,color,geometry=cubes) {
      put(geometry,color,x+u*cos+v*sin,y+height/2,z-u*sin+v*cos,width,height,depth,angle);
    }
    const corridor=style==='open'||style==='west'||style==='east';
    const front=style==='open'||style==='west'?3.6:0;
    const back=style==='east'?3.6:0;
    const tone=style==='north'||style==='west'?brick:red;
    part(0,(back-front)/2,floor,w,d-front-back,h,tone);
    part(0,0,floor+h,w+1.1,d+1.1,.57,ivory);
    part(0,0,floor+h+.57,w,d,.35,roof);
    for(const sign of [-1,1]) {
      part(0,sign*(d/2-.24),floor+h+.9,w,.48,.86,ivory);
      part(sign*(w/2-.24),0,floor+h+.9,.48,d,.86,ivory);
      if(!corridor) part(sign*(w/2-.6),0,floor,1.3,d+.4,h,ivory);
      const open=sign>0?front:back;
      const face=sign*(d/2-open);
      const spacing=w/bays;
      for(let f=0;f<floors;f++) {
        const y=floor+f*storey;
        if(open) {
          part(0,sign*(d/2-1.68),y,w,4.1,.47,ivory);
          part(0,sign*d/2,y+.4,w,.54,1.84,tone);
          part(0,sign*d/2,y+2.25,w,.64,.14,ivory);
          part(0,sign*d/2,y+2.79,w,.14,.14,slate);
        } else if(style==='east') part(0,face,y+1.46,w,.48,4.45,ivory);
        for(let i=0;i<bays;i++) {
          const u=(i+.5)*spacing-w/2;
          const narrow=style==='north'||style==='west';
          const span=spacing*(narrow?.59:.8);
          const door=(open||!f)&&i%4===1;
          const base=y+(door?.42:1.92),height=door?5.46:3.92;
          part(u,face+sign*.13,base-.24,span+.47,.35,height+.48,ivory);
          part(u,face+sign*.35,base,span,.15,height,glass,random()<.32?windows:cubes);
          part(u,face+sign*.46,base+height-1.13,span,.13,.12,ivory);
          const count=narrow?2:4;
          for(let j=1;j<count;j++)part(u+span*(j/count-.5),face+sign*.46,base,.12,.14,height,ivory);
          if(!open&&i%3===0) {
            part(u+span*.32,face+sign*.79,y+.44,1.69,.89,1.16,0xe5e2dc);
            part(u+span*.32,face+sign*1.25,y+.58,1.16,.08,.85,0x828c95);
          }
        }
      }
      if(open) for(let i=0;i<=bays;i++)part(i*spacing-w/2,sign*(d/2-.33),floor,.78,1.02,h,tone);
    }
    for(let i=0;i<Math.floor(w/37);i++) {
      const u=(i+.5)*37-w/2;
      part(u,-d*.27,h+1.69,5,3.4,1.64,0xbfc1bd);
      part(u,-d*.27,h+3.33,5.3,3.65,.2,ivory);
    }
  }
  wing(242,386,80,24,5,8,'open',0,0x595968);
  wing(344,386,84,24,5,8,'east');
  wing(292,386,20,24,5,2,'east');
  wing(311,331,86,25,5,9,'open',pi/2,0x474654);
  wing(284,259,94,29,6,10,'north');
  wing(293,195,66,47,3,7,'north',0,0x797d83);
  // 西侧两翼取屋脊南北端点。局部 +x 朝北端，走廊朝院内。
  function westWing([nx,nz],[sx,sz],depth,floors,bays,roof) {
    wing((nx+sx)/2,(nz+sz)/2,Math.hypot(nx-sx,sz-nz),depth,floors,bays,
      'west',Math.atan2(sz-nz,nx-sx),roof);
  }
  westWing([238,173],[211,275],19,4,10,0x963e37);
  wing(219,312,40,31,4,4,'north');
  westWing([197,338],[181,408],21,3,7,0xc2c2b8);
  // 塔楼的半圆外墙用弦段拼接，便于保留逐层的转角窗和立面竖缝。
  function facet(a,r,y,w,d,h,c,geo=cubes) {
    put(geo,c,292+r*Math.sin(a),y+h/2,396+r*Math.cos(a),w,h,d,a);
  }
  const step=pi/12;
  for(let i=-6;i<=6;i++) {
    const a=i*step;
    facet(a,5,1,2.89,10.4,41,red);
    if(i===1||Math.abs(i)>=3) for(let j=0;j<5;j++) {
      const h=j*storey+(i===1?1:2.54);
      facet(a,10.29,h,2.85,.26,i===1?7.94:4.45,ivory);
      facet(a,10.48,h+.22,2.55,.14,i===1?7.42:4,0x214a68,windows);
      facet(a,10.6,h+3.19,2.66,.13,.12,ivory);
    }
  }
  const disc=(r,y,h,c)=>put(round,c,292,y+h/2,396,r,h,r);
  disc(10.5,41.8,.6,ivory);
  disc(8.45,42.4,7.6,0x184066);
  disc(8.62,49.86,.52,ivory);
  disc(8.52,46,.23,ivory);
  for(let i=0;i<16;i++) {
    const a=i*pi/8;
    facet(a,8.38,42.4,.28,.25,7.7,ivory);
    const radial=a+pi/16;
    // 蓝色锥顶的每条白色棱线沿斜面上升。
    put(steel,ivory,292+4.42*Math.sin(radial),52.4,396+4.42*Math.cos(radial),9.92,.18,.18,radial-pi/2,-.46);
  }
  const roof=new T.Mesh(new T.ConeGeometry(8.95,4.4,16),new T.MeshStandardMaterial({color:0x2677ae,flatShading:true}));
  roof.position.set(292,52.48,396);roof.castShadow=true;roof.userData.damagePanel=true;model.campus.add(roof);
  disc(.4,54.6,2.4,ivory);
  put(round,slate,299,48,390,.22,17,.22);
  box(299,390,53,.84,1.1,2.7,0xbbc4cf);
  for(let i=0;i<4;i++) {
    panel(model,290.7,35.4-6.3*i,406.56,4.7,5,ctx=>{
      ctx.font='bold 4.3px KaiTi, SimSun, serif';ctx.textAlign='center';
      ctx.fillStyle='#44271b';ctx.fillText('树人中学'[i],2.35,4.1);
    });
  }
  disc(14,8.64,.85,0x745646);
  disc(14.2,9.49,.26,0xe4cdb1);
  for(const side of [-1,1]) {
    put(round,0x907568,292+side*8.9,4.74,405,.69,8,.69);
    box(292+side*4,406.6,1,3.4,.23,6.8,0x293c4a);
  }
  for(let i=0;i<3;i++)box(292,410-i*1.3,.78,17-i,1.4,.21*(1+i),0xaea198);
  put(bulbs,ivory,292,8.51,408,5,.21,1);
  put(pools,0xffbf68,292,1.52,413,21,1,21);

  // 南门两侧砖红门房、白色角石与描金门楣，正对校名塔。
  const frame={frame:'shuren-gate'},trim={...frame,trim:true};
  for(const side of [-1,1]) {
    const x=292+side*18;
    model.assembly={...frame,pier:true};
    box(x,473,.78,10,13,20,red);
    model.assembly=trim;
    box(x,473,20.78,11.6,14.5,.62,ivory);
    box(x,473,21.4,10,13,.41,0xa3a4a1);
    for(const dx of [-4.5,4.5]) {
      box(x+dx,473,.78,1.14,13.2,20,ivory);
      for(let f=0;f<12;f++)box(x+dx,479.65,1+f*1.62,1.8,.22,.73,ivory);
    }
    for(const y of [2,13.22]) {
      box(x,479.6,y,5,.38,5.94,ivory);
      put(windows,glass,x,y+2.92,479.84,4.15,5.15,.24);
      box(x,480,y,.15,.14,5.94,ivory);
    }
    put(bulbs,ivory,x,10.5,480,2,.6,.6);
    put(pools,0xffcc80,x,1.04,483,20,1,20);
  }
  model.assembly=frame;
  box(292,473,8.7,26.2,9,4,red);
  box(292,473,12.7,26.4,9.3,.46,slate);
  model.assembly=null;
  const plaque=panel(model,292,10.7,477.58,25,3.6,ctx=>{
    ctx.fillStyle='#ffdb82';ctx.font='bold 2.7px KaiTi, SimSun, serif';ctx.textAlign='center';
    Array.from('苍南县树人中学').forEach((c,i)=>ctx.fillText(c,2+i*3.5,2.78));
  });
  plaque.userData.assembly=trim;
}

// 航拍 18–27 秒由北向南。四片纵向篮球场，两端各一块横向红场。
function sports(model) {
  const {put,box,round,steel}=model;
  panel(model,393,.88,251,90,238,c=>{
    const oval=(i,color)=>{
      c.beginPath();c.roundRect(i,i,90-2*i,238-2*i,45-i);
      if(color){c.fillStyle=color;c.fill();}else c.stroke();
    };
    oval(0,'#bb4637');oval(10,'#1a9c92');
    c.lineWidth=.26;c.strokeStyle='#ffe8cd';
    for(let i=0;i<5;i++)oval(.7+2.23*i);
    c.fillStyle='#b3412e';
    for(const y of [28,192]) {
      c.fillRect(25,y,40,18);
      c.strokeRect(25,y,40,18);c.strokeRect(45,y,.01,18);
    }
    function disk(x,y,r,fill=false) {
      c.beginPath();c.arc(x,y,r,0,pi*2);
      if(fill)c.fill();
      c.stroke();
    }
    c.lineWidth=.21;c.strokeStyle='#f5f3cf';
    for(const x of [28,62])for(const y of [85,153]) {
      c.save();c.translate(x,y);
      c.fillStyle='#41c7b3';c.fillRect(-15,-32,30,64);c.strokeRect(-15,-32,30,64);
      c.strokeRect(-15,0,30,.01);
      c.fillStyle='#c54a38';disk(0,0,3.75,true);
      for(let i=0;i<2;i++) {
        c.fillRect(-5,-32,10,12);c.strokeRect(-5,-32,10,12);disk(0,-20,3.5);
        c.beginPath();c.arc(0,-28.5,13.8,0,pi);c.stroke();c.rotate(pi);
      }
      c.restore();
    }
  },true);
  for(const x of [376,410])for(const z of [217,285])for(const s of [-1,1]) {
    const end=z+32*s;
    box(x,end+s,.86,2.6,3.6,1,0x285a75);
    box(x,end+s,1.86,.55,.55,5.15,0x296384);
    box(x,end-s,6.72,.52,4.22,.5,0x316282);
    box(x,end-3*s,6.5,4.1,.21,2.6,ivory);
    box(x,end-3.14*s,6.91,1.72,.09,1.46,brick);
    box(x,end-3.2*s,7.05,1.45,.12,1.15,ivory);
    for(let i=0;i<10;i++){
      const a=i*pi/5;
      put(steel,0xce4724,x+.56*Math.sin(a),6.96,end-3.82*s+.56*Math.cos(a),.37,.1,.1,a);
    }
  }
  for(const x of [381,405])for(const z of [150,176])put(round,ivory,x,4.38,z,.35,7.2,.35);
  box(393,163,7.96,29,30,.75,0x7aa5a6);
  for(let x=379;x<=407;x+=1.4)box(x,163,8.71,.12,30,.09,0xafcbca);
}

function landscaping(model) {
  const {box,put,crown,round,random,bulbs,pools}=model;
  function tree(x,z,size) {
    const h=size*1.56;
    put(round,0x755538,x,h*.5,z,size*.097,h,size*.097);
    const greens=[0x477b49,0x589047,0x407c55,0x6f9f4e,0x639840];
    for(let i=0;i<4;i++) {
      const angle=i*2.1+random()*.45,r=size*(i===3?.77:.64);
      const offset=i===3?0:size*.49;
      put(crown,greens[Math.floor(random()*greens.length)],x+offset*Math.sin(angle),
        h+(i===3?size*.44:0),z+offset*Math.cos(angle),r,r*.92,r,angle);
    }
  }
  function row(x,z,endX,endZ,n,r) {
    for(let i=0;i<n;i++) {
      const t=i/(n-1);
      tree(x+t*(endX-x)+random()*2-1,z+t*(endZ-z)+random()*2-1,r*(.76+random()*.42));
    }
  }
  function lamp(x,z) {
    put(round,slate,x,5.74,z,.21,10,.21);
    box(x,z,10.6,2.1,2.1,.38,slate);
    put(bulbs,ivory,x,10,z,1.5,1.22,1.5);
    put(pools,0xffc378,x,1.16,z,32,1,32);
  }
  function bench(x,z) {
    for(const dx of [-2,2])box(x+dx,z,.78,.35,1.42,.82,slate);
    for(let i=0;i<4;i++)box(x,z-.57+i*.38,1.6,6,.34,.14,0x9f6243);
    box(x,z-.8,1.65,6,.25,1.23,0xb77952);
  }
  return {tree,row,lamp,bench};
}

// 背景住宅以低面数窗带表现，校内楼体保留逐扇窗框。
function residence(model,x,z,w,d,n,angle=0,tile=false) {
  const {put,cubes,windows,random}=model;
  const h=n*6.3,cos=Math.cos(angle),sin=Math.sin(angle);
  function part(u,v,y,width,length,height,color,geo=cubes) {
    put(geo,color,x+cos*u+sin*v,y+height/2,z-sin*u+cos*v,width,height,length,angle);
  }
  part(0,0,.55,w,d,h,[0xe7e2d6,0xd4d0c4,0xc3cbca,0xe2d6bf][Math.floor(random()*4)]);
  part(0,0,h+.55,w+1,d+1,.63,ivory);
  part(0,0,h+1.18,w-.5,d-.5,.5,tile?0xa55a4e:0x858885);
  for(let i=-w/2+5;i<w/2;i+=19)part(i,-5,h+1.7,5,6,1.7,0xb8b7ae);
  for(const s of [-1,1]) {
    const count=Math.floor(w/8.5);
    for(let j=0;j<count;j++) {
      const u=w*((j+.5)/count-.5);
      for(let i=0;i<n;i++)part(u,s*(d/2+.13),2.3+6.3*i,w/count*.69,.32,3.26,0x5c7482,random()<.13?windows:cubes);
      if(j%4===0)part(u+3,s*(d/2+.22),.6,1.38,1,h,0xbab9ae);
    }
    for(let f=0;f<n;f++)part(0,s*(d/2+.3),1.18+6.3*f,w,1.17,.44,ivory);
  }
}

function eastGarden(model,green) {
  const {box,shape,line,put,round,crown}=model;
  // 卫星图东侧两栋坡屋顶楼和不规则水池，楼层及窗样为估计。
  function hall(x,z,w,d,angle) {
    residence(model,x,z,w,d,3,angle);
    const ca=Math.cos(angle),sa=Math.sin(angle);
    for(const s of [-1,1]) {
      const run=d/2+1.35;
      put(model.steel,0x875042,x+s*sa*run/2,22.55,z+s*ca*run/2,
        Math.hypot(run,4),.85,w+2.6,angle-pi/2,-s*Math.atan2(4,run));
    }
    box(x,z,24.4,w+3,.89,.76,0xb16b51,angle);
  }
  hall(502,124,82,42,pi/2);
  hall(501,240,102,28,0);
  box(508,295,floor,100,69,.09,0xe3d8c4);
  for(let i=0;i<=10;i++)line([458+i*10,261],[458+i*10,329],.16,.87,.013,0xb6aa98);
  for(let i=0;i<=6;i++)line([458,264+i*10],[558,264+i*10],.16,.87,.013,0xb6aa98);
  const shore=[[482,288],[487,283],[494,283],[502,288],[510,287],[521,282],[531,284],
    [540,292],[539,300],[533,306],[522,312],[510,313],[502,307],[495,302],[485,300],[481,295]];
  const curve=new T.CatmullRomCurve3(shore.map(([x,z])=>new T.Vector3(x,0,z)),true);
  const outline=curve.getPoints(64).map(v=>[v.x,v.z]);
  const mesh=shape(outline,.88,.2,0x489c9b);
  model.assembly={shore:true};
  for(let i=0;i<64;i++)line(outline[i],outline[i+1],1.36,.86,.65,0x8c8c7b);
  model.assembly={plant:true};
  for(let i=0;i<12;i++) {
    const x=526+5*Math.sin(i*2.3),z=300+5*Math.cos(i*.78);
    put(round,0x72ac55,x,1.13,z,.81,.09,.71);
    if(i%3===0)put(crown,0xf4a5a4,x,1.39,z,.38,.39,.38);
  }
  model.assembly=null;
  for(const x of [473,549]) {
    green.tree(x,275,7);green.bench(x,281);green.lamp(x,311);
  }
  green.row(467,265,545,265,7,6);
  green.row(462,218,565,218,10,7);
  green.row(577,108,577,274,14,9);
  green.row(467,91,467,175,7,7);
  box(518,191,.79,97,18,.22,grass);
  green.row(475,190,560,190,7,6);
  for(const [x,z] of [[469,287],[469,318],[548,318],[550,283]]) {
    box(x,z,.89,12,9,.39,0x928f80);
    box(x,z,1.28,11,8,.14,grass);
    for(let i=0;i<6;i++)put(crown,i%2?0x679351:0x8aaf58,x+4*Math.cos(i),1.73,z+2.5*Math.sin(i),2.1,1.14,1.8);
  }
  function land(x,z){
    if(x<478||x>544||z<279||z>316)return true;
    let inside=false;
    for(let i=0;i<64;i++){
      const [a,b]=outline[i],[c,d]=outline[i+1];
      if((b>z)!==(d>z)&&x<a+(c-a)*(z-b)/(d-b))inside=!inside;
    }
    return !inside;
  }
  model.damage.water={mesh,level:1.08,contains:(x,z)=>!land(x,z)};
  model.damage.lowerSurface=(x,z)=>land(x,z)?undefined:-1.02;
  return land;
}

// 从北街到校门前的南街，路缘、标线与车辆沿同一条中心线。
const westRoute=new T.CatmullRomCurve3([
  [192,14],[193,99],[188,166],[179,246],[159,318],[126,392],[87,450],[73,486],[72,526]
].map(([x,z])=>new T.Vector3(x,0,z)));

function westStreet(model,green) {
  const {line,shape}=model;
  const edge=(t,offset)=>{
    const p=westRoute.getPointAt(t),d=westRoute.getTangentAt(t);
    return [p.x-offset*d.z,p.z+offset*d.x];
  };
  const side=offset=>Array.from({length:81},(_,i)=>edge(i/80,offset));
  function strip(a,b,y,h,c) {
    shape([...side(a),...side(b).reverse()],y,h,c);
  }
  strip(-12,12,.71,.035,0xd3cec1);
  strip(-8.8,8.8,.745,.025,0x646f79);
  for(const sign of [-1,1])strip(7.95*sign,8.3*sign,.771,.028,ivory);
  for(let i=2;i<39;i++)line(edge(i/40,0),edge((i+.52)/40,0),.4,.78,.04,0xffe7ae);
  for(const t of [.044,.956])for(let i=-4;i<=4;i++) {
    const x=i*1.8;
    line(edge(t-.005,x),edge(t+.005,x),.98,.78,.04,ivory);
  }
  for(let i=0;i<12;i++){
    const t=.08+i*.075;
    green.lamp(...edge(t,-10.5));
    if(i%2===0)green.tree(...edge(t+.025,11.5),4);
  }
}

const groundHalf=4500;
function streets(model,green) {
  const {box,line,random}=model;
  box(350,280,-2,2*groundHalf,2*groundHalf,2.705,0xc0c2af);
  function avenue(a,b,width) {
    line(a,b,width+6,.71,.035,0xd6d3c8);
    line(a,b,width,.745,.02,0x8a9294);
  }
  westStreet(model,green);
  for(let i=0;i<7;i++) {
    const x=[191,186,179,160,128,87,72][i],z=110+i*68;
    avenue([x-550,z+88],[x,z],12);
    green.row(x-260,z+30,x-24,z-9,14,6);
    avenue([655,z],[1200,z],12);
    green.row(675,z-12,1070,z-12,19,6);
  }
  for(const z of [594,661,732,807,-71,-146,-245])avenue([-450,z],[1200,z],15);
  for(const x of [84,296,508,826]) {
    avenue([x,538],[x,990],14);
    avenue([x,1],[x,-300],14);
  }
  // 南街与东侧干道向街区延伸，车流共用两条路径。
  for(const [x,z,w,d] of [[330,526,5000,25],[631,220,42,4400],[332,14,5000,32]])box(x,z,.71,w,d,.062,0x737e84);
  for(let x=-1200;x<1900;x+=17)for(const z of [526,14])box(x,z,.78,8,.35,.04,ivory);
  for(let z=-1200;z<1570;z+=17) {
    box(631,z,.78,.36,8,.04,ivory);
    for(const x of [621,641])box(x,z,.78,.21,8,.04,ivory);
  }
  for(let i=0;i<10;i++)for(const z of [14,526])box(604,z-9+i*2,.78,8,.98,.04,ivory);
  for(let i=0;i<8;i++)box(285+i*2,526,.78,1.12,24,.04,ivory);
  for(const z of [558,625,696,769,852,-31,-109,-195]) {
    for(let i=-4;i<10;i++) {
      const x=i*106+32;
      if(Math.abs(x-631)<63)continue;
      const w=60+random()*23;
      if((z===558&&Math.abs(x-292)<93)||random()<.11) {
        box(x,z,.71,w,28,.07,grass);
        green.row(x-w*.42,z-4,x+w*.42,z-4,7,6);
        continue;
      }
      residence(model,x,z+random()*8-4,w,24,3+Math.floor(random()*4),0,random()<.39);
    }
    green.row(-100,z+22,540,z+22,26,5);
  }
  for(let i=0;i<6;i++) {
    const z=75+i*68,x=[122,118,111,96,68,26][i];
    for(let j=0;j<4;j++)residence(model,x-j*123,z,78+random()*19,25,4+Math.floor(random()*3),.16,true);
    for(let j=0;j<4;j++)residence(model,715+123*j,z,70+random()*29,25,4+Math.floor(random()*4),0,i%2);
    green.row(x-45,z+26,x+43,z+13,7,5);
  }
  residence(model,524,406,78,42,3);
  residence(model,537,477,105,24,4);
  green.row(592,316,592,497,16,8);
  for(const x of [662,605])green.row(x,43,x,488,23,6);
  for(let x=-410;x<1110;x+=96)residence(model,x,-315,55,44,11+Math.floor(random()*10));
  for(const x of [-568,1190])for(let z=-213;z<900;z+=110)residence(model,x,z,69,40,12+Math.floor(random()*6));
}

export function buildShuren(scene) {
  const model=createCampusModel(scene,352,280);
  const {campus,box,line,shape,damage,random}=model;
  const green=landscaping(model);
  // 红线只定义围墙和校园取景，街区与校园共用连续地面。
  box(354,277,.08,516,487,.62,paving);
  shape(boundary,.71,.07,paving);
  for(let i=0;i<boundary.length;i++) {
    const a=boundary[i],b=boundary[(i+1)%boundary.length];
    if(a[1]>490&&b[1]>490)continue;
    line(a,b,1.05,floor,2.5,0xb1aaa0);
    line(a,b,1.26,3.28,.28,ivory);
  }
  for(const [x,z,w,d] of [[292,439,58,65],[269,324,54,74]]) {
    box(x,z,floor,w,d,.07,0xdfd3c8);
    for(let i=-2;i<=2;i++)line([x+10*i,z-d/2],[x+10*i,z+d/2],.32,.85,.04,0x946d5e);
    for(let i=-3;i<=3;i++)line([x-w/2,z+i*10],[x+w/2,z+i*10],.32,.85,.04,0x946d5e);
  }
  buildings(model);
  sports(model);
  const land=eastGarden(model,green);
  for(const x of [267,317]) {
    for(const z of [425,453]) {
      box(x,z,floor,14,14,.38,0x958f80);
      box(x,z,1.16,12,12,.2,grass);
      green.tree(x,z,11.5);green.lamp(x+(x<292?8:-8),z+3);
    }
    green.bench(x,437);
  }
  green.row(154,419,248,419,8,9);
  green.row(126,448,244,448,10,8);
  green.row(340,420,429,420,8,6);
  green.row(250,348,286,348,3,7);
  green.row(249,286,287,286,4,5);
  for(const z of [285,344])green.lamp(293,z);
  green.bench(248,310);green.bench(248,328);
  box(439,262,.79,11,275,.12,grass);
  green.row(439,134,439,392,23,8.7);
  green.row(429,120,459,120,4,9);
  for(let z=146;z<409;z+=42){green.lamp(445,z);green.lamp(340,z);}
  for(const z of [204,281,360])green.bench(445,z);
  // 红线内沿街住宅和停车带。
  for(const [x,z,w] of [[165,477,72],[235,477,63],[350,477,65],[417,477,60]])
    residence(model,x,z,w,25,5);
  for(let i=0;i<3;i++)residence(model,258+75*i,116-13*i,71,24,7,.17,true);
  line([213,148],[455,103],11,.78,.06,0x929a9f);
  const footpath=[[213,148],[201,246],[191,285],[179,323],[155,382],[140,406]];
  for(let i=1;i<footpath.length;i++)line(footpath[i-1],footpath[i],8,.78,.065,0xb7b6b0);
  // 校内步道、停车区与北侧临街树阵。
  for(const [x,z,w,d] of [[342,270,8,206],[451,247,7,270],[385,400,90,9],[354,141,9,61],[369,443,136,7],[563,203,9,188]]) {
    box(x,z,.78,w,d,.07,0xbdbbb4);
    const n=Math.floor(Math.max(w,d)/4);
    for(let i=0;i<n;i++)box(w>d?x-w/2+4*i:x,w>d?z:z-d/2+i*4,.85,w>d?.12:w,w>d?d:.12,.02,0xaaa8a0);
  }
  box(395,77,.78,87,9,.08,grass,.17);
  green.row(243,89,444,55,17,6);
  green.row(157,400,179,344,6,4);
  green.row(344,433,432,433,7,4);
  green.row(526,81,569,101,5,6);
  green.row(334,151,334,211,6,4);
  for(const x of [334,389,448]) green.lamp(x,445);
  for(const x of [132,211,353,427])green.lamp(x,498);
  for(let i=0;i<26;i++) {
    const x=138+11.8*i;
    if(Math.abs(x-292)<27)continue;
    box(x,499,.78,.22,10,.08,ivory);
    if(random()<.38)continue;
    const c=[ivory,0x718498,0x46515d,0xb6493e][i%4];
    model.assembly={car:true};
    box(x+5,499,.87,4.4,9,1.43,c);
    box(x+5,499,2.3,4.1,5.9,1.25,glass);
    box(x+5,499,3.55,4.2,4.7,.16,c);
    model.assembly=null;
  }
  const street=new T.LineCurve3(new T.Vector3(-270,0,526),new T.Vector3(1130,0,526));
  const eastRoad=new T.LineCurve3(new T.Vector3(631,0,-125),new T.Vector3(631,0,772));
  const traffic=createTraffic(campus,street,eastRoad,westRoute);

  function heightAt(x,z) {
    if(!land(x,z))return .22;
    if(Math.abs(x-292)<8&&z>=407.4&&z<=410.7)return floor+.21*Math.ceil((410.71-z)/1.3);
    if(x>=348&&x<=438&&z>=132&&z<=370)return .89;
    if((Math.abs(x-292)<29&&z>406&&z<472)||(x>242&&x<296&&z>287&&z<361))return .89;
    return .8;
  }
  damage.land=land;
  damage.baseHeight=.705;
  const walkOutline=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
    [350+u*(groundHalf-1),280+v*(groundHalf-1)]);
  const result=model.finish(boundary,traffic,heightAt,()=>streets(model,green),walkOutline);
  // 红线的西北、东南角大幅内收，矩形外框会把两块校外街区也算进总览。
  const framing=boundary.flatMap(([x,z])=>[0,37].map(y=>new T.Vector3(x,y,z).add(campus.position)));
  return {...result,spawns,framing};
}
