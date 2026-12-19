import * as THREE from 'three';

function farmland(random) {
  const sheet=document.createElement('canvas');
  const size=2048;
  sheet.width=sheet.height=size;
  const brush=sheet.getContext('2d');
  const crops=['#a3bf97','#b2c799','#96ba98','#b8cb9f','#9bbd8c','#bac88f','#8eb599','#afc79b'];
  brush.fillStyle='#8aaa85';
  brush.fillRect(0,0,size,size);
  for(let top=0;top<size;) {
    const height=size-top<245?size-top:90+Math.floor(random()*112);
    const shear=(random()-.5)*.46;
    brush.save();
    brush.translate(0,top);
    brush.transform(1,0,shear,1,0,0);
    for(let left=-120;left<size+120;) {
      const width=54+Math.floor(random()*167);
      brush.save();
      brush.translate(left,0);
      brush.fillStyle=crops[Math.floor(random()*crops.length)];
      brush.fillRect(2,2,width-4,height-4);
      const vertical=random()<.6, spacing=4+random()*6;
      brush.fillStyle='rgba(242,244,202,.075)';
      for(let offset=5;offset<(vertical?width:height)-4;offset+=spacing) {
        if(vertical) brush.fillRect(offset,3,1.6,height-6);
        else brush.fillRect(3,offset,width-6,1.6);
      }
      if(random()<.19) {
        brush.fillStyle='#c6c599';
        brush.fillRect(-1,0,3,height);
      }
      brush.restore();
      left+=width;
    }
    brush.restore();
    if(random()<.4) {
      brush.fillStyle='#c8c69c';
      brush.fillRect(0,top,size,3);
    }
    top+=height;
  }
  const map=new THREE.CanvasTexture(sheet);
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.repeat.setScalar(100000/2560);
  map.rotation=-.09;
  map.anisotropy=4;
  return map;
}

export function addSurroundings(campus,{street,eastRoad,random,grove,line,put,boundary}) {
  const outline=new THREE.Shape([[-50000,-50000],[50000,-50000],[50000,50000],[-50000,50000]].map(([left,top])=>new THREE.Vector2(left,top)));
  outline.holes.push(new THREE.Path(boundary.map(([left,depth])=>new THREE.Vector2(left-564,290-depth))));
  const ground=new THREE.ShapeGeometry(outline);
  const {position,uv}=ground.attributes;
  for(let index=0;index<position.count;index++) uv.setXY(index,position.getX(index)/100000+.5,position.getY(index)/100000+.5);
  const plain=new THREE.Mesh(ground,
    new THREE.MeshStandardMaterial({map:farmland(random),roughness:1}));
  plain.rotation.x=-Math.PI/2;
  plain.position.set(564,-.08,290);
  plain.receiveShadow=true;
  campus.add(plain);

  function extend(route,end,width,color) {
    const origin=route.getPointAt(end);
    const tangent=route.getTangentAt(end).multiplyScalar(end?1:-1);
    const point=(distance,offset=0)=>[origin.x+distance*tangent.x-offset*tangent.z,origin.z+distance*tangent.z+offset*tangent.x];
    for(let start=0;start<40000;start+=1000) {
      const finish=start+1000;
      line(point(start-.6),point(finish),width+(width===21?9:8),-.1,.45,0xd2d0c7);
      line(point(start-.6),point(finish),width,.35,.36,color);
      for(const side of [-1,1]) {
        const edge=side*(width/2-.8);
        line(point(start,edge),point(finish,edge),.45,.72,.06,0xf0eee1);
      }
    }
    for(const side of [-1,1]) {
      const verge=side*(width/2+11);
      grove(point(end?36:18,verge),point(645,verge),21,5.6);
    }
    for(let distance=4;distance<1900;distance+=16) line(point(distance),point(distance+5),.56,.73,.06,0xffdc7f);
  }
  for(const end of [0,1]) {
    extend(street,end,21,0x667888);
    extend(eastRoad,end,14,0x677784);
  }

  function lane(points,width) {
    for(let index=1;index<points.length;index++) {
      line(points[index-1],points[index],width+3,-.09,.12,0x8daa78);
      line(points[index-1],points[index],width,.03,.12,0xd1ccab);
    }
  }
  lane([[151,43],[258,40],[411,72],[544,117],[810,123],[953,116],[1060,79]],6);
  lane([[811,150],[810,123],[819,-5],[806,-260],[773,-646]],7);
  lane([[529,112],[524,-66],[555,-325]],5);
  lane([[-321,-402],[555,-325],[806,-260],[984,-194]],5);
  lane([[402,520],[398,551],[356,807],[332,1210]],8);
  lane([[395,567],[576,555],[812,556],[1183,552]],5);
  lane([[812,556],[837,861],[829,1141]],6);
  lane([[-591,1315],[332,1210],[829,1141],[1309,1110]],5);

  const tunnel=new THREE.CylinderGeometry(1,1,1,8,1,false,-Math.PI/2,Math.PI).rotateX(-Math.PI/2);
  for(const [left,depth,count,length,angle] of [
    [20,60,7,112,.16],[176,-28,12,94,.18],[467,38,4,84,1.48],
    [588,17,5,88,1.55],[713,-28,8,149,1.52],[963,85,3,76,1.48],
    [-96,195,7,104,.15],[685,639,7,125,-.11],[1090,627,4,111,-.15]
  ]) {
    for(let index=0;index<count;index++) {
      const offset=index*16;
      put(tunnel,index%3?0xb2c5bf:0xa6bcb6,left+offset*Math.cos(angle),-.09,depth-offset*Math.sin(angle),7.45,5,length,angle);
    }
  }
  for(const [start,end,spacing,size] of [
    [[21,362],[53,142],12,7],[[130,135],[155,12],15,6],[[277,34],[397,58],14,6],
    [[549,128],[795,135],12,6],[[830,133],[1020,120],10,7],[[887,104],[891,-100],13,7],
    [[392,49],[414,-164],11,6],[[1075,37],[1197,463],13,7],[[1210,120],[1305,457],12,8],
    [[36,488],[122,537],13,6],[[121,539],[397,538],14,6],[[549,538],[1148,535],15,6],
    [[414,580],[373,803],13,6],[[827,573],[848,740],12,7],[[40,681],[306,645],12,8]
  ]) grove(start,end,spacing,size);

  const thicket=new THREE.IcosahedronGeometry(1,0);
  for(const [left,depth] of [
    [-166,6],[-264,259],[-610,128],[-433,717],[-153,817],[44,684],[321,982],
    [263,-143],[13,-338],[548,-278],[826,-245],[1180,-112],[1325,378],[1575,7],
    [965,764],[1205,1042],[1640,661],[1955,987],[710,1192],[66,1504],[-592,1356]
  ]) {
    for(let index=0;index<38;index++) {
      const radius=7+random()*10;
      const across=(random()+random()-1)*95,along=(random()+random()-1)*50;
      put(thicket,index%2?0x66976b:0x76a26f,left+across,3,depth+along,radius,radius*.83,radius,random()*6);
    }
  }
}
