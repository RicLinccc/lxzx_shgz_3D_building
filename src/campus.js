import * as THREE from 'three';
import { createTraffic } from './traffic.js';
import { addSurroundings } from './surroundings.js';

function addSports(campus) {
  function surface(left,depth,width,length,angle,paint) {
    const sheet=document.createElement('canvas');
    sheet.width=width*6;
    sheet.height=length*6;
    const brush=sheet.getContext('2d');
    brush.scale(6,6);
    brush.strokeStyle='white';
    brush.lineWidth=.55;
    paint(brush);
    const texture=new THREE.CanvasTexture(sheet);
    texture.colorSpace=THREE.SRGBColorSpace;
    texture.anisotropy=8;
    const ground=new THREE.Mesh(new THREE.PlaneGeometry(width,length),new THREE.MeshStandardMaterial({map:texture,alphaTest:.4}));
    ground.rotation.set(-Math.PI/2,angle,0,'YXZ');
    ground.position.set(left,1.25,depth);
    ground.receiveShadow=true;
    campus.add(ground);
  }
  function circle(brush,left,depth,radius) {
    brush.beginPath();brush.arc(left,depth,radius,0,Math.PI*2);brush.stroke();
  }
  surface(968,305,170,302,.055,brush=>{
    function oval(inset,color) {
      brush.beginPath();
      brush.roundRect(inset,inset,170-inset*2,302-inset*2,85-inset);
      if(color){brush.fillStyle=color;brush.fill();} else brush.stroke();
    }
    oval(0,'#cf5b43');oval(20,'#70ae57');
    for(let lane=0;lane<9;lane++) oval(2+lane*2.25);
    for(let band=0;band<12;band++) {
      brush.fillStyle=band%2?'#95b96b':'#8bb066';
      brush.fillRect(28,59+band*15.33,114,15.4);
    }
    brush.lineWidth=.95;
    brush.strokeRect(28,59,114,184);brush.strokeRect(28,151,114,0.01);
    circle(brush,85,151,16);
    for(const side of [0,1]) {
      if(side) {brush.translate(170,302);brush.rotate(Math.PI);}
      brush.strokeRect(51,59,68,28);brush.strokeRect(69,59,32,10);brush.strokeRect(78,55,14,4);
      brush.beginPath();brush.arc(85,78,15,.65,Math.PI-.65);brush.stroke();
    }
  });
  surface(812,406,96,108,0,brush=>{
    brush.fillStyle='#de9277';brush.fillRect(0,0,96,108);
    for(let index=0;index<6;index++) {
      brush.save();brush.translate(index%3*32,Math.floor(index/3)*54);
      brush.fillStyle='#409b99';brush.fillRect(2,2,28,50);
      brush.strokeRect(2,2,28,50);brush.strokeRect(2,27,28,.05);circle(brush,16,27,3.6);
      for(const side of [0,1]) {
        if(side){brush.translate(32,54);brush.rotate(Math.PI);}
        brush.fillStyle='#e79064';brush.fillRect(11,2,10,10);brush.strokeRect(11,2,10,10);circle(brush,16,12,3);
        brush.beginPath();brush.arc(16,4,12,0,Math.PI);brush.stroke();
      }
      brush.restore();
    }
  });
  // 看台西侧的 3 片小球场（网球/羽毛球）：红底绿场白线
  surface(831.5,276,21,130,0,brush=>{
    brush.fillStyle='#8f3a37';brush.fillRect(0,0,21,130);
    for(let i=0;i<3;i++) {
      const y=3+i*42.5;
      brush.fillStyle='#2f8a63';brush.fillRect(1.6,y,17.8,37);
      brush.strokeStyle='#f4f6f2';brush.lineWidth=.5;
      brush.strokeRect(1.6,y,17.8,37);
      brush.beginPath();brush.moveTo(1.6,y+18.5);brush.lineTo(19.4,y+18.5);brush.stroke();
      brush.beginPath();brush.moveTo(10.5,y+9);brush.lineTo(10.5,y+28);brush.stroke();
      brush.beginPath();brush.moveTo(1.6,y+9);brush.lineTo(19.4,y+9);brush.moveTo(1.6,y+28);brush.lineTo(19.4,y+28);brush.stroke();
    }
  });
  // 东南角小足球场：紧邻篮球场，西侧共用篮球场围栏（x=861），摆正为 20×30
  surface(873,447,20,30,0,brush=>{
    brush.fillStyle='#8f3a37';brush.fillRect(0,0,20,30);
    brush.fillStyle='#2f8a63';brush.fillRect(2,2,16,26);
    brush.strokeStyle='#f4f6f2';brush.lineWidth=.5;
    brush.strokeRect(2,2,16,26);
    brush.beginPath();brush.moveTo(2,15);brush.lineTo(18,15);brush.stroke();
    circle(brush,10,15,2.4);
    brush.strokeRect(5.5,2,9,3.6);brush.strokeRect(5.5,24.4,9,3.6);
  });
}

export function buildCampus(scene) {
  const campus = new THREE.Group();
  campus.position.set(-564, 0, -290);
  scene.add(campus);
  // 累积所有实例的包围盒，相机取景据此自动适配，模型改动后不必手调视野常数。
  const instanceBounds = new THREE.Box3();
  const scratch = new THREE.Box3();
  const unitBoxes = new Map();
  // 每种几何体的局部包围盒（盒子是 1×1×1，树冠是半径 1 的球，圆柱半径 1 高 1，各不相同）。
  function unitBox(geometry) {
    let box = unitBoxes.get(geometry);
    if (!box) {
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      box = geometry.boundingBox;
      unitBoxes.set(geometry, box);
    }
    return box;
  }
  const cubes = new THREE.BoxGeometry();
  const steel = new THREE.BoxGeometry();
  const crown = new THREE.IcosahedronGeometry(1, 1);
  const cypress = new THREE.ConeGeometry(1, 1, 7);
  const windows=new THREE.BoxGeometry();
  const bulbs=new THREE.BoxGeometry();
  const pools=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const round = new THREE.CylinderGeometry(1, 1, 1, 16);
  const foliage=[0x55965c,0x79af54,0x4e986c,0x9fc85f,0x69ad65,0x478a59];
  const batches = new Map();
  // 河道多边形在文件后半段才生成；前半段的楼基绿化先按「不在水面」处理。
  let riverEdges = null;
  const dummy = new THREE.Object3D();
  const solids=[];
  const damage={batches:[],blocks:null};
  let seed = 3524;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function put(geometry, color, left, level, depth, width, height, length, angle = 0, slope = 0) {
    if((geometry===cubes||geometry===steel||geometry===round)&&level-height/2<2.7&&level+height/2>3.05&&Math.max(width,length)>1.5) {
      solids.push([left,depth,width/2+.68,length/2+.68,Math.cos(angle),Math.sin(angle),true]);
    }
    if (!batches.has(geometry)) batches.set(geometry, []);
    dummy.position.set(left, level, depth);
    dummy.scale.set(width, height, length);
    dummy.rotation.set(0, angle, slope,'YXZ');
    dummy.updateMatrix();
    batches.get(geometry).push([dummy.matrix.clone(), new THREE.Color(color)]);
    instanceBounds.union(scratch.copy(unitBox(geometry)).applyMatrix4(dummy.matrix));
  }
  function box(left, depth, base, width, length, height, color, angle = 0) {
    put(cubes, color, left, base + height / 2, depth, width, height, length, angle);
  }
  function line(start, end, width, base, height, color) {
    const deltaX = end[0]-start[0], deltaZ = end[1]-start[1];
    box(start[0]+deltaX/2, start[1]+deltaZ/2, base, Math.hypot(deltaX,deltaZ), width, height, color, -Math.atan2(deltaZ,deltaX));
  }
  function shape(points, base, height, color, bevel = 0) {
    const outline = new THREE.Shape(points.map(([left, depth]) => new THREE.Vector2(left,-depth)));
    // three 0.175 的 ExtrudeGeometry 在 bevelEnabled=false 时不会生成上下盖面（bevelSegments 被置 0，内部循环直接跳过），
    // 所以这里始终开启 bevel；无倒角的调用给一个极小值，避免水面这类平面几何整块消失。
    const geometry = bevel>0
      ? new THREE.ExtrudeGeometry(outline, {depth:height, bevelEnabled:true, bevelThickness:bevel, bevelSize:bevel, bevelSegments:3})
      : new THREE.ExtrudeGeometry(outline, {depth:height, bevelEnabled:true, bevelThickness:.001, bevelSize:.001, bevelSegments:1});
    geometry.rotateX(-Math.PI/2);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({color}));
    mesh.position.y = base;
    mesh.receiveShadow = true;
    campus.add(mesh);
  }
  const boundary = [[40,435],[93,169],[149,165],[165,67],[259,62],[411,97],[548,143],[830,149],[1002,140],[1070,152],[1112,443],[1068,469],[854,491],[157,490],[76,471]];
  const baseOutline=[...boundary.slice(0,9),[1049,135],[1017,8],[1057,1],[1191,497],[1196,540],[1150,540],[1143,523],[574,523],[540,546],[405,546],[374,523],[160,523],[110,516],[62,492],[22,467],[12,464],[12,426]];
  const waterLevel=-5, storeyHeight=7.45;
  const path = 0xede6d7, asphalt = 0xa0acb3, lawn = 0x96c776, dark = 0x50677a;
  function road(start,end,width=12) {
    line(start,end,width+5,0,0.36,path);
    line(start,end,width,0.36,0.35,asphalt);
  }
  road([98,332],[847,332],16);
  road([270,94],[270,173]);
  road([270,219],[270,330]);
  function dormBend(halfWidth) {
    const arc=radius=>Array.from({length:17},(_,index)=>{
      const angle=index*Math.PI/32;
      return [330+radius*Math.cos(angle),435+radius*Math.sin(angle)];
    });
    return [[339+halfWidth,331],...arc(9+halfWidth),[68,444+halfWidth],
      [68,444-halfWidth],...arc(9-halfWidth).reverse(),[339-halfWidth,331]];
  }
  shape(dormBend(7),0,.36,path);
  shape(dormBend(4.5),.36,.35,asphalt);
  road([76,320],[60,447],10);
  road([204,330],[204,448],10);
  road([390,221],[390,331],11);
  road([474,330],[474,487],26);
  road([811,150],[811,345]);
  // 北侧通道跨河道小桥（x=811）：桥面与两侧栏杆（视频左上角）
  box(811,182,0.2,14,38,0.5,path);
  for(const side of [-1,1]) {
    const rx=811+side*8.7;
    line([rx,164],[rx,200],.2,2.3,.2,0xf1efe8);
    line([rx,164],[rx,200],.16,1.4,.16,0xe9e6dd);
    for(let z=164;z<=200;z+=6) put(round,0xe9e6dd,rx,1.15,z,.2,2.2,.2);
  }
  function gymPath(start,end) {
    line(start,end,8.6,0,.58,0xaba294);
    line(start,end,7.4,.58,.2,0xe6dbc5);
  }
  gymPath([676,341],[676,452]);
  gymPath([679.7,448],[754,448]);
  for(const depth of [370,394,418]) gymPath([679.7,depth],[694,depth]);
  for(let depth=344;depth<446;depth+=4) box(676,depth,.78,7.4,.09,.02,0xbeb4a1);
  road([111,212],[258,212],7);
  road([240,265],[270,265],7);
  road([195,387],[213,387],7);
  road([390,218],[390,222],11);
  road([601,196],[811,196],6);
  road([119,207],[98,334],9);
  road([536,213],[536,331],7);
  for(let left=110;left<810;left+=16) box(left,332,0.72,8,0.9,0.1,0xfff8db);
  box(473,397,0.77,99,101,0.38,path);
  // 校门内广场：石砖铺装（用户指正：灰白石砖地块 + 对称树阵，不是旗杆广场）
  const stone=document.createElement('canvas');
  stone.width=128;
  stone.height=128;
  const sb=stone.getContext('2d');
  const stoneTones=['#d9d6ce','#d2cec4','#dedbd3','#cfcbc0'];
  let sseed=7;
  const srand=()=>{sseed=(sseed*1103515245+12345)&0x7fffffff;return sseed/0x7fffffff;};
  for(let r=0;r<4;r++) for(let c=0;c<2;c++) {
    sb.fillStyle=stoneTones[Math.floor(srand()*stoneTones.length)];
    sb.fillRect(c*64+(r%2?8:0),r*32,64,32);
  }
  sb.strokeStyle='#bdb8ac';
  sb.lineWidth=2;
  for(let r=0;r<=4;r++) { sb.beginPath(); sb.moveTo(0,r*32); sb.lineTo(128,r*32); sb.stroke(); }
  for(let r=0;r<4;r++) { const off=r%2?8:0; for(let c=0;c<=2;c++) { sb.beginPath(); sb.moveTo(c*64+off,r*32); sb.lineTo(c*64+off,r*32+32); sb.stroke(); } }
  const stoneMap=new THREE.CanvasTexture(stone);
  stoneMap.colorSpace=THREE.SRGBColorSpace;
  stoneMap.wrapS=stoneMap.wrapT=THREE.RepeatWrapping;
  stoneMap.repeat.set(25,25);
  stoneMap.anisotropy=8;
  const plazaFloor=new THREE.Mesh(new THREE.PlaneGeometry(99,101),new THREE.MeshStandardMaterial({map:stoneMap,roughness:.92}));
  plazaFloor.rotation.x=-Math.PI/2;
  plazaFloor.position.set(473,1.16,397);
  plazaFloor.receiveShadow=true;
  campus.add(plazaFloor);
  // 对称树阵：中轴两侧各一列
  for(const sx of [-1,1]) for(const pz of [360,384,408,432]) {
    box(474+sx*25,pz,1.16,5,5,.35,0xcfc9bb);
    tree(474+sx*25,pz,4.2,true);
  }
  box(473,464,0.76,79,51,0.38,0xd9d9d4);
  for(let left=441;left<507;left+=6) box(left,437,1.16,3,10,0.12,0xffffff);
  const carColors=[0xf9f8ee,0x303d47,0xb04843,0x3f6e88,0xe7c7a1,0xd9dde0];
  const cream=0xfff3d9, white=0xfffcf2, glass=0x48647a;
  const dormFence=459;
  shape([[72,dormFence],[427,dormFence],[427,480],[112,480],[87,471]],0,.58,0xd6d3c8);
  box(276,463,0,288,6,.65,0xb6b9b3);
  for(const [start,end] of [[129,247],[274,410]]) {
    const middle=(start+end)/2;
    box(middle,485,0,end-start,10,.71,path);
    box(middle,485,.71,end-start-1,9,.22,0x89ae69);
    for(let left=start+7;left<end-4;left+=18) tree(left,485,4.4,true);
  }
  for(const left of [260,423]) box(left,487,0,26,18,.75,0xd6d3c8);
  for(let left=110;left<=410;left+=14) {
    if(left>194&&left<250) continue;
    box(left,468,.66,.25,5.8,.05,white);
    box(left+7,470.9,.66,14,.22,.05,white);
    if(![110,124,166,194,250,278,306,390].includes(left)) continue;
    const paint=carColors[left%5];
    box(left+7,468,.71,9.5,4.3,1.6,paint);
    box(left+7,468,2.31,6.3,4.1,1.15,glass);
    box(left+7,468,3.46,5.6,3.9,.14,paint);
  }
  canopyRun(221,463,251,463,4,5.4,4.4);
  box(596,465,0,132,50,.56,0xbebdb4);
  box(596,464.5,.56,128,47,.18,0x69747b);
  box(650,484,.55,14,22,.2,0x69747b);
  for(const depth of [450,479]) {
    for(let slot=0;slot<18;slot++) {
      const left=537+slot*7;
      if(depth===479&&left>=642) continue;
      box(left-3.5,depth,.74,.22,13,.04,white);
      box(left,depth+(depth===450?-6.5:6.5),.74,7,.22,.04,white);
      if(slot%6===2) {
        box(left,depth,.74,6.5,11,.35,path);
        box(left,depth,1.09,5.7,10,.12,0x82ac59);
        tree(left,depth,3.3,true);
      } else if((slot*7+depth)%11<5) {
        const paint=carColors[(slot+depth)%carColors.length];
        box(left,depth,.8,4.6,9.2,1.65,paint);
        box(left,depth,2.45,4.25,5.8,1.24,glass);
        box(left,depth,3.69,4.08,4.7,.16,paint);
      }
    }
    box(depth===450?659.5:641.5,depth,.74,.22,13,.04,white);
  }
  // 楼名/屋面字牌：透明底 CanvasTexture，直接贴在白墙或女儿墙上
  function signBoard(text,sub,x,y,z,w,h) {
    const c=document.createElement('canvas');
    c.width=1024; c.height=Math.max(128,Math.round(1024*h/w));
    const g=c.getContext('2d');
    g.clearRect(0,0,c.width,c.height);
    g.textAlign='center'; g.textBaseline='middle'; g.fillStyle='#3f5e52';
    g.font='700 '+Math.round(c.height*.44)+'px "Microsoft YaHei","Noto Sans SC",sans-serif';
    g.fillText(text,c.width/2,c.height*.40);
    g.font='600 '+Math.round(c.height*.125)+'px "Microsoft YaHei","Noto Sans SC",sans-serif';
    g.fillText(sub,c.width/2,c.height*.80);
    const tex=new THREE.CanvasTexture(c);
    tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=4;
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),
      new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,toneMapped:false}));
    mesh.position.set(x,y,z);
    campus.add(mesh);
    return mesh;
  }
  // 平铺在屋面上的草坪字牌（俯视可见）
  function roofText(text,x,z,w,h,y) {
    const c=document.createElement('canvas');
    c.width=1024; c.height=Math.max(128,Math.round(1024*h/w));
    const g=c.getContext('2d');
    g.clearRect(0,0,c.width,c.height);
    g.textAlign='center'; g.textBaseline='middle';
    g.fillStyle='#4c8552'; g.font='700 '+Math.round(c.height*.56)+'px "Microsoft YaHei","Noto Sans SC",sans-serif';
    g.fillText(text,c.width/2,c.height*.5);
    const tex=new THREE.CanvasTexture(c);
    tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=4;
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),
      new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,toneMapped:false,side:THREE.DoubleSide}));
    mesh.rotation.x=-Math.PI/2;
    mesh.position.set(x,y,z);
    campus.add(mesh);
    return mesh;
  }
  // 屋顶空调机组：机体 + 顶面风机护罩
  function acUnit(left,depth,base,angle=0) {
    box(left,depth,base,3.1,2.3,1.5,0xdfe3e2,angle);
    box(left,depth,base+.16,2.9,2.1,.07,0xaeb8b8,angle);
    put(round,0x94a0a2,left,base+1.53,depth,1.1,.06,1.1,angle);
  }
  // 屋面/平台白色金属栏杆：两道横杆 + 立柱
  function railing(x0,z0,x1,z1,base) {
    line([x0,z0],[x1,z1],.1,base+1.4,.12,0xe6ebe8);
    line([x0,z0],[x1,z1],.08,base+.78,.08,0xdde3df);
    const posts=Math.max(1,Math.round(Math.hypot(x1-x0,z1-z0)/4));
    for(let i=0;i<=posts;i++) {
      const t=i/posts;
      put(round,0xe6ebe8,x0+(x1-x0)*t,base+.7,z0+(z1-z0)*t,.09,1.4,.09);
    }
  }
  // 白色棚架（车棚/连廊）：连续白顶 + 细钢柱，按开间重复
  function fabric(pointAt,color) {
    const geometry=new THREE.PlaneGeometry(1,1,16,16);
    const positions=geometry.attributes.position;
    for(let index=0;index<positions.count;index++) {
      positions.setXYZ(index,...pointAt(positions.getX(index)*2,positions.getY(index)*2));
    }
    geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color,side:THREE.DoubleSide}));
    mesh.userData.fabric=true;
    mesh.castShadow=mesh.receiveShadow=true;
    campus.add(mesh);
  }
  function canopyRun(x0,z0,x1,z1,count,width,height) {
    const alongX=x0!==x1;
    const step=Math.hypot(x1-x0,z1-z0)/count;
    function point(distance,across,level) {
      return [x0+(alongX?distance:across),level,z0+(alongX?across:distance)];
    }
    fabric((lengthwise,across)=>point((lengthwise+1)*count*step/2,across*width/2,height+1.45*(1-across**2)),0xfbf6e9);
    for(let index=0;index<=count;index++) {
      const distance=step*index;
      for(const side of [-1,1]) {
        const offset=side*(width/2-.32);
        beam(point(distance,offset,0),point(distance,offset,height),.31,0x8998a0);
        if(index<count) beam(point(distance,offset,height),point(distance+step,offset,height),.35,white);
      }
      for(let rib=-4;rib<4;rib++) {
        const edge=number=>point(distance,number*width/8,height+1.45*(1-(number/4)**2));
        beam(edge(rib),edge(rib+1),.2,0x99a7aa);
      }
    }
  }
  // 灌木/花境：用压扁的树冠几何合批，给地面加一层低矮植被
  const shrubTones=[0x4f9a58,0x62a94f,0x79b45c,0x3f8a52,0x8bbf63];
  function shrub(left,depth,size=2.1,base=.45,color) {
    if(!color&&onRiver(left,depth,size*.4)) return;
    put(crown,color??shrubTones[Math.floor(random()*shrubTones.length)],left,base+size*.28,depth,size,size*.66,size*.92,random()*4);
  }
  function hedge(x0,z0,x1,z1,step=3,size=1.8,base=.4,color) {
    // 连续绿篱：先铺一条低矮的深绿基座，再在上面撒圆冠，远看是一条实心绿带
    if(Math.abs(x1-x0)<.01||Math.abs(z1-z0)<.01) {
      box((x0+x1)/2,(z0+z1)/2,base+.02,Math.abs(x1-x0)+1.8,Math.abs(z1-z0)+1.8,.52,0x407f49);
    }
    const count=Math.max(1,Math.round(Math.hypot(x1-x0,z1-z0)/(step*.72)));
    for(let i=0;i<=count;i++) {
      const t=i/count;
      shrub(x0+(x1-x0)*t+random()*1.2-.6,z0+(z1-z0)*t+random()*1.2-.6,size*(.82+random()*.36),base,color??(i%3?0x4f9a58:0x5da45a));
    }
  }
  function beam(start,end,size,color) {
    const [left,level,depth]=start;
    const deltaX=end[0]-left, deltaY=end[1]-level, deltaZ=end[2]-depth;
    const run=Math.hypot(deltaX,deltaZ);
    put(steel,color,left+deltaX/2,level+deltaY/2,depth+deltaZ/2,Math.hypot(run,deltaY),size,size,-Math.atan2(deltaZ,deltaX),Math.atan2(deltaY,run));
  }
  function flight(left,depth,base,run,rise,width,steps) {
    const tread=run/steps, step=rise/steps;
    for(let index=0;index<steps;index++) {
      const center=left+(index+.5)*tread;
      box(center,depth,base+index*step-.33,Math.abs(tread)+.01,width,step+.33,0xd9d6ce);
      if(index%2===0) for(const side of [-1,1]) box(center,depth+side*(width/2-.1),base+index*step,.12,.12,2.45,dark);
    }
    for(const side of [-1,1]) {
      const edge=depth+side*(width/2-.1);
      for(const offset of [.1,1.55,2.45]) beam([left,base+offset,edge],[left+run,base+rise+offset,edge],offset<1?.32:.15,dark);
    }
  }
  function schoolWing(left,depth,width,length,floors,vertical,side,stairs,mainFront) {
    const levelHeight=storeyHeight, corridor=5.4, front=length/2, rear=front-corridor;
    function piece(offset,across,base,span,thickness,tall,color,lit=false) {
      put(lit?windows:cubes,color,left+(vertical?side*across:offset),base+tall/2,depth+(vertical?-offset:side*across),span,tall,thickness,vertical?Math.PI/2:0);
    }
    const sections=stairs?[[-width/2,-10],[10,width/2]]:[[-width/2,width/2]];
    for(const [start,end] of sections) {
      const center=(start+end)/2,span=end-start;
      const bays=Math.max(3,Math.round(span/13)),unit=span/bays;
      piece(center,-corridor/2,1,span,length-corridor,floors*levelHeight,cream);
      for(let floor=0;floor<floors;floor++) {
        const base=1+floor*levelHeight;
        piece(center,front-corridor/2,base,span,corridor+1,.56,white);
        piece(center,rear+.03,base+.55,span,.14,6.94,0xc7c6bc);
        if(!mainFront) piece(center,-front,base+.18,span,.52,1.65,0x98aeae);
        if(floor) {
          piece(center,front,base+.55,span,.59,1.64,cream);
          piece(center,front,base+2.18,span,.83,.2,0x475161);
        }
        for(let bay=0;bay<bays;bay++) {
          const offset=start+(bay+.5)*unit;
          const warm=(bay*13+floor*5+Math.floor(center))%4!==0;
          piece(offset,rear+.19,base+2.65,unit*.38,.25,2.85,glass,warm);
          piece(offset,rear+.34,base+2.65,.16,.12,2.85,white);
          piece(offset+unit*.32,rear+.18,base+.57,2.28,.22,4.97,0x4b5459);
          piece(offset+unit*.32,rear+.35,base+3,1.56,.14,1.98,glass,warm);
          piece(offset-unit*.47,front,base+.52,1.18,1.34,7,cream);
          for(let slat=0;slat<5;slat++) piece(offset-unit*.38+slat*.47,front-.3,base+1.15,.28,.53,6.32,0xc66c48);
          if(mainFront) continue;
          piece(offset,-front-.19,base+1.9,unit*.8,.42,4.63,white);
          piece(offset,-front-.45,base+2.15,unit*.75,.19,4.08,glass,warm);
          for(const split of [-.19,0,.19]) piece(offset+split*unit,-front-.6,base+2.14,.19,.13,4.1,white);
          if(!vertical&&floor>0&&bay%2===0) piece(offset,-front-.85,base+1.2,2.8,1.52,1.36,0xb6bdbc);
        }
        if(!vertical && [1,3].includes(floor)) piece(center,front+.42,base+.35,span*.73,.13,1.75,0xb83c34);
      }
      for(const edge of [start+.75,end-.75]) piece(edge,front-1,1,1.5,3,floors*levelHeight,cream);
    }
    for(const sign of [-1,1]) {
      piece(sign*(width/2-.6),-2,1,1.25,length-4,floors*levelHeight,cream);
      for(let floor=0;floor<floors;floor++) piece(sign*width/2,-1,2.6+floor*levelHeight,.4,4.5,4.6,glass,true);
    }
    if(!stairs) return;
    piece(0,-front+.4,1,20,.85,levelHeight*floors,0x475263);
    for(let floor=0;floor<floors;floor++) {
      const base=1+floor*levelHeight;
      piece(0,front-1.6,base,20,8.6,.56,white);
      if(floor) {
        piece(0,front+2.4,base+.56,20,.65,1.7,cream);
        piece(0,front+2.4,base+2.26,20,.88,.18,dark);
        for(const edge of [-9.7,9.7]) piece(edge,front+1.2,base+.5,.56,2.5,1.7,cream);
      }
      piece(0,-front,base+1.3,14,1,4.9,glass,true);
      for(const offset of [-5,0,5]) piece(offset,-front-.6,base+1.3,.22,.25,5,white);
      piece(-8,0,base,4,11,.56,white);
      if(floor===floors-1) continue;
      piece(8,0,base+levelHeight/2,4,10,.56,white);
      flight(left-6,depth+side*2,base+.56,12,levelHeight/2,3.85,11);
      flight(left+6,depth-side*2,base+.56+levelHeight/2,-12,levelHeight/2,3.85,11);
    }
  }
  function block(left,depth,width,length,floors,style='regular',vertical=false,flip=false) {
    const storey=storeyHeight, height=style==='auditorium'?16.75:floors*storey, angle=vertical?Math.PI/2:0;
    // 局部 (offset,front) -> 世界坐标，供不能走 part() 的圆形实例使用
    const corner=(offset,front)=>[left+(vertical?front:offset),depth+(vertical?-offset:front)];
    function part(offset,front,base,span,thick,tall,color) {
      box(left+(vertical?front:offset),depth+(vertical?-offset:front),base,span,thick,tall,color,angle);
    }
    part(0,0,0,width+7,length+7,1.1,path);
    const mainFront=style==='main';
    const teaching=style==='court'||mainFront;
    const stairBay=teaching&&!vertical&&width>150;
    if(teaching) schoolWing(left,depth,width,length,floors,vertical,flip?-1:1,stairBay,mainFront);
    else part(0,0,1,width,length,height,cream);
    if(mainFront) return;
    part(0,0,height+1,width+1.6,length+1.6,1.1,white);
    part(0,0,height+2.15,width-1,length-1,0.35,style==='auditorium'?0x687076:0x96a2aa);
    // —— 屋面细节：分格缝 + 女儿墙内圈检修栏杆 + 空调机组 ——
    const roofBase=height+2.5;
    for(let i=1;i<6;i++) part(-width/2+width*i/6,0,roofBase,.1,length-2,.04,0x8e9aa0);
    for(let i=1;i<5;i++) part(0,-length/2+length*i/5,roofBase,width-2,.1,.04,0x8e9aa0);
    {
      const inset=2.2;
      const edges=[
        [[-width/2+inset,-length/2+inset],[width/2-inset,-length/2+inset]],
        [[width/2-inset,-length/2+inset],[width/2-inset,length/2-inset]],
        [[width/2-inset,length/2-inset],[-width/2+inset,length/2-inset]],
        [[-width/2+inset,length/2-inset],[-width/2+inset,-length/2+inset]]
      ];
      for(const [start,end] of edges) {
        const a=corner(start[0],start[1]), b=corner(end[0],end[1]);
        railing(a[0],a[1],b[0],b[1],roofBase);
      }
      if(width>60) {
        const clusterX=-width/2+14, clusterZ=-length/2+9;
        for(let row=0;row<2;row++) for(let col=0;col<2;col++) {
          const point=corner(clusterX+col*5.2,clusterZ+row*4.5);
          acUnit(point[0],point[1],roofBase,angle);
        }
      } else {
        for(const offset of [8,13]) {
          const point=corner(width/2-9,-length/2+offset);
          acUnit(point[0],point[1],roofBase,angle);
        }
      }
    }
    const count=Math.max(2, Math.round((width-5)/8.8));
    const unit=(width-5)/count;
    for(const side of [-1,1]) {
      const front=side*length/2;
      part(0,front,height+2,width,1,1.75,white);
      part(side*width/2,0,height+2,1,length,1.75,white);
      if(teaching||style==='auditorium') continue;
      for(let floor=0;floor<floors;floor++) {
        const base=1+storey*floor;
        part(0,front,base+.2,width-1,.6,1.82,style==='hall'?0x596571:0x99acae);
        part(0,front+side*.46,base+6.74,width-2,1.15,.42,white);
        for(let bay=0;bay<count;bay++) {
          const offset=(bay-(count-1)/2)*unit;
          const dorm=style==='dorm';
          const span=unit*(dorm&&bay%3===2?.57:.77);
          const warm=(bay+floor*3+Math.round(left))%5<3;
          part(offset,front+side*.22,base+1.85,span+.5,.45,4.55,white);
          put(warm?windows:cubes,glass,left+offset,base+4.1,depth+front+side*.47,span,4,.25);
          for(const split of [-.19,.19]) part(offset+split*span,front+side*.63,base+2.05,.16,.17,4.1,white);
          part(offset,front+side*.62,base+5,span,.16,.16,white);
          if(dorm) {
            part(offset-unit*.45,front+side*.57,base+1.64,.68,1.3,5.07,bay%3===1?0x829297:0xe29861);
            if(side===-1&&bay%3===1) acUnit(left+offset,depth+front-1.14,base+.35,angle);
          }
        }
        for(const end of [-1,1]) part(side*width/2,end*length*.27,base+1.6,.45,3.6,4.5,glass);
      }
      part(side*(width/2-1.8),front,1,3.7,2.1,height+1,white);
    }
    if(style==='dorm') {
      const frame=-width/2+11;
      for(const side of [-1,1]) {
        part(frame+side*9,0,roofBase,1.2,length-3,3.5,cream);
        part(frame+side*9,0,roofBase+3.5,1.5,length-2,.42,white);
      }
      for(let across=-length/2+2;across<=length/2-1;across+=4) part(frame,across,roofBase+3.5,18,.52,.38,white);
      // 宿舍门厅：双柱小雨棚 + 台阶 + 玻璃门
      const porch=length/2+2.6;
      for(const offset of [-7.5,7.5]) part(offset,porch,0,.55,.55,4.2,0xdfe3e0);
      part(0,porch,3.9,17,4.2,.3,0xf1f2ee);
      part(0,length/2+2.0,0,6.4,5.4,.32,path);
      part(0,length/2+.5,0,4.6,.9,.16,0xd8d4ca);
      part(0,length/2+.35,1.3,4.3,.3,3.0,glass);
    }
    // 教学回字院每段屋面的出屋面楼梯间
    if(style==='court') {
      part(width/2-9,length*.28,roofBase,7,5,3.2,white);
      part(width/2-9,length*.28+2.55,roofBase+.2,3.6,.2,2.4,glass);
      part(width/2-9,length*.28,roofBase+3.2,7.6,5.6,.35,0x8d99a1);
    }
    // 报告厅/礼堂屋面的检修楼梯间
    if(style==='hall') {
      part(-(width/2-8),-(length/2-8),roofBase,6,5,2.8,white);
      part(-(width/2-8),-(length/2-8)+2.55,roofBase+.15,3.2,.2,2.1,glass);
    }
    if(style==='regular'||style==='dorm') {
      // 高出屋面的楼梯间塔楼（视频里宿舍楼端部很显眼的白色塔）
      part(-(width/2+1),0,0,9,length*.55,height+4,white);
      part(-(width/2+1),0,height+4,10,length*.55+1,.5,0x7d8994);
      part(-(width/2+1),length*.55/2+.2,2.2,4.2,.4,height-1.5,glass);
    }
    if(width>44&&style!=='auditorium') {
      for(const side of [-1,1]) {
        const offset=side*(width/2-10);
        part(offset, -length*.19, height+2.5, 10,6,3.3,0xe2e3df);
        part(offset, -length*.19, height+5.8, 11,6.7,.6,white);
      }
    }
  }
  // 宿舍楼间二层连廊：6.3 高玻璃廊桥，白色楼板/屋面 + 红色腰带
  function link(x0,z0,x1,z1,width=4.6) {
    const alongX=Math.abs(x1-x0)>=Math.abs(z1-z0);
    const cx=(x0+x1)/2, cz=(z0+z1)/2;
    const span=(alongX?Math.abs(x1-x0):Math.abs(z1-z0))+2.4;
    const base=1+7.45, tall=6.3;
    if(alongX) {
      box(cx,cz,base,span,width,.3,0xefebe1);
      box(cx,cz,base+tall,span+.4,width+.4,.32,white);
      for(const side of [-1,1]) box(cx,cz+side*(width/2-.13),base+.3,span,.24,tall-.35,glass);
      const n=Math.max(3,Math.round(span/3));
      for(let i=0;i<=n;i++) for(const side of [-1,1]) box(cx-span/2+span*i/n,cz+side*(width/2-.02),base+.3,.12,.12,tall-.35,white);
      box(cx,cz+width/2-.02,base+tall-.65,span,.08,.2,0xa8443c);
    } else {
      box(cx,cz,base,width,span,.3,0xefebe1);
      box(cx,cz,base+tall,width+.4,span+.4,.32,white);
      for(const side of [-1,1]) box(cx+side*(width/2-.13),cz,base+.3,.24,span,tall-.35,glass);
      const n=Math.max(3,Math.round(span/3));
      for(let i=0;i<=n;i++) for(const side of [-1,1]) box(cx+side*(width/2-.02),cz-span/2+span*i/n,base+.3,.12,.12,tall-.35,white);
      box(cx+width/2-.02,cz,base+tall-.65,.08,span,.2,0xa8443c);
    }
  }
  // 西侧 7 栋：位置与进深按卫星图逐栋校准（原先统一 107×18 的薄板，实际进深 30~36）
  for(const [left,depth,width,length] of [
    [139,360,114,36],[139,416,114,36],[270,360,114,36],[270,416,114,36],
    [183,237,112,36],[183,288,112,30],
    [217,141,94,36]
  ]) {
    block(left,depth,width,length,6,'dorm');
    // 楼基两侧绿篱，中间给门厅留出入口
    hedge(left-width/2+4,depth+length/2+1.7,left-9.5,depth+length/2+1.7,3.2,1.7);
    hedge(left+9.5,depth+length/2+1.7,left+width/2-4,depth+length/2+1.7,3.2,1.7);
  }
  link(188,378,188,398);
  link(319,378,319,398);
  link(232,255,232,273);
  for(const [center,depth] of [[133,388],[264,388],[177,264]]) {
    box(center,depth,.74,94,15,.48,0xe4dfd1);
    box(center+5,depth,1.22,53,9,.15,lawn);
    box(center-29,depth,1.22,15,10,.17,0xb25d49);
    for(let row=0;row<3;row++) box(center-37-row*2,depth,1.22,2,10+row*2,.3+row*.32,0xb5b5ad);
    for(const sign of [-1,1]) for(const offset of [-18,-3,12,27]) {
      const across=depth+sign*4.7;
      box(center+offset,across,1.22,4.6,4,.55,white);
      box(center+offset,across,1.77,3.9,3.4,.18,0x58683b);
      tree(center+offset,across,2.85,true);
    }
  }
  block(339,135,80,35,3,'hall');
  block(328,267,90,92,3,'hall');
  for(let floor=0;floor<2;floor++) {
    const level=1.2+floor*7.45, start=368-floor*19;
    flight(start,317.5,level,-16,7.45,5,20);
    box(start-17.5,317.5,level+6.86,3,5.1,.59,0xbec6c4);
    box(start-17.5,320,level+7.45,3,.2,2.2,dark);
    box(312,314.7,level+6.85,36,3.6,.6,dark);
  }
  {
    const front=412.5,west=350,north=351,south=dormFence-4;
    const width=front-west,length=south-north;
    const center=(west+front)/2,midpoint=(north+south)/2;
    block(center,midpoint,width,length,2,'auditorium');
    roofText('玉苍报告厅',center,midpoint,42,11,19.32);
    for(const side of [-1,1]) {
      box(center,midpoint+side*length/2,20.5,width+1,1.2,.36,0x735858);
      box(center+side*width/2,midpoint,20.5,1.2,length,.36,0x735858);
    }
    for(const depth of [367,397,433]) {
      box(front+.11,depth,2.1,.22,23,10.6,glass);
      box(front+.7,depth,12.7,1.6,24,.48,dark);
      for(let offset=-11;offset<=11;offset+=1.1) {
        if(depth===397&&Math.abs(offset)<3.6) continue;
        box(front+.6,depth+offset,2.1,.86,.38,10.6,white);
      }
    }
    box(420,397,0,15,21,1.19,path);
    box(413,397,1.19,.76,6.5,7.5,0x584442);
    box(413.5,397,8.75,.35,16,1.22,0xc64337);
    for(const depth of [386,393,401,408]) box(416,depth,1.19,1.12,.92,11.9,white);
    box(415,397,12.85,5.2,24,.68,cream);
    signBoard('玉苍报告厅','YU CANG AUDITORIUM',front+.12,15.35,397,16,4.1).rotation.y=Math.PI/2;
    for(let left=west+2;left<front-2;left+=1.2) box(left,south+.4,1,.44,.78,11.4,0x8e9594);
    box(center,south+.4,12.4,width-2,1.1,1.95,0xb94236);
  }
  {
    const hallLeft=328, hallFront=267+46;
    for(let x=hallLeft-40;x<=hallLeft+40;x+=2.1) {
      if(Math.abs(x-hallLeft)<5.2) continue;
      box(x,hallFront+0.45,2.2,.32,.55,9.2,0xccd4d2);
    }
    box(hallLeft,hallFront+0.45,11.4,80,.7,.3,0xb9c3c1);
    box(hallLeft,hallFront+0.45,2.0,80,.7,.3,0xb9c3c1);
    box(hallLeft,hallFront+0.6,0,13.2,2.6,.22,path);
    box(hallLeft,hallFront+0.55,2.6,10.4,.5,4.0,glass);
    box(hallLeft,hallFront+0.85,6.5,12.8,2.6,.35,0xf4f2ec);
    for(const dx of [-5.9,5.9]) put(round,0xe2e5e1,hallLeft+dx,3.35,hallFront+0.95,.34,6.3,.34);
    box(hallLeft,hallFront+0.85,7.35,19.4,.35,1.4,0xc9403a);
    hedge(hallLeft-40,hallFront+3.2,hallLeft-17,hallFront+3.2,3.4,1.7);
    box(hallLeft,hallFront+.86,17,15,.32,5.5,white);
    signBoard('食堂','DINING HALL',hallLeft,19.75,hallFront+1.05,14,5);
  }
  function court(left, width, length, floors) {
    const depth=260, innerW=width-49, innerL=length-50;
    box(left,depth,0,width,length,0.5,path);
    box(left,depth,0.5,innerW,innerL,0.25,path);
    if(width>150) {
      box(left,depth,.77,innerW,innerL,.48,0xbbbcb5);
      box(left,depth,1.25,24,innerL,.1,0xe0dace);
      for(const side of [-1,1]) {
        const center=left+side*39;
        box(center,depth,1.25,51,42,.15,0x678b53);
        box(center,depth,1.4,33,28,.13,0xded7c9);
        box(center,depth,1.4,51,6,.12,path);
        box(center,depth,1.4,6,42,.12,path);
        for(const offset of [-11,0,11]) for(const row of [-7,7]) {
          box(center+offset,depth+row,1.53,5.8,5.8,.45,0x99958b);
          box(center+offset,depth+row,1.98,4.7,4.7,.12,0x455f39);
          tree(center+offset,depth+row,3.35,true);
        }
        for(const edge of [-1,1]) hedge(center-22,depth+edge*19,center+22,depth+edge*19,3.5,1.8,1.5);
      }
    } else {
      box(left,depth,.76,innerW,innerL,.46,0xdcd9cc);
      box(left,depth,1.22,32,16,.5,0x989b94);
      box(left,depth,1.72,30,14,.15,lawn);
      for(const offset of [-10,0,10]) tree(left+offset,depth,4.5,true);
      for(const side of [-1,1]) for(const row of [-1,1]) hedge(left+side*16,depth+row*20,left+side*26,depth+row*20,3,2.2,1.25);
    }
    for(const side of [-1,1]) {
      const mainFront=side===1&&width<150;
      block(left,depth+side*(length/2-10),width,20,floors,mainFront?'main':'court',false,mainFront);
      block(left+side*(width/2-9),depth,length-40,18,floors,'court',true,side===1);
    }
  }
  const mainFloors=6;
  court(460,112,102,mainFloors);
  court(700,190,102,5);
  for(const left of [616,784]) {
    box(left,303,1,16,19,41.5,cream);
    box(left,303,42.5,16.6,19.6,.56,dark);
    box(left-2,312.6,1,6.7,.57,36,0x353e49);
    for(let floor=0;floor<5;floor++) {
      for(const offset of [-4,-2,0]) box(left+offset,313,2.25+floor*7.45,1.4,.42,4.65,0x8ca1a9);
      box(left+4.4,312.64,3+floor*7.45,3,.4,3.7,glass);
    }
  }
  const towerTop=mainFloors*storeyHeight+5.75;
  for(const left of [421,499]) {
    const depth=224;
    box(left,depth,1,21,31,towerTop-1,cream);
    box(left,depth,towerTop,22,32,1,white);
    box(left,depth,towerTop+1,19,29,.3,0x929ea3);
    box(left,depth+15.6,4,6,1,towerTop-8,glass);
    railing(left-9,depth-14,left+9,depth-14,towerTop+1.3);
    railing(left+9,depth-14,left+9,depth+14,towerTop+1.3);
    railing(left+9,depth+14,left-9,depth+14,towerTop+1.3);
    railing(left-9,depth+14,left-9,depth-14,towerTop+1.3);
  }
  function mainFacade() {
    const stone=0xf6e8d3, joint=0xcabca9, trim=0x38414a, frame=0xd5dedf;
    const middle=48.4, wing=(112-middle)/2, top=towerTop+1.65;
    const sill=9.85, paneHeight=5.05;
    const lastWindowTop=sill+(mainFloors-2)*storeyHeight+paneHeight;
    function windowBay(left,depth,base,span,lit) {
      const tint=lit?0x40617a:0x243647;
      box(left,depth,base,span,.21,paneHeight,0x213342);
      put(lit?windows:cubes,tint,left,base+2.65,depth+.12,span-.18,4.45,.12);
      for(const offset of [0,span/2-.09,-span/2+.09]) {
        box(left+offset,depth+.21,base+.86,.1,.13,3.35,frame);
      }
      for(const offset of [.82,4.16]) box(left,depth+.22,base+offset,span,.14,.14,frame);
    }
    box(460,301,1+mainFloors*storeyHeight,middle,20,2.05,stone);
    box(460,301,47.75,middle,20.7,.36,trim);
    box(460,301,48.11,middle-1,19,.09,0x91999c);
    box(460,311.24,44.6,middle,.66,3.14,stone);
    box(460,311.53,47.74,middle,.64,.4,trim);
    const pitch=middle/22;
    for(let floor=1;floor<mainFloors;floor++) {
      const base=sill+(floor-1)*storeyHeight;
      box(460,311.04,base-.12,middle,.18,paneHeight+.25,trim);
      box(460,311.2,base-.27,middle,.53,.23,0x242f38);
      for(let bay=0;bay<22;bay++) {
        const left=460-middle/2+(bay+.5)*pitch;
        windowBay(left,311.23,base,pitch-.44,(floor+Math.floor(bay/2))%4!==0);
      }
    }
    for(let index=1;index<22;index++) {
      const left=460-middle/2+index*pitch;
      box(left,311.5,sill-.42,.47,1,lastWindowTop-sill+.42,trim);
      box(left,312.02,sill-.42,.2,.1,lastWindowTop-sill+.42,0x525458);
    }
    for(const side of [-1,1]) {
      const center=460+side*(56-wing/2), outer=460+side*46;
      box(center,312.6,1,wing,3.2,top-1,stone);
      box(center,301,1+mainFloors*storeyHeight,wing,20,top-1-mainFloors*storeyHeight,stone);
      box(center,302.6,top,wing+.32,23.76,.36,trim);
      box(center,302.6,top+.36,wing-1.1,22.1,.12,0x929b9e);
      for(let floor=0;floor<mainFloors;floor++) {
        const base=sill+(floor-1)*storeyHeight;
        for(const offset of [-1.12,-.62]) box(center,314.21,base+offset,wing,.06,.09,joint);
        for(let bay=0;bay<4;bay++) {
          const left=outer+(bay-1.5)*2.23;
          windowBay(left,314.22,base,1.58,(floor+bay)%3!==0);
          box(left,314.42,base-.09,1.77,.49,.16,white);
        }
      }
      for(let rib=0;rib<6;rib++) {
        const left=460+side*(24.8+rib*2.32);
        box(left,314.86,9.4,.69,1.48,top-9.4,0xd2bfaa);
        box(left,315.56,9.4,.72,.17,top-9.4,stone);
        box(left+side*.49,314.29,9.4,.29,.23,top-9.4,0x998775);
        box(left,314.92,top,.75,1.55,.27,trim);
      }
    }
    signBoard('综合楼','COMPREHENSIVE BUILDING',506,48.36,314.3,13,4.45);
    mainEntrance(stone,trim,frame,windowBay);
  }
  function mainEntrance(stone,trim,frame,windowBay) {
    box(460,313,8.93,81,4.9,.51,stone);
    box(460,315.45,8.88,81,.28,.16,trim);
    for(const side of [-1,1]) {
      const center=460+side*25.5;
      box(center,313.1,1,30.2,3.2,7.93,stone);
      box(center,314.88,6.65,28,.39,2.08,frame);
      box(center,315.1,7.55,27.7,.12,1.06,0x327699);
      box(center,315.1,6.76,27.7,.12,.26,0xba4344);
      for(let bay=0;bay<4;bay++) {
        windowBay(460+side*(16.6+bay*5.28),314.74,1.43,3.46,bay!==2);
      }
      const jamb=460+side*10.55;
      box(jamb,313,1,.7,4,8,stone);
      box(jamb,318.5,.8,1.15,4.65,1.02,0x776c60);
      for(let pot=0;pot<3;pot++) put(crown,0x4f8549,jamb,2,317+pot*1.5,.86,.74,1.07);
    }
    box(460,311.14,1,20.5,.32,7.98,trim);
    for(let panel=0;panel<8;panel++) {
      const left=460+(panel-3.5)*2.5;
      put(windows,0x29445a,left,4.75,311.37,2.32,6.12,.16);
      box(left-1.25,311.48,1.65,.13,.12,6.31,0x667988);
      if(panel>=2&&panel<=5) box(left+(panel%2?-.94:.94),311.61,3.02,.1,.29,1.55,frame);
    }
    box(460,311.49,6.31,20,.2,.2,trim);
    box(460,311.55,8.06,20.8,.42,.88,trim);
    const canopy=new THREE.Mesh(new THREE.BoxGeometry(22,.14,7.8),
      new THREE.MeshStandardMaterial({color:0xa3c8ce,roughness:.27,transparent:true,opacity:.61}));
    canopy.position.set(460,7.22,315.45);
    campus.add(canopy);
    for(const depth of [311.65,315.45,319.25]) box(460,depth,6.91,22.3,.26,.39,trim);
    for(let rib=-4;rib<=4;rib++) {
      const left=460+rib*2.75;
      box(left,315.45,6.96,.17,7.8,.32,trim);
      if(rib%2===0) beam([left,9.38,315.33],[left,7.3,319.23],.115,trim);
      else put(bulbs,white,left,6.88,316.35,.21,.09,1.85);
    }
    put(pools,0xffd5a2,460,1.72,317,23,1,12);
  }
  mainFacade();
  const entranceSteps=[321.7,320.6,319.5];
  box(460,319,.4,113,10,.38,0xd6d2c9);
  for(const [index,edge] of entranceSteps.entries()) {
    box(460,(311+edge)/2,.78+index*.29,19.9,edge-311,.29,0xa6a29c);
    box(460,edge,1+index*.29,19.9,.14,.07,white);
  }
  for(const left of [509,525]) {
    const led=left===509;
    for(const side of [-1,1]) box(left+side*3,318,.5,.39,.5,3.5,0x787f85);
    box(left,318,led?3.6:2,11,.75,led?8:6,led?0x333943:0xe6d7c1);
  }
  box(525,318.42,2.24,10.6,.15,5.52,0xc13529);
  box(525,318.53,2.74,10,.13,.17,0xf2bc79);
  for(const left of [522,525,528]) {
    box(left,318.54,3.32,2.26,.1,1.67,0xffedcf);
    for(const base of [3.65,4,4.35]) box(left,318.61,base,1.68,.06,.1,0xaf7064);
  }
  const screen=document.createElement('canvas');
  screen.width=420;screen.height=300;
  const display=screen.getContext('2d');
  const sunset=display.createLinearGradient(0,0,0,300);
  sunset.addColorStop(0,'#c31a3c');sunset.addColorStop(.68,'#ffb46c');sunset.addColorStop(1,'#ed3442');
  display.fillStyle=sunset;display.fillRect(0,0,420,300);
  display.fillStyle='#ffefc3';display.beginPath();display.arc(294,159,55,0,Math.PI*2);display.fill();
  for(const [base,shade] of [[176,'#ea473f'],[216,'#b21a38']]) {
    display.fillStyle=shade;display.beginPath();display.moveTo(0,300);
    for(let pixel=0;pixel<=420;pixel++) display.lineTo(pixel,base+26*Math.sin(pixel/71+base)+7*Math.cos(pixel/18));
    display.lineTo(420,300);display.fill();
  }
  const poster=new THREE.CanvasTexture(screen);
  poster.colorSpace=THREE.SRGBColorSpace;
  const ledPanel=new THREE.Mesh(new THREE.PlaneGeometry(10.4,7.4),new THREE.MeshBasicMaterial({map:poster}));
  ledPanel.position.set(509,7.6,318.41);
  campus.add(ledPanel);
  put(pools,0xff4339,509,.83,321,17,1,8);
  // 700 号院南翼屋顶的楼名牌（白墙 + 深绿字，参照视频塔楼字牌）
  box(700,311,39.75,15,.5,4.4,white);
  signBoard('和雅楼','HEYA BUILDING',700,41.9,311.27,13.6,4.0);
  roofText('食堂',328,292,22,10,24.92);
  const galleryBase=1.56;
  for(let floor=0;floor<3;floor++) {
    const level=galleryBase+floor*storeyHeight;
    box(560.5,297,level-.85,89,10.6,.76,white);
    box(560.5,297,level-.09,89,10,.09,0xd7cdbc);
    for(const row of [292.25,301.75]) {
      for(const [start,end] of floor?[[516,605]]:[[544,592]]) {
        box((start+end)/2,row,level,end-start,.6,.92,cream);
        railing(start,row,end,row,level+.92);
      }
      if(floor===2) continue;
      for(const left of [521,530,543,555,567,579,591,602]) {
        box(left,row,level,1.15,1.05,storeyHeight-.84,white);
        if(!floor) box(left,row,waterLevel-.5,1.5,1.5,level-waterLevel-.34,0x98988f);
      }
    }
  }
  // 体育馆（横阳体育中心）：深蓝灰金属立面，屋脊东西向（山墙朝荷花池与球场）
  box(727,394,0,79,97,1.3,path);
  box(727,394,1,66,84,7.6,0x283845);
  box(727,394,8.6,74,92,13.4,0x505e68);
  for(const side of [-1,1]) {
    const face=727+side*37;
    for(let offset=-40;offset<=40;offset+=5) {
      put(windows,glass,727+side*33.2,4.8,394+offset,.35,6.4,4.65);
      if(offset%10===0) box(727+side*35,394+offset,1,1.2,1.2,7.8,dark);
    }
    for(let offset=-30;offset<=30;offset+=5) {
      put(windows,glass,727+offset,4.8,394+side*42.2,4.66,6.4,.4);
      box(727+offset,394+side*44,1,.58,.6,7.6,dark);
    }
    box(face,394,8.2,5,91,.68,0x3b4856);
    box(727,394+side*46,8.3,78,5,.6,0x323f4c);
    box(727,394+side*46.2,12,58,1,6,glass);
    for(let offset=-33;offset<=33;offset+=3) box(727+offset,394+side*46.8,9,.48,1,12.8,0x89979d);
    for(let strip=-45;strip<=45;strip+=1.5) {
      const height=21.8+(46-Math.abs(strip))*.12+(Math.abs(strip)<20?2.4:0);
      box(face,394+strip,9,.9,1.52,height-9,0xc2cbce);
      box(face+side*.52,394+strip,9,.57,.36,height-9,0xf0ede2);
      if(Math.abs(strip)<19) box(face+side*.97,394+strip,15,.42,1.51,8.6-Math.abs(strip)*.13,glass);
    }
    box(face+side*1.33,394,14.6,.6,38,.75,white);
    box(face+side*1.33,394,15,.6,.7,8.7,white);
    for(const offset of [-24,0,24]) {
      box(face+side*1.7,394+offset,6.7,5.3,10,.44,0x46505d);
      for(const edge of [-4,4]) beam([face,8.5,394+offset+edge],[face+side*4,6.95,394+offset+edge],.17,dark);
    }
    for(const [near,far,base] of [[0,20,30.2],[20,48,25.4]]) {
      const center=394+side*(near+far)/2, level=base-(far-near)*.06;
      const length=(far-near)*1.01;
      const pitch=Math.atan(.12)*side;
      put(cubes,0x55626d,727,level,center,length,1.18,79,Math.PI/2,pitch);
      for(let left=689;left<=765;left+=4) put(cubes,0x78858c,left,level+.62,center,length,.18,.18,Math.PI/2,pitch);
    }
    box(727,394+side*19.8,25.3,78,1,2.6,0x83939d);
  }
  box(727,394,30.55,80,1.5,.48,0x434e57);
  const gymSign=document.createElement('canvas');
  gymSign.width=512;
  gymSign.height=96;
  const gymBrush=gymSign.getContext('2d');
  gymBrush.fillStyle='#eef2f4';
  gymBrush.font='bold 54px "Microsoft YaHei", sans-serif';
  gymBrush.textAlign='center';
  gymBrush.textBaseline='middle';
  gymBrush.fillText('横阳体育中心',256,52);
  const gymMap=new THREE.CanvasTexture(gymSign);
  gymMap.colorSpace=THREE.SRGBColorSpace;
  const gymPlaque=new THREE.Mesh(new THREE.PlaneGeometry(24,3.4),new THREE.MeshBasicMaterial({map:gymMap,transparent:true}));
  gymPlaque.rotation.y=-Math.PI/2;
  gymPlaque.position.set(688.5,25.85,394);
  campus.add(gymPlaque);
  box(716,467,0,86,30,.76,0xb4b7b3);
  const tyre=new THREE.CylinderGeometry(.51,.51,.24,10).rotateZ(Math.PI/2);
  for(const depth of [458,476]) {
    const facing=depth===458?1:-1;
    canopyRun(685,depth,713,depth,4,7,4.8);
    for(let slot=0;slot<32;slot++) {
      const left=686+slot*2.25;
      box(left-1.1,depth,.76,.09,6,.04,white);
      if((slot+depth)%5===0) continue;
      const paint=carColors[(slot+depth)%carColors.length];
      for(const offset of [-1.28,1.28]) put(tyre,0x273139,left,1.31,depth+offset,1,1,1);
      box(left,depth,1.27,1.12,2.6,.54,paint);
      box(left,depth-facing*.58,1.78,1.04,1.65,.46,0x384047);
      beam([left,1.39,depth+facing*1.32],[left,2.85,depth+facing*.92],.22,dark);
      box(left,depth+facing*.92,2.82,1.55,.21,.18,dark);
    }
    solids.push([721,depth,36,2.3,1,0]);
  }
  // 校门：按航拍视频为白色扁平门廊，两侧门卫房 + 红色 LED 条屏
  for(const left of [428,520]) {
    box(left,469,1,14,17,7,0xf3f1ea);
    box(left,469,8,16,19,.68,0x38414a);
    box(left,477.6,1.2,10,.4,5.6,glass);
    for(const pane of [-3,0,3]) box(left+pane,477.85,1.2,.15,.14,5.6,white);
    box(left,477.85,5.5,10,.16,.17,white);
  }
  box(474,476,10.9,69,8,4.4,0xf5efdf);
  box(474,476,15.3,70,9,.32,0x44505b);
  for(const side of [-1,1]) {
    const left=474+side*30;
    box(left,476,1,9,8,10,0xf5efdf);
    box(left,480.06,2.4,2,.2,7,glass);
    box(474+side*25.4,476,1,.44,8,10,0x495361);
    box(474+side*17,476,1,1.95,6.8,10,cream);
    box(474+side*17,479.5,1.2,1.92,.16,9.7,0xa12b2d);
    for(const offset of [10,29]) {
      box(474+side*offset,476,15.6,.67,6,3.7,0x303a40);
      beam([474+side*offset,15.7,479],[474+side*(offset-4),19.1,479],.38,0x303a40);
    }
    const label=document.createElement('canvas');
    label.width=128;label.height=256;
    const ink=label.getContext('2d');
    ink.fillStyle='#126aaf';ink.fillRect(0,0,128,256);
    ink.fillStyle='white';ink.font='bold 88px Microsoft YaHei';ink.textAlign='center';
    ink.fillText(side===1?'入':'出',64,105);ink.fillText('口',64,221);
    const map=new THREE.CanvasTexture(label);map.colorSpace=THREE.SRGBColorSpace;
    const panel=new THREE.Mesh(new THREE.PlaneGeometry(2.5,5),new THREE.MeshBasicMaterial({map}));
    panel.position.set(left,5.9,480.22);campus.add(panel);
  }
  box(474,476,19.12,77,13,.68,0x323e49);
  box(474,476,19.8,77.5,13.5,.2,0x72818b);
  box(474,474,1.2,22,1.5,5.3,0xede9db);
  box(474,474,6.5,23,2,.45,0x454f55);
  box(474,475,1.2,14,.7,4.5,0x35434a);
  box(474,475.45,1.2,11,.25,3.6,0xeae7db);
  for(const offset of [-10,-8,-6,-4,-2,0,2,4,6,8,10]) put(crown,offset%4?0x568041:0x709848,474+offset,2.1,477,1.65,1.28,1.48);
  for(const left of [452,464,484,496]) {
    put(bulbs,white,left,10.86,477,3.5,.22,1.2);
    put(pools,0xffda94,left,1.36,479,16,1,22);
  }
  // 深色钢雨棚：格构棚架向门前广场出挑（不做成整板，避免从上方挡住门头）
  for(let offset=-37;offset<=37;offset+=2) put(steel,0x222d34,474+offset,19.01,476,.24,.32,12.8);
  const sign=document.createElement('canvas');
  sign.width=1024;
  sign.height=174;
  const lettering=sign.getContext('2d');
  lettering.fillStyle='#a41926';
  lettering.fillRect(0,0,1024,174);
  lettering.strokeStyle='#efc58f';lettering.lineWidth=4;lettering.strokeRect(8,8,1008,158);
  lettering.fillStyle='#fff3d9';
  lettering.font='bold 62px "Microsoft YaHei", sans-serif';
  lettering.textAlign='center';
  lettering.fillText('苍南县灵溪中学（三禾高中）',512,78);
  lettering.fillStyle='#ffdc86';lettering.font='bold 50px KaiTi,serif';
  lettering.fillText('踔厉奋发　笃志力行',512,143);
  const signMap=new THREE.CanvasTexture(sign);
  signMap.colorSpace=THREE.SRGBColorSpace;
  const plaque=new THREE.Mesh(new THREE.PlaneGeometry(25,4.22),new THREE.MeshBasicMaterial({map:signMap}));
  // 匾额落在门头板前表面（z=480）之外
  plaque.position.set(474,13.1,480.15);
  campus.add(plaque);
  // 西门（西南角小门）：开在西南围墙缺口处，面向弯道
  const westAngle=-Math.PI/4;
  put(round,0xf2f0ea,50.5,3.1,445.5,.7,6.2,.7);
  put(round,0xf2f0ea,65.5,3.1,460.5,.7,6.2,.7);
  box(58,453,5.2,19,3.4,2.2,0xf5f3ee,westAngle);
  box(58,453,7.4,19.6,3.8,.4,0x7d8994,westAngle);
  box(58,453,0.3,16,9,.35,asphalt,westAngle);
  const westSign=document.createElement('canvas');
  westSign.width=256;
  westSign.height=96;
  const westBrush=westSign.getContext('2d');
  westBrush.fillStyle='#fff3d9';
  westBrush.fillRect(0,0,256,96);
  westBrush.fillStyle='#993732';
  westBrush.font='bold 62px "Microsoft YaHei", sans-serif';
  westBrush.textAlign='center';
  westBrush.textBaseline='middle';
  westBrush.fillText('西 门',128,52);
  const westMap=new THREE.CanvasTexture(westSign);
  westMap.colorSpace=THREE.SRGBColorSpace;
  const westPlaque=new THREE.Mesh(new THREE.PlaneGeometry(6.4,2),new THREE.MeshBasicMaterial({map:westMap}));
  westPlaque.rotation.y=westAngle;
  westPlaque.position.set(58-1.24,6.3,453+1.24);
  campus.add(westPlaque);
  // 北墙小门（x=811 北侧通道入口；视频左上角）
  put(round,0xf2f0ea,802.8,3.0,148,.7,6.0,.7);
  put(round,0xf2f0ea,819.2,3.0,148,.7,6.0,.7);
  box(811,148,5.9,18,1.8,.8,0xf5f3ee);
  box(811,148,4.6,12.5,.4,.7,0xc9403a);
  box(806.9,148,0.3,7.4,.3,3.4,0x4f6058);
  box(815.1,148,0.3,7.4,.3,3.4,0x4f6058);

  function curve(points,closed=false) {
    return new THREE.CatmullRomCurve3(points.map(([left,depth])=>new THREE.Vector3(left,0,depth)),closed);
  }
  const terraceRadius=51.5, terraceSpan=.72, stepCount=12, tread=1.25;
  const landingRadius=terraceRadius-stepCount*tread, railRadius=landingRadius-4;
  const landingHeight=waterLevel+1.25;
  const stepHeight=step=>1.16+(landingHeight-1.16)*step/stepCount;
  const arcPoint=(radius,angle)=>[574-radius*Math.cos(angle),382+radius*Math.sin(angle)];
  function arc(radius,start=-terraceSpan,end=terraceSpan) {
    return Array.from({length:33},(_,index)=>arcPoint(radius,start+(end-start)*index/32));
  }
  function terracePosition(left,depth) {
    const radius=Math.hypot(574-left,depth-382);
    const angle=Math.atan2(depth-382,574-left);
    return Math.abs(angle)<=terraceSpan&&radius<=terraceRadius&&radius>=railRadius?{radius,angle}:null;
  }
  const bank=curve([
    arcPoint(terraceRadius,-terraceSpan),[551,345],[553,321],[550,263],[550,219],[540,211],[501,197],
    [448,196],[373,213],[311,216],[257,208],[197,193],[147,183],[132,171],[156,169],[221,174],[291,190],[374,190],[446,177],[499,176],
    [566,190],[636,175],[717,175],[786,176],[858,169],[870,178],[845,188],
    [772,192],[705,187],[633,189],[597,196],[584,208],[586,270],[592,330],
    [597,348],[625,357],[645,369],[655,386],[652,398],[656,410],
    [647,416],[626,413],[604,418],[574,416],[551,420],arcPoint(terraceRadius,terraceSpan)
  ]).getSpacedPoints(480).map(point=>[point.x,point.z]);
  const shoreSegments=bank.length-1;
  bank.push(...arc(terraceRadius).reverse().slice(1,-1));
  const depthFirst=([left,depth])=>new THREE.Vector2(depth,left);
  const grass=new THREE.Shape(boundary.map(depthFirst));
  grass.holes.push(new THREE.Path(bank.map(depthFirst).reverse()));
  const groundGeometry=new THREE.ShapeGeometry(grass).rotateZ(-Math.PI/2).rotateX(-Math.PI/2);
  const field=new THREE.Mesh(groundGeometry,new THREE.MeshStandardMaterial({color:0x8cb575}));
  field.receiveShadow=true;
  campus.add(field);
  shape(bank,waterLevel-.5,.5,0x2d8291);
  shape([[522.5,348],...arc(terraceRadius,-terraceSpan,0)],0,1.16,path);
  shape([...arc(terraceRadius,0,terraceSpan),[522.5,416]],0,1.16,path);
  for(let step=0;step<=stepCount;step++) {
    const outer=terraceRadius-step*tread, inner=step===stepCount?railRadius:outer-tread;
    const level=stepHeight(step);
    shape([...arc(outer),...arc(inner).reverse()],waterLevel-.2,level-waterLevel+.2,step%2?0xc5c1b7:0xe2dfd5);
    if(step%4===1) for(const [start,end] of [[-.67,-.23],[.23,.67]]) {
      shape([...arc(outer-.06,start,end),...arc(inner+.06,start,end).reverse()],level,.32,0x638448);
    }
    for(const side of [-1,1]) {
      const angle=side*terraceSpan;
      line(arcPoint(outer,angle),arcPoint(inner,angle),.55,waterLevel-.25,level-waterLevel+.48,white);
    }
  }
  const waterside=arc(railRadius+.4);
  for(let index=0;index<waterside.length-1;index+=2) {
    const start=waterside[index],end=waterside[index+2];
    line(start,end,.55,landingHeight,.5,0x999e99);
    railing(...start,...end,landingHeight+.5);
  }
  // 池北岸观景平台与方亭（视频里水边的红砖平台 + 小亭）
  box(568,355,waterLevel-.2,14,12,1.45,0xa95243);
  for(const [dx,dz] of [[-2.6,-2.6],[2.6,-2.6],[-2.6,2.6],[2.6,2.6]]) put(round,0x8a5a44,568+dx,landingHeight+1.25,355+dz,.22,2.5,.22);
  box(568,355,landingHeight+2.5,6.6,6.6,.5,0x5d4040);
  box(568,355,landingHeight+3,3.6,3.6,.5,0x6b4a48);
  // 湖心岛：卫星图与视频中都有的小岛
  const islandPoints=[];
  for(let i=0;i<20;i++) { const a=i/20*Math.PI*2; islandPoints.push([630+Math.cos(a)*27,378+Math.sin(a)*11]); }
  shape(islandPoints,waterLevel-.2,.7-waterLevel,0x827f65);
  shape(islandPoints,.5,.25,0x8bbd6e,.02);
  const edges=bank.map((point,index)=>[point,bank[(index+1)%bank.length]]);
  riverEdges=edges;
  for(const [start,end] of edges.slice(0,shoreSegments)) {
    const depth=(start[1]+end[1])/2;
    const underDeck=Math.abs(depth-332)<10.5||Math.abs(depth-297)<5.5||
      (depth<220&&(Math.abs(start[0]-270)<10||Math.abs(start[0]-811)<10));
    line(start,end,1.15,waterLevel-.2,.35-waterLevel,0x858b80);
    if(underDeck) continue;
    line(start,end,1.55,.15,.44,0xbab6a6);
    if(depth>343) railing(...start,...end,.59);
  }
  function crossings(depth) {
    const hits=[];
    for(const [[left,near],[right,far]] of edges) {
      if((near>depth)!==(far>depth)) hits.push(left+(depth-near)*(right-left)/(far-near));
    }
    return hits.sort((first,second)=>first-second);
  }
  function onRiver(left,depth,margin) {
    if(!riverEdges) return false;
    for(const row of [depth-margin,depth,depth+margin]) {
      const hits=crossings(row);
      for(let index=0;index<hits.length;index+=2) {
        if(left>=hits[index]-margin && left<=hits[index+1]+margin) return true;
      }
    }
    return false;
  }
  const leaves=[0x33875b,0x439f64,0x6bab57,0x8ebe58,0x579b49,0x78b957];
  const pads=new THREE.CylinderGeometry(1,1,1,10,1,false,0,5.93);
  for(let depth=159;depth<493;depth+=2.65) {
    const hits=crossings(depth);
    for(let index=0;index<hits.length;index+=2) {
      // 荷叶只盖住部分水面并留出连续空档，河道才读得出来是水；顺带省下一大批三角形。
      for(let left=hits[index]+2+random()*2;left<hits[index+1]-1.6;left+=3.6) {
        if(random()<.24) continue;
        const posX=left+random()*1.4-.7, posZ=depth+random()*1.6-.8;
        if(Math.abs(posZ-332)<11.5||Math.abs(posZ-297)<6||terracePosition(posX,posZ)) continue;
        if(((posX-630)/28)**2+((posZ-378)/12)**2<1||(Math.abs(posX-568)<8&&Math.abs(posZ-355)<7)) continue;
        const size=.7+random()*.6, level=waterLevel+.12+random()*.4;
        put(pads,leaves[Math.floor(random()*leaves.length)],posX,level,posZ,size,.22,size*.92,random()*6.28);
        if(random()>.07) continue;
        put(round,0x53894d,posX,waterLevel+.89,posZ,.09,1.78,.09);
        const blossom=random()>.35?0xff92b9:0xffdee1;
        for(let petal=0;petal<5;petal++) {
          const angle=petal*Math.PI*2/5;
          put(crown,blossom,posX+.58*Math.sin(angle),waterLevel+1.83,posZ+.58*Math.cos(angle),.44,.62,.68,angle);
        }
        put(crown,0xffce61,posX,waterLevel+2.26,posZ,.44,.33,.44);
      }
    }
  }
  function bridge(left,depth,span,width,vertical=false) {
    function slab(offset,across,base,length,thickness,height,color) {
      if(vertical) box(left+across,depth+offset,base,thickness,length,height,color);
      else box(left+offset,depth+across,base,length,thickness,height,color);
    }
    slab(0,0,1.48,span,width+5,.86,path);
    slab(0,0,2.34,span,width,.14,asphalt);
    const posts=Math.ceil(span/5);
    for(const side of [-1,1]) {
      const edge=side*(width/2+1.7);
      slab(0,edge,4.9,span,.8,.6,white);
      slab(0,edge,3.5,span,.4,.4,white);
      for(let post=0;post<=posts;post++) slab(span*(post/posts-.5),edge,2.34,.85,.85,3.5,white);
      slab(side*(span/2-1.6),0,0,3.2,width+5,1.49,0xb4b7ae);
    }
  }
  bridge(270,196,46,12,true);
  // 主干道跨出水口处补小桥栏杆，不再让路面裸压在水面上
  for(const z of [322.2,341.8]) {
    line([551,z],[599,z],.22,2.25,.22,0xe9e6dd);
    line([551,z],[599,z],.16,1.35,.16,0xe9e6dd);
    for(let left=551;left<=599;left+=4) put(round,0xe6e3da,left,1.15,z,.18,2.2,.18);
    for(const left of [563,583]) box(left,z,waterLevel-.5,1.8,1.4,.5-waterLevel,0x999992);
  }

  const street=curve([[16,445],[45,454],[82,482],[125,501],[165,505],[430,505],[614,504],[802,506],[945,504],[1186,505]]);
  const eastRoad=curve([[1037,7],[1074,145],[1118,303],[1172,505],[1179,536]]);
  const traffic=createTraffic(campus,street,eastRoad);
  const eastPoints=eastRoad.getSpacedPoints(106);
  for(let index=1;index<eastPoints.length;index++) {
    const from=eastPoints[index-1],to=eastPoints[index];
    const start=[from.x,from.z],end=[to.x,to.z];
    line(start,end,22,.02,.37,0xd2d0c7);
    line(start,end,14,.39,.34,0x677784);
    if(from.z>488&&from.z<523) continue;
    if(index%3===1) line(start,end,.42,.74,.06,0xffdc7f);
    for(const offset of [-6.4,6.4]) line([from.x+offset,from.z],[to.x+offset,to.z],.32,.74,.05,white);
  }
  grove([1091,151],[1179,478],12,5.4);
  grove([1082,182],[1146,467],16,5.3);
  const stations=street.getSpacedPoints(220).map((point,index)=>{
    const tangent=street.getTangentAt(index/220);
    return offset=>[point.x-tangent.z*offset,point.z+tangent.x*offset];
  });
  for(let index=1;index<stations.length;index++) {
    const start=stations[index-1](0),end=stations[index](0);
    const angle=-Math.atan2(end[1]-start[1],end[0]-start[0]);
    const middle=(start[0]+end[0])/2,depth=(start[1]+end[1])/2;
    const length=Math.hypot(end[0]-start[0],end[1]-start[1]);
    box(middle,depth,.02,length+2,30,.4,0xd2d0c7,angle);
    box(middle,depth,.42,length+1.5,21,.34,0x667888,angle);
    for(const offset of [-9.65,9.65]) {
      if(offset<0 && middle>422 && middle<526) continue;
      if(middle>1154) continue;
      line(stations[index-1](offset),stations[index](offset),.58,.77,.08,white);
    }
  }
  for(let index=1;index<stations.length-2;index+=3) {
    const start=stations[index](0);
    if(start[0]<417 || start[0]>529&&start[0]<1158) line(start,stations[index+1](0),.75,.78,.1,0xffdc7f);
  }
  box(474,490.5,.75,78,13,.39,asphalt);
  // 校门外中央花坛岛：分隔进出车道，配低矮灌木
  box(474,492,.78,22,6,.5,0x8ab26b);
  for(let index=0;index<15;index++) {
    const left=464+index*1.42;
    put(crown,foliage[index%foliage.length],left,1.67,492+Math.sin(index),1.32,.75+index%3*.13,1.4,index);
  }
  for(const side of [-1,1]) box(474+side*39,492,.76,14,7,.36,asphalt,-side*.55);
  for(const left of [418,531]) {
    for(let depth=496;depth<515;depth+=3) box(left,depth,.79,9,1.65,.09,white);
  }
  box(474,527.6,0,104,24,.48,0x95938b);
  for(let row=0;row<12;row++) for(let col=0;col<26;col++) {
    box(424+col*4,516.6+row*2,.05,3.95,1.95,.46,(col+row)%3?0xc9c6bd:0xbdbbb4);
  }
  for(let left=151;left<1090;left+=42) {
    if((left>413&&left<537)||(left>638&&left<690)) continue;
    put(round,dark,left,6.7,493,.32,12.8,.32);
    box(left,495,13,.6,4.6,.5,dark);
    put(bulbs,white,left,13,497,1.3,.75,2.8);
    put(pools,0xffc574,left,.94,500,27,1,24);
  }
  // 升旗广场：操场最东侧（跑道东移后同步东移到 1072，避开跑道）
  const flagX=1072;
  box(flagX,302,0.2,22,34,0.5,0xc9c3b6);
  box(flagX,302,0.7,22,34,0.12,0xe3ddd0);
  for(const sz of [-1,1]) for(const sx of [-1,1]) {
    box(flagX+sx*8.5,302+sz*12,0.82,4,5,.3,0xd9d2c0);
    put(round,0x6aa85e,flagX+sx*8.5,1.55,302+sz*12,1.1,1.5,1.1);
  }
  box(flagX,302,0.82,10,10,.7,0xf1efe8);
  box(flagX,302,1.52,6.5,6.5,.35,0xe6e2d8);
  put(round,0xf4f4ef,flagX,13.5,302,.5,25,.5);
  box(flagX+3.3,302,24.2,6.2,.25,3.6,0xea4438);
  // 运动场与篮球场地坪加正式台基（原先是有高度的无厚度平面，低角度看像悬空贴纸）
  box(968,305,0,174,306,1.2,lawn,.055);
  box(812,406,0,100,112,1.2,path);
  addSports(campus);
  // 看台（对照视频、用户标注与主席台照片）：南北两侧看台 + 中间主席台，二者之间各留一道可穿行的过道
  const stand={x:870,z:300,length:188,angle:.055};
  const cosA=Math.cos(stand.angle), sinA=Math.sin(stand.angle);
  const S=(dx,along,base,wx,lz,hy,color)=>box(stand.x+dx*cosA+along*sinA,stand.z-dx*sinA+along*cosA,base,wx,lz,hy,color,stand.angle);
  const sideLen=47, sideMid=70.5;
  // 两侧看台 8 级台阶（中间主席台与过道处断开）
  for(let row=0;row<8;row++) {
    const dx=8.6-row*2.4;
    for(const sign of [-1,1]) S(dx,sign*sideMid,0,2.5,sideLen,1.2+row*1.0,row%2?0xd9e9f1:0xc4dce8);
  }
  function membrane(center,half,level) {
    const world=(across,along,high)=>[stand.x+across*cosA+along*sinA,high,stand.z-across*sinA+along*cosA];
    const surface=(across,along)=>world(across*10,center+along*half,level+3.3*(1-Math.abs(along)**1.45)+1.4*across*across+.8*across);
    fabric(surface,0xfffaf0);
    for(const sign of [-1,1]) {
      const along=center+sign*half;
      const peak=world(-9.5,along,level+5.2);
      beam(world(-9.5,along,0),peak,.45,0x465362);
      beam(peak,surface(.95,sign),.23,0x526273);
      beam(peak,surface(-.55,0),.2,0x526273);
      beam(surface(-1,sign),surface(1,sign),.2,0x9ba9b1);
    }
  }
  for(const sign of [-1,1]) {
    S(-10,sign*sideMid,0,1.3,sideLen,9.6,0xe9ecec);
    for(const along of [sign*58.75,sign*82.25]) membrane(along,11.75,10.5);
    S(-10.8,sign*sideMid,8.25,.35,sideLen,1.35,0xc9403a);
  }
  // 两道可穿行的过道（along = ±43，宽 8）：台阶式通道 + 两侧扶手立柱
  for(const along of [-43,43]) {
    for(let row=0;row<8;row++) {
      const dx=8.6-row*2.4, h=1.2+row*1.0;
      S(dx,along,0,2.4,7.6,h,0xd2d6d8);
      for(const edge of [-3.7,3.7]) {
        put(round,0xdfe3e5,stand.x+dx*cosA+(along+edge)*sinA,h+0.45,stand.z-dx*sinA+(along+edge)*cosA,.16,0.9,.16);
      }
    }
  }
  // 主席台（中间 78 长）：灰白板墙舞台 + 红毯台面 + 背板横幅 + 钢柱与三连膜结构山墙顶
  const rosHalf=39;
  S(-0.85,0,0,15.7,rosHalf*2,1.6,0xd7dbde);
  S(-0.85,0,1.6,15.7,rosHalf*2,.12,0xb23a35);
  for(const along of [-20,20]) S(7.06,along,0.45,10,.25,1.0,0x3e86b8);
  S(-8.65,0,1.6,.4,rosHalf*2,3.8,0xbfd7e8);
  const banner=document.createElement('canvas');
  banner.width=1024;
  banner.height=96;
  const bb=banner.getContext('2d');
  bb.fillStyle='#c93a33';
  bb.fillRect(0,0,1024,96);
  bb.fillStyle='#fff6e8';
  bb.font='bold 56px "Microsoft YaHei", sans-serif';
  bb.textAlign='center';
  bb.textBaseline='middle';
  bb.fillText('苍南县灵溪中学（三禾高中）',512,50);
  const bannerMap=new THREE.CanvasTexture(banner);
  bannerMap.colorSpace=THREE.SRGBColorSpace;
  const bannerMesh=new THREE.Mesh(new THREE.PlaneGeometry(62,2.4),new THREE.MeshBasicMaterial({map:bannerMap}));
  bannerMesh.rotation.y=stand.angle+Math.PI/2;
  bannerMesh.position.set(stand.x-8.35*cosA,4.2,stand.z+8.35*sinA);
  campus.add(bannerMesh);
  for(const along of [-26,0,26]) membrane(along,13,9.5);
  // 排球场北侧、看台北端旁的石砖地（用户蓝框：操场北侧那块）
  box(846.5,202,0.25,55,18,0.4,0xd6d1c5);
  {
    const northTex=stoneMap.clone();
    northTex.needsUpdate=true;
    northTex.repeat.set(55/4,18/4);
    const northPave=new THREE.Mesh(new THREE.PlaneGeometry(55,18),new THREE.MeshStandardMaterial({map:northTex,roughness:.92}));
    northPave.rotation.x=-Math.PI/2;
    northPave.position.set(846.5,0.66,202);
    northPave.receiveShadow=true;
    campus.add(northPave);
  }
  // 看台与球场/小足球场之间的铺装：排球场—篮球场之间的横向步道 + 看台南端—小足球场之间的步道小广场
  box(840.5,346,0.25,41,8,0.4,0xd6d1c5);
  box(873,413.5,0.25,22,33,0.4,0xd6d1c5);
  // 篮球场篮架：每片球场两端各一个（立柱 + 白色篮板 + 橙色篮筐）
  for(const cx of [780,812,844]) for(const cz of [379,433]) for(const end of [-1,1]) {
    const hz=cz+end*22;
    put(round,0x2f7d52,cx,2.35,hz,.16,2.3,.16);
    box(cx,hz-end*.35,3.0,2.2,.16,1.3,0xf7f7f2);
    box(cx,hz-end*1.0,2.78,1.1,.9,.1,0xe86a3c);
  }
  // 篮球场围网：四周立柱 + 上中下横杆（视频里球场被高围网包住）
  const courtH=4.6;
  function fenceRun(x0,z0,x1,z1) {
    const pieces=Math.max(1,Math.round(Math.hypot(x1-x0,z1-z0)/13));
    for(let i=0;i<=pieces;i++) {
      const t=i/pieces;
      put(round,0x8c98a0,x0+(x1-x0)*t,courtH/2,z0+(z1-z0)*t,.22,courtH,.22);
    }
    line([x0,z0],[x1,z1],.16,courtH-.25,.2,0xdfe5e8);
    line([x0,z0],[x1,z1],.14,2.2,.14,0xdfe5e8);
    line([x0,z0],[x1,z1],.12,.35,.16,0xdfe5e8);
  }
  // 按用户指正：6 片球场里只有东北角（靠看台）那片不拦，其余 5 片全围起来；蓝线 L 正是这 5 片围栏的缺口边
  fenceRun(765,349,828,349);
  fenceRun(765,349,765,463);
  fenceRun(765,463,861,463);
  fenceRun(861,406,861,463);
  fenceRun(828,349,828,406);
  fenceRun(828,406,861,406);
  // 3 片排球场（无围栏、无停车）：红色台基 + 排球场东侧的灰白石砖铺装
  box(831.5,276,0,21,130,1.2,0x8f3a37);
  box(852.5,276,0.25,19,132,0.4,0xd6d1c5);
  {
    const stripTex=stoneMap.clone();
    stripTex.needsUpdate=true;
    stripTex.repeat.set(4.75,33);
    const stripPave=new THREE.Mesh(new THREE.PlaneGeometry(19,132),new THREE.MeshStandardMaterial({map:stripTex,roughness:.92}));
    stripPave.rotation.x=-Math.PI/2;
    stripPave.position.set(852.5,0.66,276);
    stripPave.receiveShadow=true;
    campus.add(stripPave);
  }
  // 东南角小足球场：紧贴篮球场东侧，西边共用篮球场围栏（x=861, z 431~463），其余三边自围
  box(873,447,0,22,32,1.2,0x8f3a37);
  fenceRun(862,431,884,431);
  fenceRun(884,431,884,463);
  fenceRun(862,463,884,463);
  function tree(left,depth,size=6,force=false) {
    if(!force&&left>311&&left<376&&depth>309&&depth<324) return;
    if(!force&&left>410&&left<440&&depth>383&&depth<410) return;
    if(!force&&onRiver(left,depth,size*.65)) return;
    if(!force&&((left>1056&&left<1090&&depth>281&&depth<323)||(left>861&&left<890&&depth>429&&depth<474)||(left>797&&left<825&&depth>139&&depth<161)||(left>818&&left<876&&depth>192&&depth<212))) return;
    const tall=random()<.22;
    const high=size*(tall?1.7+random()*.5:1.3+random()*.7);
    put(round,0x886847,left,high/2,depth,size*.16,high,size*.16);
    if(tall) put(cypress,foliage[Math.floor(random()*foliage.length)],left,high+size*.35,depth,size*.62,size*2.1,size*.62,random()*4);
    else put(crown,foliage[Math.floor(random()*foliage.length)],left,high,depth,size,high*.75,size,random()*4);
    put(round,0x709f60,left+1,.27,depth+1,size*.94,.28,size*.88);
  }
  function grove(start,end,spacing=13,size=6) {
    const count=Math.ceil(Math.hypot(end[0]-start[0],end[1]-start[1])/spacing);
    for(let index=0;index<count;index++) {
      const step=index/count;
      if(random()<.07) continue;
      tree(start[0]+step*(end[0]-start[0])+random()*4-.5,start[1]+step*(end[1]-start[1])+random()*4-.5,size*(.62+random()*.78));
    }
  }
  for(const [x,z,size] of [[612,376,5.5],[628,373,6.5],[644,379,5],[620,382,4.5],[637,384,5.5]]) tree(x,z,size,true);
  function ironFence(start,end,masonry=false) {
    const span=Math.hypot(end[0]-start[0],end[1]-start[1]);
    const bays=Math.ceil(span/11),iron=0x304048;
    line(start,end,1.28,0,.9,0xb4b3a9);
    for(const level of [1.2,3.65,4.12]) line(start,end,.2,level,.18,iron);
    for(let post=0;post<=bays*10;post++) {
      const step=post/(bays*10),left=start[0]+(end[0]-start[0])*step,depth=start[1]+(end[1]-start[1])*step;
      if(masonry&&post%10===0) {
        box(left,depth,.88,1.35,1.45,4.3,0x888e8b);
        box(left,depth,5.18,1.6,1.7,.32,0xd6d9d6);
      } else if(post%10===0) {
        box(left,depth,.88,.56,.56,3.99,iron);
        box(left,depth,4.87,.82,.82,.18,0x56636a);
      } else box(left,depth,.88,.14,.14,3.7,iron);
    }
    solids.push([(start[0]+end[0])/2,(start[1]+end[1])/2,span/2+.5,1.1,(end[0]-start[0])/span,(start[1]-end[1])/span,true]);
  }
  boundary.forEach((point,index)=>{
    const end=boundary[(index+1)%boundary.length];
    if(index===12) {
      const southEdge=[point,[665,490],[665,435],[526,435],[526,462]];
      for(let segment=1;segment<southEdge.length;segment++) ironFence(southEdge[segment-1],southEdge[segment]);
      return;
    }
    if(index===13) {
      ironFence([421,469],[421,dormFence],true);
      ironFence([421,dormFence],[80,dormFence],true);
      ironFence([80,dormFence],[67,462],true);
      grove([84,453],[340,453],11,5.1);
      return;
    }
    if(index===14) {
      ironFence([49,444],end);
      return;
    }
    if(index===6) {
      // 北墙在 x=811 处开小门：墙分两段画，门在下方单独建
      ironFence(point,[803,147.9]);
      ironFence([819,148.1],end);
      grove([point[0]*.98+11,point[1]*.95+14],[end[0]*.98+11,end[1]*.95+14],10,7.6);
      return;
    }
    ironFence(point,end);
    grove([point[0]*.98+11,point[1]*.95+14],[end[0]*.98+11,end[1]*.95+14],10,7.6);
  });
  grove([533,421],[654,428],15,3.5);
  grove([189,518],[419,518],23,4);
  grove([545,518],[1136,518],23,4);
  for(const [start,end,space,size] of [
    [[116,315],[385,315]],[[256,181],[255,330],15,4],[[279,182],[279,316],14,4],[[432,357],[432,415],11,4],[[622,317],[799,317],15,4],[[399,174],[800,174],11,7],[[302,166],[376,166]],[[581,357],[632,390],10,5],[[662,355],[662,426],12,4],[[606,347],[654,358],11,5],[[768,475],[856,475],10,6],[[827,170],[831,202],12,5],[[651,247],[743,247],17,5],[[652,273],[744,273],17,5],[[447,245],[482,245],15,4],[[446,274],[482,274],15,4],[[200,166],[250,166]],[[520,209],[520,276]],[[596,212],[595,282]],[[137,183],[235,183]],[[368,119],[403,129]]
  ]) grove(start,end,space,size);
  // 低矮绿化：广场边缘、主路北侧、池岸与楼基（对照航拍里成片的灌木与花境）
  hedge(425.5,352,425.5,383,3.1,1.9,1.16);
  hedge(425.5,411,425.5,439,3.1,1.9,1.16);
  hedge(520.5,352,520.5,365,3.1,1.9,1.16);
  hedge(520.5,399,520.5,444,3.1,1.9,1.16);
  hedge(410,321,442,321,3,1.7);
  hedge(478,321,510,321,3,1.7);
  hedge(620,321,660,321,3.6,1.7);
  hedge(706,321,790,321,3.6,1.7);
  hedge(516,418,516,444,3.4,1.7);
  hedge(180,162,258,162,3.4,1.7);
  hedge(300,162,330,162,3.4,1.7);
  hedge(365,162,410,162,3.4,1.7);
  hedge(531,432,659,432,3.8,1.65);
  for(const [start,end,depth] of [[119,536,322],[610,800,322],[434,514,449],[615,797,202],[110,330,440]]) {
    for(let position=start;position<=end;position+=39) {
      const left=depth===322&&position===470?476:depth===322&&position===509?496:position;
      put(round,0x536171,left,5.2,depth,.21,10.4,.21);
      box(left,depth+1.5,10.25,.42,3.6,.44,dark);
      put(bulbs,white,left,10.12,depth+3,.98,.58,2.1);
      put(pools,0xffc471,left,1.38,depth+5,22,1,22);
    }
  }
  const bounds=instanceBounds.clone();
  for(const [left,depth] of baseOutline) bounds.expandByPoint(scratch.min.set(left,0,depth));
  bounds.translate(campus.position);
  campus.userData.bounds=bounds;
  // 只索引原场景构件，远景和动态车流不参与破碎。
  const counts=new Map(Array.from(batches,([geometry,items])=>[geometry,items.length]));
  damage.panels=campus.children.filter(o=>o.isMesh&&!o.isInstancedMesh&&
    ['PlaneGeometry','BoxGeometry'].includes(o.geometry.type)&&(o.position.y>2||o.userData.fabric));
  addSurroundings(campus,{street,eastRoad,random,grove,line,put,boundary});
  const lights=[];
  const falloff=document.createElement('canvas');
  falloff.width=falloff.height=64;
  const brush=falloff.getContext('2d');
  const radial=brush.createRadialGradient(32,32,0,32,32,32);
  radial.addColorStop(0,'#fff');
  radial.addColorStop(.5,'#ffffff60');
  radial.addColorStop(1,'#ffffff00');
  brush.fillStyle=radial;
  brush.fillRect(0,0,64,64);
  const groundLight=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(falloff),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  for(const [geometry,items] of batches) {
    const material=geometry===pools?groundLight:new THREE.MeshStandardMaterial({roughness:.94,flatShading:geometry===crown||geometry===cypress});
    if(geometry===windows||geometry===bulbs) {
      material.emissive.set(geometry===windows?0xffba69:0xffecad);
      lights.push([material,geometry===windows?.82:2.6]);
    }
    const mesh=new THREE.InstancedMesh(geometry,material,items.length);
    items.forEach(([matrix,color],index)=>{mesh.setMatrixAt(index,matrix);mesh.setColorAt(index,color);});
    mesh.castShadow=mesh.receiveShadow=geometry!==pools;
    if(counts.has(geometry)&&geometry!==pools) {
      const kind=geometry===round?'pole':geometry===steel?'steel':geometry===windows?'glass':
        geometry===crown||geometry===cypress?'leaf':geometry===bulbs?'lamp':'box';
      damage.batches.push({mesh,kind,count:counts.get(geometry)});
    }
    campus.add(mesh);
  }
  function setNight(amount) {
    traffic.setNight(amount);
    for(const [material,power] of lights) material.emissiveIntensity=power*amount;
    groundLight.opacity=amount*.53;
    groundLight.visible=amount>0;
  }
  function ground(left,depth) {
    let inside=false;
    for(let index=0;index<baseOutline.length;index++) {
      const [start,near]=baseOutline[index], [end,far]=baseOutline[(index+1)%baseOutline.length];
      if((near>depth)!==(far>depth)&&left<start+(end-start)*(depth-near)/(far-near)) inside=!inside;
    }
    if(!inside) return null;
    if(damage.blocks?.(left,depth)) return null;
    for(const [center,row,halfWidth,halfDepth,cosine,sine,replaceable] of solids) {
      if(replaceable&&damage.blocks) continue;
      const across=left-center,along=depth-row;
      if(Math.abs(across*cosine-along*sine)<halfWidth&&Math.abs(across*sine+along*cosine)<halfDepth) return null;
    }
    if(Math.abs(left-460)<9.95&&depth>=311&&depth<=entranceSteps[0]) {
      return .78+.29*entranceSteps.filter(edge=>depth<=edge).length;
    }
    if(Math.abs(left-270)<6&&Math.abs(depth-196)<24) return 2.48;
    if(Math.abs(left-811)<7&&Math.abs(depth-182)<21) return .7;
    if(left>551&&left<599&&Math.abs(depth-332)<9) return .8;
    if(left>551&&left<599&&Math.abs(depth-332)<10.5) return null;
    if(left>=516&&left<=605&&Math.abs(depth-297)<5.3) {
      if(left>=543&&left<=593&&Math.abs(depth-297)>3.8) return null;
      return galleryBase;
    }
    const terrace=terracePosition(left,depth);
    if(terrace) {
      if(terrace.radius<railRadius+1.1||Math.abs(terrace.angle)>terraceSpan-.02) return null;
      return stepHeight(Math.min(stepCount,Math.floor((terraceRadius-terrace.radius)/tread)));
    }
    if(left>=517&&left<536&&depth>=348&&depth<=416&&!onRiver(left,depth,0)) return 1.16;
    if(onRiver(left,depth,.7)) return null;
    if(left>462&&left<486&&depth>488&&depth<496) return null;
    if(left>413&&left<430&&depth>386&&depth<408) return 1.19;
    if(left>430&&left<517&&depth>345&&depth<496) return 1.18;
    if((Math.abs(left-968)<87&&Math.abs(depth-305)<153)||
      (Math.abs(left-812)<50&&Math.abs(depth-406)<56)) return 1.26;
    return depth>515?.51:.78;
  }
  return {bounds,setNight,ground,traffic,campus,damage};
}
