import * as T from 'three';

export const tools=[
  ['火箭筒','点击发射 · Q 调威力','#ffd17a',.85],
  ['巨型奶嘴锤','近身挥击 · 冲击波','#ff8eaa',.7],
  ['重力枪','点击吸取 · 再点抛出','#6df5dd',.32],
  ['激光枪','按住连续切割','#ff736e',.12],
  ['冰冻枪','冻结目标 · 再击碎冰','#84eaff',.55],
  ['黑洞枪','聚拢并吞噬碎块','#c493ff',3.6],
  ['泡泡枪','包裹目标 · 漂浮升空','#ffabd9',.55],
  ['龙卷风枪','沿瞄准方向卷起物体','#a8ccff',3.4],
  ['时光回溯枪','瞄准损坏处局部还原','#ffdc85',1.1]
];
const symbols=[
  '',
  '<path d="M12 4v14m-4 2h8M4 6V2h16v4l-3 3H7z"/><path d="M8 3Q12-2 16 3"/>',
  '<path d="M4 3v10a8 8 0 0 0 16 0V3h-5v10a3 3 0 0 1-6 0V3zM4 8h5m6 0h5"/>',
  '<path d="M2 20l7-7 3 3-7 7zM11 13l8-8m-5-1 1-3m5 9 3-1M9 7 7 5m10 10 2 2"/>',
  '<path d="M12 1v22M2 6l20 12M2 18 22 6M9 4l3 3 3-3M9 20l3-3 3 3M3 10l4-1-1-4m12 14-1-4 4-1M3 14l4 1-1 4m12-14-1 4 4 1"/>',
  '<circle cx="12" cy="12" r="6" fill="#140e29"/><ellipse cx="12" cy="12" rx="12" ry="3.6" transform="rotate(-30 12 12)"/>',
  '<circle cx="9" cy="15" r="7"/><circle cx="17" cy="6" r="4"/><path d="M5 15q0-4 4-4m10 6h4m-2-2v4"/>',
  '<path d="M1 4q10-3 22 0Q20 8 3 7m17 2Q7 13 4 10m13 3-10 1m8 3-5 1m4 2-3 2"/>',
  '<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6m3-3v6l4 2"/>'
];
export function icon(slot) {
  return '<svg viewBox="-2 -2 28 28" aria-hidden="true"><g fill="none" stroke="'+tools[slot][2]+'" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+symbols[slot]+'</g></svg>';
}

// Shared grip positions keep both hands on the toy in either camera.
export function toy(slot,{add,oval,box}) {
  const group=new T.Group(),dark=0x29344a,white=0xfff5dc,accent=new T.Color(tools[slot][2]).getHex();
  const tube=(color,z,r,d,x=0,y=0)=>{
    const m=add(group,new T.CylinderGeometry(r,r,d,24),color,x,y,z);
    m.rotation.x=Math.PI/2;return m;
  };
  const ring=(color,z,r,t=.025,x=0,y=0)=>add(group,new T.TorusGeometry(r,t,8,36),color,x,y,z);
  const ball=(color,z,r,x=0,y=0)=>oval(group,color,x,y,z,r,r,r);
  const block=(c,x,y,z,w,h,d)=>box(group,c,x,y,z,w,h,d);
  const light=new T.MeshBasicMaterial({color:accent});
  function glow(m){m.material=light;return m;}
  for(const z of [-.21,-.73])block(dark,0,-.19,z,.13,.35,.14);
  if(slot===1) {
    tube(0xffc366,-.55,.095,1.63);
    for(let j=0;j<7;j++)tube(white,-.32-j*.055,.1,.021);
    ball(accent,.27,.135);
    block(accent,0,0,-1.38,.99,.62,.56);
    for(const s of [-1,1]) {
      oval(group,white,s*.48,0,-1.38,.115,.38,.34);
      oval(group,0xffae88,s*.61,0,-1.38,.154,.21,.18);
    }
    ring(0xffc45a,-1.09,.155,.045,0,.19);
    for(const s of [-1,1])ball(dark,-1.09,.034,s*.109,-.025);
    return group;
  }
  block(dark,0,-.01,-.43,.36,.34,.95);
  tube(accent,-.35,.226,.69);
  for(const z of [-.04,-.66])tube(white,z,.235,.09);
  tube(dark,.043,.18,.09);glow(tube(accent,.098,.115,.03));
  tube(dark,-.91,.14,.46);
  for(let i=0;i<3;i++)glow(block(accent,0,.218,-.26-i*.12,.12,.04,.065));
  if(slot===2) {
    for(const s of [-1,1]) {
      block(0x32bcb2,s*.21,0,-1.14,.16,.26,.79);
      glow(block(white,s*.21,0,-1.51,.19,.29,.18));
    }
    glow(ball(accent,-1.27,.115));
  } else if(slot===3) {
    tube(0xd54a47,-1.07,.139,.87);
    for(let i=0;i<5;i++)glow(ring(accent,-.81-i*.117,.16,.024));
    tube(dark,-1.49,.18,.15);glow(tube(accent,-1.58,.133,.05));
    block(white,0,.24,-.56,.13,.16,.22);
  } else if(slot===4) {
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3;
      const m=add(group,new T.OctahedronGeometry(.13),i%2?white:accent,.191*Math.cos(a),.191*Math.sin(a),-1.2);
      m.scale.z=2.95;
    }
    glow(ball(accent,-1.32,.145));
  } else if(slot===5) {
    ball(0x190e30,-1.22,.255);
    for(const s of [-1,1])glow(ring(accent,-1.22,.35,.022)).rotation.x=s*1.14;
    ring(white,-.94,.22);
  } else if(slot===6) {
    tube(white,-1.03,.18,.32);ring(accent,-1.28,.277,.065);
    for(const s of [-1,1])ball(s>0?0x86e3fd:0xfa9bce,-.45,.157,s*.18,.1);
    ball(white,-.45,.091,0,.28);
  } else if(slot===7) {
    for(let i=0;i<6;i++)ring(i%2?accent:white,-.85-i*.113,.138+i*.038,.037);
    for(let i=0;i<3;i++){
      const a=i*2*Math.PI/3;
      block(0x5186ca,.148*Math.sin(a),.148*Math.cos(a),-1.41,.09,.29,.04).rotation.z=-a;
    }
    glow(ball(accent,-1.42,.084));
  } else {
    tube(0xcc9042,-1.18,.12,.79);
    ring(0xffb53c,-.85,.29,.046,0,.23);
    tube(0x29454c,-.85,.261,.07,0,.23);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      block(white,.217*Math.sin(a),.23+.217*Math.cos(a),-.805,.017,.044,.016).rotation.z=-a;
    }
    block(white,0,.32,-.787,.025,.185,.022);
    block(accent,.069,.196,-.787,.158,.027,.023).rotation.z=-.49;
    glow(add(group,new T.OctahedronGeometry(.17),accent,0,0,-1.55));
  }
  return group;
}
