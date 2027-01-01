import * as T from 'three';
import R from '@dimforge/rapier3d-compat';
import { extendMaterial } from './surfaces.js';

// Sample the same half-unit lattice for the crater mesh, projectile tests and Rapier.
const span=16, n=32, scale=n/span, width=2560, height=1280;
// Walking can extend beyond the excavation texture, including negative streets.
const tileKey=(x,z)=>x*4096+z+2048;
const inMask=(x,z)=>x>=0&&x<width/scale&&z>=0&&z<height/scale;
export function createTerrain(campus,world,land,surface,water) {
  const tiles=new Map(), cuts=new Map();
  const mask=new T.DataTexture(new Uint8Array(width*height),width,height,T.RedFormat);
  mask.magFilter=mask.minFilter=T.LinearFilter;
  mask.needsUpdate=true;
  const earth=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:1});
  // Remove overlapping road paint, slabs and underlying grass at the same pixels.
  function clip(shader) {
    shader.uniforms.excavation={value:mask};
    shader.uniforms.mapOrigin={value:campus.position};
    shader.vertexShader='varying vec3 terrainPoint; uniform vec3 mapOrigin;\n'+
      shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        vec4 groundPoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          groundPoint=instanceMatrix*groundPoint;
        #endif
        terrainPoint=(modelMatrix*groundPoint).xyz-mapOrigin;
      `);
    shader.fragmentShader='varying vec3 terrainPoint; uniform sampler2D excavation;\n'+
      shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
        #include <clipping_planes_fragment>
        if(terrainPoint.y<1.66 && texture2D(excavation,(terrainPoint.xz*${scale}.+.5)/vec2(${width}.,${height}.)).r>.5)discard;
      `);
  }
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
  depth.onBeforeCompile=clip;
  const clipped=new Set();
  for(const m of campus.children) {
    if(!m.isMesh||m===water?.mesh||m.position.y>1.66)continue;
    if(m.isInstancedMesh&&m.geometry.type!=='BoxGeometry'&&m.geometry.type!=='PlaneGeometry')continue;
    if(m.isInstancedMesh&&!m.castShadow&&!m.material.transparent)continue;
    if(!clipped.has(m.material)) {
      extendMaterial(m.material,'excavation',clip);
      clipped.add(m.material);
    }
    if(m.castShadow)m.customDepthMaterial=depth;
  }
  function cutHeight(x,z) {
    if(!cuts.size||!inMask(x,z))return null;
    const u=x*scale,v=z*scale,i=Math.floor(u),j=Math.floor(v),k=i+j*width;
    const fx=u-i,fz=v-j;
    if(!cuts.has(k)&&!cuts.has(k+1)&&!cuts.has(k+width)&&!cuts.has(k+width+1))return null;
    const value=(a,b)=>cuts.get(a+b*width)??surface(a/scale,b/scale);
    return T.MathUtils.lerp(T.MathUtils.lerp(value(i,j),value(i+1,j),fx),
      T.MathUtils.lerp(value(i,j+1),value(i+1,j+1),fx),fz);
  }
  function elevation(x,z){return cutHeight(x,z)??surface(x,z);}
  function build(tx,tz,previous) {
    if(previous){
      world.removeCollider(previous.collider,true);
      if(previous.mesh){campus.remove(previous.mesh);previous.mesh.geometry.dispose();}
    }
    const x0=tx*span,z0=tz*span;
    const positions=[],colors=[],indices=[],marked=[];
    const heights=new Float32Array((n+1)**2);
    let changed=false;
    for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
      const x=x0+i/scale,z=z0+j/scale;
      const k=(x+z*width)*scale,h=inMask(x,z)?cuts.get(k):undefined,base=surface(x,z);
      const a=i*(n+1)+j;
      heights[a]=h??base;
      marked[a]=h!==undefined;
      changed||=marked[a];
    }
    let mesh=null;
    if(changed){
      for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
        const x=x0+i/scale,z=z0+j/scale,a=i*(n+1)+j;
        const base=surface(x,z),h=heights[a];
        // The rim overlaps the cut, then tapers into the unmodified pavement.
        positions.push(x,marked[a]?h:base-.025,z);
        const d=base-h;
        const shade=new T.Color(d<0?0x93816b:d<.33?0x6b5744:d<1?0x614331:0x443024);
        shade.multiplyScalar(.67+.51*Math.abs(Math.sin(x*75.7+z*31.9)));
        colors.push(shade.r,shade.g,shade.b);
      }
      for(let i=0;i<n;i++)for(let j=0;j<n;j++) {
        const a=i*(n+1)+j,b=a+1,c=a+n+1,d=c+1;
        if(marked[a]||marked[b]||marked[c]||marked[d])indices.push(a,b,c,b,d,c);
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      g.setIndex(indices);g.computeVertexNormals();
      mesh=new T.Mesh(g,earth);mesh.receiveShadow=true;campus.add(mesh);
    }
    const collider=world.createCollider(R.ColliderDesc.heightfield(n,n,heights,new T.Vector3(span,1,span))
      .setTranslation(x0+span/2,0,z0+span/2).setFriction(.85));
    tiles.set(tileKey(tx,tz),{collider,mesh});
  }
  function cover({x,z}) {
    const i=Math.floor(x/span),j=Math.floor(z/span);
    if(!tiles.has(tileKey(i,j)))build(i,j);
  }
  function dig(point,power) {
    const {x,y,z}=point;
    if(x<8||z<8||x>width/scale-8||z>height/scale-8)return false;
    const wet=water?.contains(x,z);
    if(!wet&&!land(x,z))return false;
    const gap=Math.max(0,y-(wet?water.level:elevation(x,z)));
    if(gap>power*.68)return false;
    const r=Math.max(1.65,power*.69*(1-.58*gap/power));
    const depth=Math.min(3.3,r*.51);
    const extent=r*1.15+.51;
    for(let i=Math.floor((x-extent)*scale);i<=(x+extent)*scale;i++)
      for(let j=Math.floor((z-extent)*scale);j<=(z+extent)*scale;j++) {
        const a=i/scale,b=j/scale,k=i+j*width;
        const noise=Math.sin(i*34.63+j*17.23)*Math.cos(j*4.29-i*1.76);
        const t=Math.hypot(a-x,b-z)/r+noise*.065;
        if(t>1.08)continue;
        const top=surface(a,b);
        const bowl=depth*Math.max(0,1-(Math.max(0,t)/.94)**1.75);
        const lip=Math.max(0,1-Math.abs(t-.96)*6)*(.19+noise*.11);
        const old=cuts.get(k);
        const level=Math.max(Math.min(-4.2,top-4.2),Math.min(old??Infinity,Math.min(old??top,top)-bowl+lip+noise*.07));
        cuts.set(k,level);
        // Submerged cuts must not clip a surviving bridge above them.
        mask.image.data[k]=water?.contains(a,b)?0:255;
      }
    mask.needsUpdate=true;
    for(let i=Math.floor((x-extent)/span);i<=Math.floor((x+extent)/span);i++)
      for(let j=Math.floor((z-extent)/span);j<=Math.floor((z+extent)/span);j++)
        build(i,j,tiles.get(tileKey(i,j)));
    return true;
  }
  function trace(origin,dir,max) {
    if(origin.y>1.9&&dir.y>=0)return max;
    const below=t=>{
      const x=origin.x+dir.x*t,z=origin.z+dir.z*t;
      return origin.y+dir.y*t<=(water?.contains(x,z)?water.level:elevation(x,z));
    };
    const start=origin.y>1.9?(1.9-origin.y)/dir.y:0;
    for(let t=start;t<=max;t=Math.min(max,t+.3)){
      if(origin.y+dir.y*t>1.91)break;
      if(!below(t)){
        if(t===max)break;
        continue;
      }
      let low=Math.max(0,t-.3),high=t;
      for(let i=0;i<10;i++){
        const mid=(low+high)/2;
        if(below(mid))high=mid;else low=mid;
      }
      return high;
    }
    return max;
  }
  function repair(point,radius) {
    const dirty=new Set();
    for(const k of cuts.keys()) {
      const x=k%width/scale,z=Math.floor(k/width)/scale;
      if(Math.hypot(x-point.x,z-point.z,point.y-surface(x,z))>radius)continue;
      cuts.delete(k);mask.image.data[k]=0;
      for(const a of [x-.01,x])for(const b of [z-.01,z])
        dirty.add(tileKey(Math.floor(a/span),Math.floor(b/span)));
    }
    if(dirty.size)mask.needsUpdate=true;
    for(const key of dirty){
      const tx=Math.floor(key/4096);
      build(tx,key-tx*4096-2048,tiles.get(key));
    }
  }
  function reset() {
    for(const {mesh,collider} of tiles.values()){
      if(mesh){campus.remove(mesh);mesh.geometry.dispose();}
      world.removeCollider(collider,false);
    }
    tiles.clear();cuts.clear();mask.image.data.fill(0);mask.needsUpdate=true;
  }
  return {cutHeight,height:elevation,cover,dig,trace,repair,reset,get hasCuts(){return cuts.size>0;}};
}
