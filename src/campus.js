import * as THREE from 'three';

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
  surface(951,308,170,302,.17,brush=>{
    function oval(inset,color) {
      brush.beginPath();
      brush.roundRect(inset,inset,170-inset*2,302-inset*2,85-inset);
      if(color){brush.fillStyle=color;brush.fill();} else brush.stroke();
    }
    oval(0,'#cf5b43');oval(20,'#70ae57');
    for(let lane=0;lane<9;lane++) oval(2+lane*2.25);
    for(let band=0;band<12;band++) {
      brush.fillStyle=band%2?'#7fbb5d':'#70b45d';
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
  surface(818,406,96,108,0,brush=>{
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
}

export function buildCampus(scene) {
  const campus = new THREE.Group();
  campus.position.set(-564, 0, -290);
  scene.add(campus);
  // 累积所有实例的包围盒，相机取景据此自动适配，模型改动后不必手调视野常数。
  const bounds = new THREE.Box3();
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
  const crown = new THREE.IcosahedronGeometry(1, 1);
  const round = new THREE.CylinderGeometry(1, 1, 1, 16);
  const batches = new Map();
  const dummy = new THREE.Object3D();
  let seed = 3524;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function put(geometry, color, left, level, depth, width, height, length, angle = 0) {
    if (!batches.has(geometry)) batches.set(geometry, []);
    dummy.position.set(left, level, depth);
    dummy.scale.set(width, height, length);
    dummy.rotation.set(0, angle, 0);
    dummy.updateMatrix();
    batches.get(geometry).push([dummy.matrix.clone(), new THREE.Color(color)]);
    bounds.union(scratch.copy(unitBox(geometry)).applyMatrix4(dummy.matrix));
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
  const boundary = [[40,435],[93,169],[149,165],[165,67],[259,62],[411,97],[548,143],[830,149],[1002,140],[1018,152],[1080,443],[1068,469],[854,491],[157,490],[76,471]];
  const baseOutline=[...boundary.slice(0,12),[1101,487],[1101,523],[160,523],[110,516],[62,492],[22,467],[12,464],[12,426]];
  shape(baseOutline,-19,11,0xe1e8e6,3);
  shape(baseOutline,-6,5,0x8cb575,1);
  const path = 0xede6d7, asphalt = 0xa0acb3, lawn = 0x96c776, dark = 0x50677a;
  function road(start,end,width=12) {
    line(start,end,width+5,0,0.36,path);
    line(start,end,width,0.36,0.35,asphalt);
  }
  road([98,332],[847,332],16);
  road([270,94],[270,173]);
  road([270,219],[270,450]);
  road([106,447],[425,447]);
  road([92,320],[75,447],10);
  road([204,330],[204,448],10);
  road([339,331],[339,447],9);
  road([390,221],[390,331],11);
  road([474,330],[474,487],26);
  road([811,193],[811,345]);
  road([676,333],[676,422]);
  road([757,332],[757,460],9);
  road([511,448],[631,448],11);
  road([692,448],[757,448],11);
  road([111,201],[254,201],8);
  road([111,260],[270,260],7);
  road([76,385],[338,385],8);
  road([390,218],[390,222],11);
  road([405,199],[539,199],6);
  road([601,196],[811,196],6);
  road([119,207],[98,334],9);
  road([536,199],[536,331],7);
  road([599,196],[599,331],5);
  for(let left=110;left<810;left+=16) box(left,332,0.72,8,0.9,0.1,0xfff8db);
  box(473,397,0.77,99,101,0.38,path);
  box(473,464,0.76,79,51,0.38,0xd9d9d4);
  for(let left=441;left<507;left+=6) box(left,437,1.16,3,10,0.12,0xffffff);
  box(574,467,0.1,112,26,0.6,asphalt);
  for(let left=521;left<629;left+=7) {
    box(left,463,0.71,0.6,15,0.1,0xffffff);
    if(random()>0.49){
      box(left+3.5,463,0.8,5,10,2.1,random()>.3?0xf9f8ee:dark);
      box(left+3.5,463,2.9,4.5,5,1.5,0x7c97a8);
    }
  }
  const cream=0xfff3d9, white=0xfffcf2, accent=0xc06b50, glass=0x48647a;
  function block(left,depth,width,length,floors,style='regular',vertical=false) {
    const storey=7.45, height=floors*storey, angle=vertical?Math.PI/2:0;
    function part(offset,front,base,span,thick,tall,color) {
      box(left+(vertical?front:offset),depth+(vertical?-offset:front),base,span,thick,tall,color,angle);
    }
    part(0,0,0,width+7,length+7,1.1,path);
    part(0,0,1,width,length,height,cream);
    part(0,0,height+1,width+1.6,length+1.6,1.1,white);
    part(0,0,height+2.15,width-1,length-1,0.35,0x96a2aa);
    const count=Math.max(2, Math.round((width-5)/8.8));
    const unit=(width-5)/count;
    for(const side of [-1,1]) {
      const front=side*length/2;
      part(0,front,height+2,width,1,1.75,white);
      part(side*width/2,0,height+2,1,length,1.75,white);
      for(let floor=0;floor<floors;floor++) {
        const base=1+storey*floor;
        const open=side===1 && style==='court';
        part(0,front,base+1.35,width-4,0.38,4.85,glass);
        part(0,front+side*0.46,base+0.35,width-2,open?3.2:1.15,1.2,white);
        for(let bay=0;bay<count;bay++) {
          const offset=(bay-(count-1)/2)*unit;
          part(offset-unit*0.455,front+side*0.47,base+1.45,unit*0.22,1.2,5.7,bay%3===1&&style!=='hall'?accent:cream);
          part(offset+unit*.1,front+side*0.3,base+1.5,0.4,.55,4.8,0xd8e1de);
          if(open) part(offset,front+side*1.77,base+1.4,unit,0.48,1.7,0xd1d7d5);
        }
        for(const end of [-1,1]) part(side*width/2,end*length*.27,base+1.6,0.45,2.3,4.5,glass);
      }
      part(side*(width/2-1.8),front,1,3.7,2.1,height+1,white);
    }
    if(width>44) {
      for(const side of [-1,1]) {
        const offset=side*(width/2-10);
        part(offset, -length*.19, height+2.5, 10,6,3.3,0xe2e3df);
        part(offset, -length*.19, height+5.8, 11,6.7,.6,white);
      }
    }
  }
  for(const [left,depth] of [[137,353],[137,415],[269,353],[269,415],[184,226],[184,286],[214,131]]) {
    block(left,depth,left===214?82:107,18,6);
  }
  block(339,135,80,35,3,'hall');
  block(328,266,84,84,3,'hall');
  block(384,387,57,72,3,'hall');
  function court(left, width, length) {
    const depth=260;
    box(left,depth,0,width,length,0.5,path);
    box(left,depth,0.5,width-49,length-50,0.25,lawn);
    box(left,depth,0.76,width-49,5,.15,path);
    box(left,depth,0.76,6,length-50,.15,path);
    for(const side of [-1,1]) {
      block(left, depth+side*(length/2-10),width,20,5,'court');
      block(left+side*(width/2-9),depth,length-40,18,5,'court',true);
    }
  }
  court(460,112,102);
  court(700,190,102);
  for(const left of [421,499]) for(const depth of [224,296]) {
    box(left,depth,1,21,31,42,cream);
    box(left,depth,43,22,32,1,white);
    box(left,depth,44,19,29,.3,0x929ea3);
    box(left,depth+15.6,4,6,1,35,glass);
  }
  for(const level of [9,17]) {
    box(560,297,level,90,10,1.35,white);
    box(560,301,level+1.35,90,1,2.3,cream);
  }
  for(const left of [522,532,542,593,603]) box(left,297,0,1.8,9,17,white);
  box(560,297,24,90,11,1.5,white);
  box(727,390,0,79,81,1.3,path);
  box(727,390,1,74,76,21,0xbac6cd);
  for(const side of [-1,1]) {
    const roof=new THREE.Mesh(new THREE.BoxGeometry(40,1.8,81),new THREE.MeshStandardMaterial({color:0x758ca4}));
    roof.rotation.z=-side*.19;
    roof.position.set(727+side*19,25,390);
    roof.castShadow=roof.receiveShadow=true;
    campus.add(roof);
    box(727,390+side*38,13,53,1,7,glass);
    for(let depth=355;depth<429;depth+=9) box(727+side*37,depth,2,1.1,1.8,20,white);
  }
  box(727,390,22,37,76,3,0xa6b7c9);
  box(727,390,25,16,76,2.2,0xa6b7c9);
  for(const left of [436,512]) {
    box(left,463,1,18,21,8,cream);
    box(left,463,9,20,23,1.8,dark);
    box(left,474,3,14,.6,4,glass);
    box(left,476,1,5,6,16,white);
  }
  box(474,476,16,85,8,2.2,dark);
  box(474,478,13,56,4,4.5,cream);
  const sign=document.createElement('canvas');
  sign.width=1024;
  sign.height=96;
  const lettering=sign.getContext('2d');
  lettering.fillStyle='#fff3d9';
  lettering.fillRect(0,0,1024,96);
  lettering.fillStyle='#993732';
  lettering.font='bold 73px "Microsoft YaHei", sans-serif';
  lettering.textAlign='center';
  lettering.fillText('灵 溪 中 学  ·  三 禾 高 中',512,75);
  const signMap=new THREE.CanvasTexture(sign);
  signMap.colorSpace=THREE.SRGBColorSpace;
  const plaque=new THREE.Mesh(new THREE.PlaneGeometry(46,4.35),new THREE.MeshBasicMaterial({map:signMap}));
  // 匾额必须落在门头板前表面（z=480）之外，否则上半截会被门头板吞掉。
  plaque.position.set(474,15.25,480.05);
  campus.add(plaque);
  for(const left of [468,474,480]) put(round,0xf2f2e9,left,14,371,.52,27,.52);
  box(474,371,0,22,8,2,0xb7b8b5);
  box(478,371,23,8,.45,5,0xea4438);
  function curve(points,closed=false) {
    return new THREE.CatmullRomCurve3(points.map(([left,depth])=>new THREE.Vector3(left,0,depth)),closed);
  }
  const bank=curve([
    [131,161],[156,162],[221,174],[291,190],[374,190],[446,177],[499,176],
    [566,190],[636,175],[717,175],[786,176],[858,169],[870,178],[845,188],
    [772,192],[705,187],[633,189],[597,196],[584,208],[586,270],[592,330],
    [597,348],[632,362],[656,377],[656,418],[681,448],[678,467],[677,491],
    [650,491],[645,463],[643,442],[628,419],[574,411],[539,397],[524,379],
    [531,367],[557,360],[553,321],[550,263],[550,219],[540,211],[501,197],
    [448,196],[373,213],[311,216],[257,208],[197,193],[147,183]
  ],true).getSpacedPoints(480).slice(0,-1).map(point=>[point.x,point.z]);
  shape(bank,.02,.5,0x2d8291);
  const edges=bank.map((point,index)=>[point,bank[(index+1)%bank.length]]);
  for(const [start,end] of edges) line(start,end,1.7,.34,.75,0x8a9e85);
  function crossings(depth) {
    const hits=[];
    for(const [[left,near],[right,far]] of edges) {
      if((near>depth)!==(far>depth)) hits.push(left+(depth-near)*(right-left)/(far-near));
    }
    return hits.sort((first,second)=>first-second);
  }
  function onRiver(left,depth,margin) {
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
        const size=.7+random()*.6, level=.55+random()*.4;
        put(pads,leaves[Math.floor(random()*leaves.length)],posX,level,posZ,size,.22,size*.92,random()*6.28);
        if(random()>.07) continue;
        put(round,0x53894d,posX,1.41,posZ,.09,1.68,.09);
        const blossom=random()>.35?0xff92b9:0xffdee1;
        for(let petal=0;petal<5;petal++) {
          const angle=petal*Math.PI*2/5;
          put(crown,blossom,posX+.58*Math.sin(angle),2.35,posZ+.58*Math.cos(angle),.44,.62,.68,angle);
        }
        put(crown,0xffce61,posX,2.78,posZ,.44,.33,.44);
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
  bridge(573,332,62,16);
  bridge(661.5,448,61,11);
  for(let left=546;left<602;left+=16) box(left,332,2.5,8,.9,.1,0xfff8db);

  const street=curve([[16,445],[45,454],[82,482],[125,501],[165,505],[430,505],[614,504],[802,506],[945,504],[1097,505]]);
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
      line(stations[index-1](offset),stations[index](offset),.58,.77,.08,white);
    }
  }
  for(let index=1;index<stations.length-2;index+=3) {
    const start=stations[index](0);
    if(start[0]<417 || start[0]>529) line(start,stations[index+1](0),.75,.78,.1,0xffdc7f);
  }
  box(474,490.5,.75,78,13,.39,asphalt);
  for(const side of [-1,1]) box(474+side*39,492,.76,14,7,.36,asphalt,-side*.55);
  for(const left of [418,531]) {
    for(let depth=496;depth<515;depth+=3) box(left,depth,.79,9,1.65,.09,white);
  }
  for(const [left,depth,color] of [[208,500,0xf9faf7],[338,510,0xb04843],[381,500,dark],[578,510,white],[786,501,0x3f6e88],[955,509,white]]) {
    box(left,depth,1.45,10.4,4.5,2.1,color);
    box(left,depth,3.55,6.4,4.2,1.65,glass);
    box(left,depth,5.2,5.4,4.1,.3,color);
    for(const side of [-1,1]) for(const axle of [-3.2,3.2]) box(left+axle,depth+side*2,.78,1.85,.68,1.7,0x303d47);
  }
  for(let left=151;left<1090;left+=42) {
    if((left>413&&left<537)||(left>638&&left<690)) continue;
    put(round,dark,left,6.7,493,.32,12.8,.32);
    box(left,495,13,.6,4.6,.5,dark);
    box(left,497,12.6,1.3,2.8,.75,white);
  }
  addSports(campus);
  for(let row=0;row<5;row++) box(850+row*3,278,0,3.5,120,9-row*1.5,row%2?0xe7c7a1:white,.17);
  for(const left of [786,818,850]) for(const depth of [354,404,408,458]) {
    const sign=depth===354||depth===408?1:-1;
    box(left,depth,0,0.6,0.6,6,dark);
    box(left,depth+sign*1,6,3.5,.4,2.2,white);
  }
  const foliage=[0x55965c,0x79af54,0x4e986c,0x9fc85f,0x69ad65,0x478a59];
  function tree(left,depth,size=6) {
    if(onRiver(left,depth,size*.65)) return;
    const high=size*(1.3+random()*.7);
    put(round,0x886847,left,high/2,depth,size*.16,high,size*.16);
    put(crown,foliage[Math.floor(random()*foliage.length)],left,high,depth,size,high*.75,size,random()*4);
    put(round,0x709f60,left+1,.27,depth+1,size*.94,.28,size*.88);
  }
  function grove(start,end,spacing=13,size=6) {
    const count=Math.ceil(Math.hypot(end[0]-start[0],end[1]-start[1])/spacing);
    for(let index=0;index<count;index++) {
      const step=index/count;
      tree(start[0]+step*(end[0]-start[0])+random()*3,start[1]+step*(end[1]-start[1])+random()*3,size*(.76+random()*.45));
    }
  }
  boundary.forEach((point,index)=>{
    const end=boundary[(index+1)%boundary.length];
    if(index===12) {
      line(point,[681,490],2,0,4,cream);
      line([645,490],[518,490],2,0,4,cream);
      line([431,490],end,2,0,4,cream);
      return;
    }
    line(point,end,2,0,4,cream);
    grove([point[0]*.98+11,point[1]*.95+14],[end[0]*.98+11,end[1]*.95+14],10,7.6);
  });
  grove([146,484],[423,484],17,4.5);
  grove([526,484],[636,484],17,4.5);
  grove([189,518],[1082,518],23,4);
  for(const [start,end,space,size] of [
    [[100,460],[421,460],10,7],[[103,432],[330,432]],[[116,315],[385,315]],[[132,244],[247,244]],[[132,270],[246,270]],[[104,371],[321,371],12,5],[[110,398],[320,398],14,4],[[256,181],[255,440],15,4],[[279,182],[279,316],14,4],[[432,357],[432,415],11,4],[[622,317],[799,317],15,4],[[399,174],[800,174],11,7],[[302,166],[376,166]],[[581,357],[632,390],10,5],[[528,421],[659,436],10,7],[[654,364],[659,426],10,7],[[606,347],[654,358],11,5],[[645,475],[880,475],10,6],[[827,170],[845,323],12,5],[[651,247],[743,247],17,5],[[652,273],[744,273],17,5],[[447,245],[482,245],15,4],[[446,274],[482,274],15,4],[[200,166],[250,166]],[[520,209],[520,276]],[[596,212],[595,282]],[[137,183],[235,183]],[[368,119],[403,129]]
  ]) grove(start,end,space,size);
  for(const [geometry,items] of batches) {
    const mesh=new THREE.InstancedMesh(geometry,new THREE.MeshStandardMaterial({roughness:.94,flatShading:geometry===crown}),items.length);
    items.forEach(([matrix,color],index)=>{mesh.setMatrixAt(index,matrix);mesh.setColorAt(index,color);});
    mesh.castShadow=mesh.receiveShadow=true;
    campus.add(mesh);
  }
  // 平台由 ExtrudeGeometry 直接加入，不走 put()，按轮廓补进包围盒。
  for(const [left,depth] of baseOutline) {
    bounds.expandByPoint(scratch.min.set(left,-19,depth));
    bounds.expandByPoint(scratch.max.set(left,0,depth));
  }
  bounds.translate(campus.position);
  campus.userData.bounds=bounds;
  return bounds;
}
