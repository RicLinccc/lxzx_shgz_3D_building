import * as T from 'three';

// Waves are shaded on the actual pond outline so they never extend over the bank.
export function createWater(campus,water,play){
  const {level,mesh,contains}=water;
  const waves=Array.from({length:12},()=>new T.Vector4(0,0,9,0));
  const mat=mesh.material;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.waves={value:waves};
    shader.vertexShader='varying vec2 waterPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nwaterPoint=position.xz;');
    shader.fragmentShader='varying vec2 waterPoint; uniform vec4 waves[12];\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`
      #include <color_fragment>
      float foam=0., slope=0.;
      for(int i=0;i<12;i++){
        vec4 w=waves[i];
        if(w.z>=2.)continue;
        float d=length(waterPoint-w.xy);
        float u=d-w.z*(3.6+w.w*.92);
        float fade=(1.-w.z*.5)*min(1.,w.w*.65);
        float band=exp(-abs(u)*1.38);
        slope+=sin(4.6*u)*band*fade;
        foam+=fade*(band+.6*exp(-abs(u+1.3)*2.4)+.45*exp(-abs(u+2.6)*3.2));
        foam+=max(0.,1.-w.z*1.6)*smoothstep(0.,1.,max(0.,1.-d/max(.01,w.w)));
      }
      diffuseColor.rgb*=1.+slope*.84;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.70,.97,1.),min(.92,foam));`);
  };
  mat.needsUpdate=true;
  const max=512,drops=[],dummy=new T.Object3D();
  const spray=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshBasicMaterial({color:0xbff5ff,transparent:true,opacity:.84,depthWrite:false}),max);
  spray.frustumCulled=false;spray.count=0;
  spray.instanceMatrix.setUsage(T.DynamicDrawUsage);
  campus.add(spray);
  let cursor=0,quiet=0;
  function splash(point,size,step=false){
    size=T.MathUtils.clamp(size,.42,9);
    waves[cursor].set(point.x,point.z,0,size);cursor=(cursor+1)%waves.length;
    play?.('splash',point,Math.min(1.3,.18+size*.17),step?1.48:1.19-size*.058);
    const count=Math.min(max-drops.length,Math.ceil(11*size));
    for(let i=0;i<count;i++){
      const a=i*2.4+Math.random()*.5,r=.15+Math.random()*.85;
      const strength=Math.sqrt(size)*(.66+Math.random()*.55);
      const side=(.35+r)*strength*2.2;
      drops.push({x:point.x+Math.cos(a)*r*size*.31,z:point.z+Math.sin(a)*r*size*.31,
        vx:Math.cos(a)*side,vz:Math.sin(a)*side,vy:strength*(6-r*2.5),y:.03,
        width:(.04+Math.random()*.066)*strength});
    }
  }
  function immerse(part,p,dt){
    if(p.y>level+Math.min(2,part.size.y*.5)||!contains(p.x,p.z)){
      part.wet=false;return;
    }
    const depth=T.MathUtils.clamp(.5+(level-p.y)/Math.max(.16,part.size.y),0,1);
    if(depth<=0||part.held||part.bubble>0)return;
    const body=part.body,v=body.linvel();
    if(!part.wet&&v.y< -3&&quiet<=0){
      splash(p,Math.min(4.2,Math.sqrt(part.size.length())*(-v.y)*.09));
      quiet=.095;
    }
    part.wet=true;
    // Water drag removes lateral momentum. Light plant fragments float,
    // dense pieces decelerate and settle on the excavated bed.
    const drag=Math.exp(-dt*depth*3.2);
    v.x*=drag;v.z*=drag;
    v.y=v.y*drag+19.6*dt*depth*(part.floats?1.65:.53);
    body.setLinvel(v,false);
  }
  function tick(dt){
    quiet-=dt;
    let busy=spray.count>0;
    for(const w of waves)if(w.z<2){w.z+=dt;busy=true;}
    for(let i=drops.length-1;i>=0;i--){
      const p=drops[i];
      p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=(p.vy-9.8*dt)*dt;p.vy-=19.6*dt;
      if(p.y<0){drops.splice(i,1);continue;}
    }
    spray.count=drops.length;
    for(let i=0;i<drops.length;i++){
      const p=drops[i];
      dummy.position.set(p.x,level+p.y,p.z);
      dummy.scale.set(p.width,p.width*(1.22+Math.abs(p.vy)*.21),p.width);
      dummy.rotation.z=-Math.atan2(p.vx,p.vy);
      dummy.updateMatrix();spray.setMatrixAt(i,dummy.matrix);
    }
    if(spray.count)spray.instanceMatrix.needsUpdate=true;
    return busy||spray.count>0;
  }
  function clear(){
    for(const w of waves)w.z=9;
    drops.length=spray.count=quiet=0;
  }
  return {tick,splash,immerse,clear};
}
