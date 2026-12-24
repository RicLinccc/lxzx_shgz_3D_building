import * as T from 'three';
const V=T.Vector3,pi=Math.PI;
const sphere=new T.SphereGeometry(1,32,20),loop=new T.TorusGeometry(1,.035,8,64);
const ice=new T.IcosahedronGeometry(1,1),ray=new T.CylinderGeometry(1,1,1,10);
function mesh(parent,geometry,color,opacity=1) {
  const material=new T.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity===1});
  const m=new T.Mesh(geometry,material);
  parent.add(m);
  return m;
}
function ring(parent,color,r,alpha=.82) {
  const m=mesh(parent,loop,color,alpha);
  m.rotation.x=pi/2;m.scale.setScalar(r);
  return m;
}
// Refract a small patch of the opaque scene without a second campus render.
const lensPlane=new T.PlaneGeometry(2,2);
function lens(group) {
  const center=new V(),size=new T.Vector2(),corner=new T.Vector2();
  const uniforms={frame:{value:null},corner:{value:corner},edge:{value:0}};
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms,
    vertexShader:`
      varying vec2 offset;
      void main(){
        offset=position.xy;
        vec4 p=modelViewMatrix[3];
        p.xy+=offset*length(modelViewMatrix[0].xyz)*5.0;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform sampler2D frame;
      uniform vec2 corner;
      uniform float edge;
      varying vec2 offset;
      void main(){
        float r=length(offset);
        if(r<.32||r>1.)discard;
        vec2 uv=(gl_FragCoord.xy-corner)/edge;
        float fade=smoothstep(0.,.10,.5-max(abs(uv.x-.5),abs(uv.y-.5)));
        float bend=(1.-smoothstep(.32,1.,r))*fade;
        if(bend<.001)discard;
        vec2 swirl=offset+vec2(-offset.y,offset.x)*.38;
        vec4 col=texture2D(frame,uv+swirl*bend*.29);
        gl_FragColor=vec4(col.rgb+vec3(.14,.035,.21)*bend,col.a*min(1.,bend*6.));
      }`
  });
  const m=new T.Mesh(lensPlane,material);
  m.renderOrder=-1;
  m.onBeforeRender=(renderer,scene,camera)=>{
    renderer.getDrawingBufferSize(size);
    const edge=Math.min(384,size.x,size.y);
    if(edge!==uniforms.edge.value){
      uniforms.frame.value?.dispose();
      const tex=new T.FramebufferTexture(edge,edge);
      tex.magFilter=tex.minFilter=T.LinearFilter;
      uniforms.frame.value=tex;
      uniforms.edge.value=edge;
    }
    center.setFromMatrixPosition(m.matrixWorld).project(camera);
    corner.set((center.x+1)*size.x/2-edge/2,(center.y+1)*size.y/2-edge/2)
      .max(new T.Vector2()).min(size.subScalar(edge)).floor();
    renderer.copyFramebufferToTexture(uniforms.frame.value,corner);
  };
  material.addEventListener('dispose',()=>uniforms.frame.value?.dispose());
  group.add(m);
}
function field(parent,wind) {
  const group=new T.Group();
  parent.add(group);
  if(!wind) {
    lens(group);
    mesh(group,sphere,0x090318).scale.setScalar(1.58);
    const disk=new T.Group();group.add(disk);
    disk.rotation.z=.37;
    for(let i=0;i<11;i++){
      const m=ring(disk,i<3?0xffdafa:i%2?0xba80ff:0x9455ff,1.64+i*.26,.93-i*.075);
      m.rotation.x+=.13*Math.cos(i);
    }
    const halo=ring(group,0xe9bbff,1.71);
    halo.rotation.x=.07;
  }
  const count=wind?350:240;
  const positions=new T.BufferAttribute(new Float32Array(count*3),3);
  const geo=new T.BufferGeometry();geo.setAttribute('position',positions);
  const points=new T.Points(geo,new T.PointsMaterial({color:wind?0xd2eeff:0xf6cbff,size:.16,transparent:true,opacity:.9,depthWrite:false}));
  points.frustumCulled=false;group.add(points);
  const bands=[];
  if(wind)for(let i=0;i<16;i++)bands.push(ring(group,i%3?0xb7daff:0xedffff,1,.36));
  return {group,update(t) {
    for(let i=0;i<count;i++){
      const f=(i*.618+t*.54)%1;
      const a=i*2.39+t*5+f*6;
      const r=wind?(1.1+f*4.7)*(1+.2*Math.sin(i)):1.55+8*(1-f)**2;
      positions.setXYZ(i,Math.cos(a)*r,wind?f*15:Math.sin(i*4)*r*.58,Math.sin(a)*r);
    }
    positions.needsUpdate=true;
    bands.forEach((m,i)=>{
      const h=(i/16+t*.58)%1;
      m.position.set(Math.sin(h*8+t)*.49,h*15,Math.cos(h*7+t)*.4);
      m.scale.setScalar(1+h*4.5);m.rotation.y=.16*Math.sin(i+t*5);
    });
  }};
}
export function toyEffects(parent,actions) {
  const layer=new T.Group();parent.add(layer);
  const visuals=new Map(),pulses=[],pool=[];
  const beam=mesh(layer,ray,0xffffff,.94),aura=mesh(layer,ray,0xffffff,.39);
  beam.visible=aura.visible=false;
  const up=new V(0,1,0);
  let life=0,t=0;
  function connect(from,to,color,duration=.13) {
    const dir=to.clone().sub(from),length=dir.length();
    if(length<.01)return;
    life=duration;
    dir.normalize();
    for(const m of [beam,aura]){
      m.visible=true;m.position.lerpVectors(from,to,.5);
      m.quaternion.setFromUnitVectors(up,dir);
      const r=m===beam?.044:.123;
      m.scale.set(r,length,r);
      m.material.color.set(color);
      if(m===beam)m.material.color.lerp(new T.Color('white'),.51);
    }
  }
  function pulse(center,color,size,horizontal=false) {
    const m=pool.pop()??ring(layer,color,1);
    m.visible=true;m.material.color.set(color);
    m.position.copy(center);m.rotation.x=horizontal?pi/2:0;
    pulses.push({m,size,age:0});
  }
  function visual(item,type) {
    if(!visuals.has(item)) {
      let view;
      if(type==='field')view=field(layer,item.wind);
      else {
        const group=new T.Group();layer.add(group);
        view={group};
        if(type==='bubble'){
          mesh(group,sphere,0x9feaff,.21);
          ring(group,0xffbcf4,1,.75).rotation.x=.08;
          const glint=mesh(group,sphere,0xffffff,.84);
          glint.position.set(-.41,.59,.66);glint.scale.set(.19,.092,.067);glint.rotation.z=.53;
          ring(group,0xacfffa,.979,.43).rotation.x=.51;
        } else if(type==='ice'){
          mesh(group,ice,0x85e6ff,.47);
          mesh(group,ice,0xe0ffff,.67).material.wireframe=true;
        } else {
          for(let i=0;i<3;i++){
            const m=ring(group,0xffdf86,1-i*.13,.8);
            m.rotation.x=i*pi/3;
          }
        }
      }
      visuals.set(item,view);
    }
    const v=visuals.get(item);v.alive=true;return v;
  }
  function tick(dt) {
    t+=dt;
    if((life-=dt)<=0)beam.visible=aura.visible=false;
    for(let i=pulses.length-1;i>=0;i--) {
      const p=pulses[i],f=(p.age+=dt)/.43;
      p.m.material.opacity=Math.max(0,1-f);
      p.m.scale.setScalar(.04+f*p.size);
      if(f>=1){p.m.visible=false;pool.push(p.m);pulses.splice(i,1);}
    }
    for(const f of actions.fields) {
      const v=visual(f,'field');
      v.group.position.copy(f.center);
      v.group.scale.setScalar(Math.min(1,f.time*3));v.update(t);
    }
    for(const b of actions.bodies)if(b.bubble>0) {
      const m=visual(b,'bubble').group;
      m.position.copy(b.body.translation());m.scale.setScalar(Math.max(.78,b.size.length()*.59)*(1+.035*Math.sin(t*7)));
    }
    for(const f of actions.frost) {
      const m=visual(f,'ice').group;
      m.position.copy(f.center);m.scale.setScalar(f.radius*Math.min(1,f.time*3));
    }
    for(const f of actions.repairs) {
      const m=visual(f,'repair').group;
      m.position.copy(f.center);m.rotation.y=t*4;m.scale.setScalar(f.time*f.radius);
    }
    for(const [item,v] of visuals) {
      if(v.alive){v.alive=false;continue;}
      layer.remove(v.group);
      v.group.traverse(m=>{m.material?.dispose();if(m.isPoints)m.geometry.dispose();});
      visuals.delete(item);
    }
  }
  return {connect,pulse,tick,clear(){life=0;tick(1);}};
}
