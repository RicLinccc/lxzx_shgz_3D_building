import * as T from 'three';

function plume(smoke) {
  const c=document.createElement('canvas');c.width=c.height=128;
  const g=c.getContext('2d');
  for(let i=0;i<(smoke?52:1);i++){
    const a=Math.random()*Math.PI*2,r=smoke?Math.random()*35:0;
    const x=64+Math.cos(a)*r,y=64+Math.sin(a)*r;
    const gradient=g.createRadialGradient(x,y,0,x,y,smoke?11+Math.random()*19:64);
    gradient.addColorStop(0,smoke?'#ffffff70':'#ffffff');
    gradient.addColorStop(.38,smoke?'#ffffff40':'#ffbf4cbd');
    gradient.addColorStop(1,'#ffffff00');
    g.fillStyle=gradient;g.fillRect(0,0,128,128);
  }
  return new T.CanvasTexture(c);
}
export function effects(parent) {
  const dust=plume(true),glow=plume(false),particles=[],pool=[];
  const light=new T.PointLight(0xff9b34,0,34);
  const ring=new T.Mesh(new T.RingGeometry(.95,1,96),new T.MeshBasicMaterial({
    color:0xffebbd,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending
  }));
  const rocket=new T.Group();
  const shell=new T.Mesh(new T.CapsuleGeometry(.15,.84,6,10),new T.MeshStandardMaterial({color:0x474934}));
  shell.rotation.x=Math.PI/2;rocket.add(shell);
  const tail=new T.Sprite(new T.SpriteMaterial({map:glow,blending:T.AdditiveBlending,depthWrite:false}));
  tail.position.z=.58;tail.scale.setScalar(1.15);rocket.add(tail);
  parent.add(light,ring,rocket);rocket.visible=ring.visible=false;
  let age=1,size=0;
  function puff(point,velocity,width,duration,hot=false) {
    const m=pool.pop()??new T.Sprite(new T.SpriteMaterial({transparent:true,depthWrite:false}));
    m.position.copy(point);m.scale.setScalar(width*.3);
    m.material.map=hot?glow:dust;
    m.material.color.set(hot?0xffbd65:Math.random()<.5?0xbeb4a5:0x968c80);
    m.material.blending=hot?T.AdditiveBlending:T.NormalBlending;
    m.material.opacity=hot?1:.78;m.material.rotation=Math.random()*6;
    parent.add(m);particles.push({m,velocity,width,duration,hot,t:0});
  }
  function explode(point,r) {
    age=0;size=r;
    light.position.copy(point);ring.position.copy(point);ring.rotation.x=-Math.PI/2;
    for(let i=0;i<45;i++) {
      const v=new T.Vector3().randomDirection().multiplyScalar((.6+Math.random()*2.1)*r);
      v.y=Math.abs(v.y)*.65;
      puff(point,v,r*(.69+Math.random()),1.24+Math.random()*1.55);
    }
    for(let i=0;i<26;i++) {
      const v=new T.Vector3().randomDirection().multiplyScalar(r*(.45+Math.random()*3.5));
      puff(point,v,i<11?r*1.8:.54,.21+Math.random()*.37,true);
    }
  }
  function tick(dt) {
    age+=dt;
    light.intensity=135*size*Math.max(0,1-age*2.8)**3;
    ring.visible=age<.42;
    ring.scale.setScalar(size*(.2+age*4.7));ring.material.opacity=Math.max(0,.67-age*1.6);
    for(let i=particles.length-1;i>=0;i--){
      const p=particles[i],f=(p.t+=dt)/p.duration;
      if(f>=1) {
        pool.push(p.m);parent.remove(p.m);particles.splice(i,1);continue;
      }
      p.velocity.multiplyScalar(Math.exp(-1.65*dt));
      if(!p.hot)p.velocity.y+=.92*dt;
      p.m.position.addScaledVector(p.velocity,dt);
      p.m.scale.setScalar(p.width*(.32+f**.55));
      p.m.material.opacity=(p.hot?1:.76)*(1-f)**1.45;
      p.m.material.rotation+=dt*.3;
    }
  }
  return {puff,rocket,tick,explode,reset(){
    age=1;rocket.visible=false;tick(4);
  }};
}