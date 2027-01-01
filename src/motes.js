import * as T from 'three';

// Sample the real shore mask once. Each point has its own phase and speed
// and is depth tested against the trees, bridges and the walking character.
export function createMotes(campus,water,lighting) {
  const {mesh,level,contains}=water;
  mesh.geometry.computeBoundingBox();
  const {min,max}=mesh.geometry.boundingBox;
  const positions=[],seeds=[];
  const count=Math.min(520,Math.ceil((max.x-min.x)*(max.z-min.z)/21));
  let state=648;
  const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
  for(let i=0;i<count*32&&seeds.length<count;i++) {
    const x=T.MathUtils.lerp(min.x,max.x,random()),z=T.MathUtils.lerp(min.z,max.z,random());
    if(!contains(x,z))continue;
    positions.push(x,level+.48+random()**2*4.6,z);
    seeds.push(random());
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('seed',new T.Float32BufferAttribute(seeds,1));
  const uniforms={seconds:{value:0},day:{value:1},brightness:{value:1},height:{value:1}};
  const points=new T.Points(geometry,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float seconds,day,height;
      attribute float seed;
      varying float glow;
      void main(){
        float t=seconds*(.42+.38*seed)+seed*137.;
        vec3 p=position+vec3(sin(.93*t),.36*sin(2.3*t),cos(t*.71));
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        float scale=.5*height*projectionMatrix[1][1]/max(.1,gl_Position.w);
        gl_PointSize=clamp(scale*(.52+.42*seed)*(1.-day*.37),2.,19.);
        glow=(.14+.86*pow(.5+.5*sin(t*3.2),2.))*smoothstep(.6,4.,scale);
      }`,
    fragmentShader:`
      uniform float day,brightness;
      varying float glow;
      void main(){
        vec2 d=gl_PointCoord*2.-1.;
        float r=dot(d,d);
        float halo=exp(-r*5.)*.37+exp(-r*38.);
        vec3 tint=mix(vec3(1.,.85,.20),vec3(1.,.90,.70),day);
        gl_FragColor=vec4(tint,halo*glow*brightness);
      }`
  }));
  // Reflections and the main view use different render resolutions.
  const size=new T.Vector2();
  points.onBeforeRender=renderer=>{
    uniforms.height.value=renderer.getRenderTarget()?.height??renderer.getDrawingBufferSize(size).y;
  };
  campus.add(points);
  return function update(seconds) {
    uniforms.seconds.value=seconds;
    uniforms.day.value=lighting.day;
    uniforms.brightness.value=(1.-lighting.cover)*(.93-.37*lighting.day);
    points.visible=lighting.cover<.8;
  };
}
