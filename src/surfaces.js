import * as T from 'three';

// Keep the material's previous shader (e.g. surface detail) when physics adds
// the excavation mask. Three's default program key only sees the last callback.
export function extendMaterial(material, key, extend) {
  const previous=material.onBeforeCompile;
  const program=material.customProgramCacheKey()+'|'+key;
  material.customProgramCacheKey=()=>program;
  material.onBeforeCompile=function(shader,renderer) {
    previous.call(this,shader,renderer);
    extend(shader);
  };
  material.needsUpdate=true;
}

// Periodic value noise. Wrap both the lattice and the height differences so
// the lighting stays continuous at the edge of a repeated tile.
export function detailMaps(water=false) {
  const n=256, heights=new Float32Array(n*n);
  let seed=water?719:3421;
  const noise=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296-.5);
  const {lerp,clamp}=T.MathUtils;
  const fade=x=>x*x*(3-2*x);
  for(let cells=4;cells<=128;cells*=2) {
    const grid=Float32Array.from({length:cells*cells},noise);
    const at=(x,y)=>grid[(y%cells)*cells+x%cells];
    const weight=(4/cells)**(water ? .86 : .48);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
      const u=x*cells/n,v=y*cells/n,i=Math.floor(u),j=Math.floor(v);
      const a=fade(u-i),b=fade(v-j);
      heights[y*n+x]+=weight*lerp(lerp(at(i,j),at(i+1,j),a),lerp(at(i,j+1),at(i+1,j+1),a),b);
    }
  }
  if(!water)for(let i=0;i<heights.length;i++)heights[i]+=noise()*.32;
  const packed=new Uint8ClampedArray(n*n*4), normal=new Uint8ClampedArray(n*n*4);
  const at=(x,y)=>heights[((y+n)%n)*n+(x+n)%n];
  const strength=water?14:2.2;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
    const i=(y*n+x)*4,h=at(x,y);
    const dx=(at(x-1,y)-at(x+1,y))*strength,dy=(at(x,y-1)-at(x,y+1))*strength;
    const scale=127.5/Math.hypot(dx,dy,1);
    normal[i]=127.5+dx*scale;
    normal[i+1]=127.5+dy*scale;
    normal[i+2]=127.5+scale;
    normal[i+3]=255;
    // R ambient occlusion, G roughness, B albedo variation.
    packed[i]=255-100*clamp(-h,0,1);
    packed[i+1]=210-h*87;
    packed[i+2]=128+h*176;
    packed[i+3]=255;
  }
  function texture(bytes) {
    const map=new T.DataTexture(new Uint8Array(bytes.buffer),n,n);
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.generateMipmaps=true;
    map.minFilter=T.LinearMipmapLinearFilter;
    map.magFilter=T.LinearFilter;
    map.needsUpdate=true;
    return map;
  }
  return {normalMap:texture(normal),roughnessMap:texture(packed)};
}

export function dressCampus(campus,damage) {
  const maps=detailMaps();
  const wet={value:0};
  const kinds=new Map(damage.batches.map(({mesh,kind})=>[mesh,kind]));
  for(const mesh of campus.children) {
    const mat=mesh.material,kind=kinds.get(mesh);
    if(!mat?.isMeshStandardMaterial||mesh===damage.water.mesh||mat.transparent)continue;
    if(kind==='glass') {mat.roughness=.21; mat.metalness=.26; continue;}
    if(kind==='steel') {mat.roughness=.38; mat.metalness=.56; continue;}
    // Preserve signs, moving vehicles and the faceted silhouettes of plants.
    if(mesh.isInstancedMesh?kind!=='box':mesh.position.y>1.66)continue;
    Object.assign(mat,maps,{aoMap:maps.roughnessMap,aoMapIntensity:.38});
    mat.normalScale.setScalar(.19);
    extendMaterial(mat,'stone',shader=>{
      shader.uniforms.rainWetness=wet;
      // The batches include metre-sized posts and kilometre-long roads. Use
      // world units for all three channels and leave the painted UVs intact.
      shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>',`
        #include <worldpos_vertex>
        vec3 axis=abs(inverseTransformDirection(transformedNormal,viewMatrix));
        vec2 plane=axis.y>max(axis.x,axis.z)?worldPosition.xz:
          (axis.x>axis.z?worldPosition.zy:worldPosition.xy);
        vNormalMapUv=vRoughnessMapUv=vAoMapUv=plane/12.;
      `);
      shader.fragmentShader='uniform float rainWetness;\n'+shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        float mottle=texture2D(roughnessMap,vRoughnessMapUv*.173).b-.5;
        float top=smoothstep(.72,.98,inverseTransformDirection(vNormal,viewMatrix).y);
        float damp=rainWetness*top;
        float grain=.17*(texelRoughness.b-.5)+.12*mottle;
        diffuseColor.rgb*=(1.+grain*(.54+.46*top))*(1.-.22*damp);
        roughnessFactor*=1.-damp*(.49+.36*mottle);
      `);
    });
  }
  return raining=>{wet.value=raining?1:0;};
}
