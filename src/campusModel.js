import * as THREE from 'three';

export function createCampusModel(scene,centerX,centerZ) {
  const campus = new THREE.Group();
  campus.position.set(-centerX, 0, -centerZ);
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
  const dummy = new THREE.Object3D();
  const solids=[];
  const damage={batches:[],blocks:null};
  let assembly=null;
  let seed = 3524;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function put(geometry, color, left, level, depth, width, height, length, angle = 0, slope = 0) {
    // Give solid building proxies an interior frame. Keep the original outside dimensions
    // and colour, including on rotated wings. Short walls and standalone piers stay solid.
    if(geometry===cubes&&!assembly&&!slope&&width>=8&&length>=8&&height>=7.5) {
      if(level-height/2<2.7)solids.push([left,depth,width/2+.68,length/2+.68,Math.cos(angle),Math.sin(angle),true]);
      const floors=Math.max(1,Math.round(height/7.55)), rise=height/floors;
      const nx=Math.ceil(width/12),nz=Math.ceil(length/12);
      const cos=Math.cos(angle),sin=Math.sin(angle),bottom=level-height/2;
      function part(x,y,z,w,h,d,role) {
        put(cubes,color,left+x*cos+z*sin,bottom+y+h/2,depth-x*sin+z*cos,w,h,d,angle);
        batches.get(cubes).at(-1)[3]=role;
      }
      for(let f=0;f<floors;f++) {
        const y=f*rise;
        for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++) {
          const x=(i/nx-.5)*(width-2.42),z=(j/nz-.5)*(length-2.42);
          part(x,y,z,1.6,rise-.52,1.6,'post');
          // Split slabs midway between columns. Losing an outer row can now
          // bring down the facade bays while the inner row remains intact.
          const dx=(width-2.42)/nx,dz=(length-2.42)/nz;
          const x0=i?x-dx/2:-width/2,x1=i<nx?x+dx/2:width/2;
          const z0=j?z-dz/2:-length/2,z1=j<nz?z+dz/2:length/2;
          part((x0+x1)/2,y+rise-.52,(z0+z1)/2,x1-x0,.52,z1-z0,'slab');
        }
        for(const sign of [-1,1]) {
          part(0,y,sign*(length-.38)/2,width,rise-.52,.38,'skin');
          part(sign*(width-.38)/2,y,0,.38,rise-.52,length-.76,'skin');
        }
      }
      return;
    }
    if((geometry===cubes||geometry===steel||geometry===round)&&level-height/2<2.7&&level+height/2>3.05&&Math.max(width,length)>1.5) {
      solids.push([left,depth,width/2+.68,length/2+.68,Math.cos(angle),Math.sin(angle),true]);
    }
    if (!batches.has(geometry)) batches.set(geometry, []);
    dummy.position.set(left, level, depth);
    dummy.scale.set(width, height, length);
    dummy.rotation.set(0, angle, slope,'YXZ');
    dummy.updateMatrix();
    batches.get(geometry).push([dummy.matrix.clone(), new THREE.Color(color),assembly]);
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
    return mesh;
  }
  // 校园取景范围与步行范围相互独立。
  function finish(baseOutline,traffic,heightAt,addContext,walkOutline=baseOutline) {
    damage.traffic=traffic;
    const bounds=instanceBounds.clone();
    for(const [left,depth] of baseOutline) bounds.expandByPoint(scratch.min.set(left,0,depth));
    bounds.translate(campus.position);
    campus.userData.bounds=bounds;
    // Include surrounding buildings but skip distant vegetation and road geometry.
    const counts=new Map(Array.from(batches,([geometry,items])=>[geometry,items.length]));
    damage.panels=campus.children.filter(o=>o.isMesh&&!o.isInstancedMesh&&
      (o.userData.damagePanel||(['PlaneGeometry','BoxGeometry'].includes(o.geometry.type)&&(o.position.y>2||o.userData.fabric))));
    const solidCount=solids.length;
    addContext();
    if(walkOutline===baseOutline)solids.length=solidCount;
    // Index oriented footprints once. After damage, the fracture grid replaces
    // destructible footprints, including those of the surrounding streets.
    const cellSize=24,solidCells=new Map(),fixedCells=new Map();
    const cell=n=>Math.floor(n/cellSize);
    const cellKey=(x,z)=>x*4096+z;
    function index(map,key,solid){
      if(!map.has(key))map.set(key,[]);
      map.get(key).push(solid);
    }
    for(const solid of solids){
      const [x,z,w,d,c,s,replaceable]=solid;
      const dx=Math.abs(w*c)+Math.abs(d*s),dz=Math.abs(w*s)+Math.abs(d*c);
      for(let i=cell(x-dx);i<=cell(x+dx);i++)for(let j=cell(z-dz);j<=cell(z+dz);j++){
        index(solidCells,cellKey(i,j),solid);
        if(!replaceable)index(fixedCells,cellKey(i,j),solid);
      }
    }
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
        const tags=new Map(),roles=new Map();
        items.forEach((item,i)=>{if(item[2])tags.set(i,item[2]);});
        items.forEach((item,i)=>{if(item[3])roles.set(i,item[3]);});
        const count=geometry===cubes||geometry===windows?items.length:counts.get(geometry);
        damage.batches.push({mesh,kind,count,tags,roles,contextStart:counts.get(geometry)});
      }
      campus.add(mesh);
    }
    function setNight(amount) {
      traffic.setNight(amount);
      for(const [material,power] of lights) material.emissiveIntensity=power*amount;
      groundLight.opacity=amount*.53;
      groundLight.visible=amount>0;
    }
    function contains(left,depth) {
      let inside=false;
      for(let index=0;index<walkOutline.length;index++) {
        const [start,near]=walkOutline[index], [end,far]=walkOutline[(index+1)%walkOutline.length];
        if((near>depth)!==(far>depth)&&left<start+(end-start)*(depth-near)/(far-near)) inside=!inside;
      }
      return inside;
    }
    function walkSurface(left,depth) {
      if(!contains(left,depth))return null;
      if(damage.blocks?.(left,depth))return null;
      const grid=damage.blocks?fixedCells:solidCells;
      for(const [center,row,halfWidth,halfDepth,cosine,sine] of grid.get(cellKey(cell(left),cell(depth)))??[]) {
        const across=left-center,along=depth-row;
        if(Math.abs(across*cosine-along*sine)<halfWidth&&Math.abs(across*sine+along*cosine)<halfDepth) return null;
      }
      return heightAt(left,depth);
    }
    function ground(x,z) {
      const h=walkSurface(x,z);
      if(h===null)return null;
      const deck=damage.deckAt?.(x,z);
      if(deck!==undefined)return deck;
      return h>1.65||damage.water?.contains(x,z)?h:damage.terrain?.cutHeight(x,z)??h;
    }
    ground.inWater=(x,z)=>!!damage.water?.contains(x,z)&&
      (ground(x,z)??Infinity)<damage.water.level;
    // Route queries stay independent of transient traffic. Walkers test both.
    ground.vehicleAt=(x,z)=>traffic.blocks?.(x,z)||damage.vehicleBlocks?.(x,z);
    // Footprint restrictions at street level do not extend infinitely into the sky.
    ground.airFloor=(x,z)=>{
      if(!contains(x,z))return null;
      const h=heightAt(x,z)??.78;
      return damage.water?.contains(x,z)?h:damage.terrain?.cutHeight(x,z)??h;
    };
    return {bounds,setNight,ground,traffic,campus,damage};
  }
  return {campus,damage,solids,random,put,box,line,shape,cubes,steel,windows,bulbs,pools,round,crown,cypress,foliage,finish,
    set assembly(value){assembly=value;}
  };
}
