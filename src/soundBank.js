// Original mono effects. Render each timbre once on demand, independently of frame rate.
const rate=24000,tau=Math.PI*2;
const loops={laser:.8,carry:1.2,jet:1.6,gravity:2.4,wind:3,rain:4};
export function synthesize(name) {
  const loop=loops[name],buffer=new Float32Array(Math.ceil(rate*(loop?loop+.1:2.6)));
  let end=0,seed=173;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  // A falling envelope for impacts, a sustained one for air and motor sounds.
  function layer(start,duration,level,sample,attack=.002,decay=5) {
    const first=Math.round(start*rate),n=Math.min(buffer.length-first,Math.round(duration*rate));
    for(let i=0;i<n;i++){
      const t=i/rate,u=i/n;
      const env=Math.min(1,t/attack,(n-1-i)/Math.min(.014*rate,n*.25))*Math.exp(-decay*u);
      buffer[first+i]+=level*env*sample(t,u);
    }
    end=Math.max(end,first+n);
  }
  function sweep(start,duration,level,from,to,attack,decay,mod=0) {
    let phase=random()*tau;
    const slope=Math.log(to/from);
    layer(start,duration,level,(t,u)=>{
      phase+=tau*from*Math.exp(slope*u)/rate;
      return Math.sin(phase+mod*Math.sin(t*37));
    },attack,decay);
  }
  // Difference of two low passes, with approximate bandwidth compensation.
  function noise(start,duration,level,low,high,attack,decay,flutter=0) {
    const a=1-Math.exp(-tau*low/rate),b=1-Math.exp(-tau*high/rate);
    let slow=0,fast=0;
    layer(start,duration,level/Math.sqrt(b),(t)=>{
      const x=random()*2-1;
      slow+=a*(x-slow);fast+=b*(x-fast);
      return (fast-slow)*(1+flutter*Math.sin(t*15+Math.sin(t*6)*2));
    },attack,decay);
  }
  function rattle(count,duration,low,high,level,ring=false) {
    for(let i=0;i<count;i++){
      const u=random(),t=u*duration,f=low+(high-low)*random(),v=level*(1-u*.68);
      noise(t,.025+random()*.055,v,f*.28,f,.001);
      if(ring)sweep(t,.07+random()*.14,v*.47,f,f*.98,.001);
    }
  }
  function thump(volume,pitch=1) {
    sweep(0,.24,volume,155*pitch,39*pitch,.002,6);
    noise(0,.18,volume*.85,90,980,.001);
  }
  function clang(volume,pitch) {
    noise(0,.095,volume,290,5000);
    for(const f of [377,625,1470,2567])sweep(0,.49,volume*.32,f*pitch,f*pitch*.992,.001,6);
  }
  const span=(loop??0)+.1;
  switch(name) {
    case 'equip':
      noise(0,.06,.32,600,4800);noise(.052,.09,.4,180,1900);sweep(.05,.065,.15,360,180);break;
    case 'launch':
      thump(.82,.84);noise(0,.12,.7,160,6200);noise(.01,.68,.72,75,1700,.042,4,.21);
      sweep(.014,.39,.23,290,62,.018,4);break;
    case 'jet':
      noise(0,span,.36,80,1450,.003,0,.32);sweep(0,span,.065,355,350,.003,0,2);break;
    case 'boom':
      noise(0,.15,.95,130,6400,.001);sweep(0,.74,.92,121,28,.004,4.7);
      noise(.008,1.32,1.24,24,440,.008,4.8,.25);noise(.12,1.96,.61,30,175,.16,4,.32);
      rattle(12,.63,220,2700,.25);break;
    case 'hammer':
      noise(0,.145,.59,150,1450,.071,1.9);sweep(0,.12,.28,435,89,.025,1.8);
      sweep(.07,.21,.48,315,73);noise(.071,.24,.8,40,940);break;
    case 'grab':
      sweep(0,.32,.36,126,870,.028,2.1,1.7);noise(0,.28,.42,250,3200,.06,2);break;
    case 'carry':
      sweep(0,span,.13,96,96,.003,0,.45);sweep(0,span,.05,198,198,.003,0,.82);
      noise(0,span,.085,190,910,.003,0,.38);break;
    case 'throw':
      sweep(0,.26,.43,655,54,.008,3,.6);noise(0,.31,.63,110,1900,.023,4);break;
    case 'zap':
      sweep(0,.115,.28,1920,470,.002,3.8);noise(0,.08,.29,1600,5600);break;
    case 'laser':
      sweep(0,span,.14,466,466,.003,0,1.6);sweep(0,span,.057,946,946,.003,0,2.7);
      noise(0,span,.16,1200,4600,.003,0,.55);break;
    case 'frost':
      noise(0,.61,.45,1900,8200,.027,3);sweep(0,.41,.13,790,2860,.024,3.2,.31);
      rattle(20,.51,1800,5800,.2,true);break;
    case 'ice':
      thump(.42,1.53);noise(0,.28,.58,560,6800);rattle(39,.75,1150,5360,.34,true);break;
    case 'pull':
      sweep(0,.7,.52,293,32,.032,2.8,2);noise(0,.75,.5,30,830,.1,3);break;
    case 'gravity':
      sweep(0,span,.26,58,58,.003,0,.7);sweep(0,span,.11,120,120,.003,0,1.1);
      noise(0,span,.32,37,550,.003,0,.43);break;
    case 'bubble':
      for(let i=0;i<3;i++)sweep(i*.061,.129,.36,302+i*133,910+i*238,.004,4);
      noise(0,.18,.18,350,3200);break;
    case 'pop':
      sweep(0,.08,.49,1140,190,.001,5);noise(0,.085,.43,400,4500);break;
    case 'gust':
      noise(0,.71,.57,110,2400,.096,3,.38);sweep(0,.53,.16,120,374,.045,3.6,1.1);break;
    case 'wind':
      noise(0,span,.47,52,775,.003,0,.43);noise(0,span,.19,420,2700,.003,0,.65);
      sweep(0,span,.06,321,312,.003,0,3.2);break;
    case 'rewind':
      noise(0,.85,.63,215,3500,.8,0,.29);
      sweep(0,.85,.34,84,1130,.58,.75,3.2);rattle(16,.76,390,3200,.14,true);break;
    case 'restore':
      sweep(0,.35,.27,850,210,.003,5);noise(0,.27,.34,300,2600);break;
    case 'crack':
      thump(.49,1.55);noise(0,.21,.57,120,4100);rattle(21,.56,415,3200,.38);break;
    case 'collapse':
      noise(0,1.71,1.18,31,285,.07,3,.46);noise(.1,.96,.49,135,1700,.08,3,.41);
      rattle(46,1.58,180,2400,.37);break;
    case 'glass':
      noise(0,.18,.54,1100,7400);rattle(36,.78,1650,6900,.29,true);break;
    case 'metal':clang(.52,1);break;
    case 'stone':thump(.58);rattle(6,.16,350,2100,.34);break;
    case 'grit':noise(0,.09,.48,480,3200);rattle(5,.17,700,4100,.26);break;
    case 'step':
      thump(.36,1.16);noise(.012,.089,.23,475,3150);noise(.06,.12,.2,260,1700,.01);break;
    case 'jump':
      noise(0,.22,.36,190,2200,.034,4);sweep(0,.19,.19,104,320,.016,3);break;
    case 'land':
      thump(.63,.86);noise(.036,.18,.39,200,2250);rattle(6,.16,570,2500,.18);break;
    case 'bump':
      thump(.49,1.31);noise(.016,.15,.33,175,1360,.019);break;
    case 'splash':
      noise(0,.38,.39,110,1040,.019,4);noise(.028,.75,.46,550,5300,.077,4.7,.34);
      rattle(27,.57,780,4400,.16);
      for(let i=0;i<9;i++){
        const f=230+random()*660;
        sweep(random()*.41,.067,.068,f,f*1.91,.002,4);
      }
      break;
    case 'rain':
      noise(0,span,.115,620,6000,.003,0);noise(0,span,.075,100,840,.003,0);
      rattle(370,span-.22,1100,6100,.076);break;
    default:throw new Error('Unknown sound '+name);
  }
  // Crossfade the tail onto the head so even noise loops have no seam.
  if(loop){
    end=rate*loop;
    for(let i=0;i<buffer.length-end;i++){
      const t=i/(buffer.length-end);
      buffer[i]=buffer[i]*Math.sqrt(t)+buffer[end+i]*Math.sqrt(1-t);
    }
  }
  const samples=buffer.slice(0,end);
  for(let i=0;i<samples.length;i++)samples[i]=Math.tanh(samples[i]*1.23);
  return {samples,rate,loop:!!loop};
}
