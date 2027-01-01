import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const depthFunctions=`
  #include <packing>
  varying vec2 screenUV;
  uniform sampler2D depthMap;
  uniform vec2 pixel,clipRange,aoSize;
  uniform float focal;
  uniform bool perspective;

  float distanceFromDepth(float d) {
    float n=clipRange.x,f=clipRange.y;
    return perspective?n*f/(n+(1.-d)*(f-n)):mix(n,f,d);
  }
`;

// Reconstruct neighbouring points from the scene depth. The shorter of
// the two derivatives avoids using the far wall as a foreground normal.
const aoShader=depthFunctions+`
  vec2 center;
  vec3 offsetAt(vec2 delta,float z) {
    vec2 uv=center+delta*pixel;
    float sampleZ=distanceFromDepth(texture2D(depthMap,uv).r);
    float dz=z-sampleZ;
    vec2 xy=perspective?delta*sampleZ-(center-.5)/pixel*dz:delta;
    return vec3(xy/focal,dz);
  }
  vec3 tangent(vec2 dir,float z) {
    vec3 a=offsetAt(dir,z),b=offsetAt(-dir,z);
    return abs(a.z)<abs(b.z)?a:-b;
  }
  float occlusion(float z) {
    if(z>=clipRange.y*.9999)return 1.;
    vec3 normal=normalize(cross(tangent(vec2(1,0),z),tangent(vec2(0,1),z)));
    float pxPerUnit=focal/(perspective?z:1.);
    float radius=perspective?2.7:7.;
    float reach=clamp(pxPerUnit*radius,3.,36.);
    float a=dot(mod(floor(gl_FragCoord.xy),2.),vec2(.43,.86));
    vec2 dir=vec2(cos(a),sin(a));
    float sum=0.;
    for(int i=0;i<16;i++) {
      vec2 delta=round(dir*(1.+(reach-1.)*(float(i)+.5)/16.));
      vec3 v=offsetAt(delta,z);
      float dist=max(length(v),.0001);
      float cosine=max(0.,dot(normal,v)/dist-.105);
      sum+=cosine*(1.-smoothstep(.0,radius,dist));
      dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
    }
    return 1.-min(.48,sum*.115)*smoothstep(.24,1.4,pxPerUnit);
  }
  void main(){
    center=(floor(screenUV/pixel)+.5)*pixel;
    float d=texture2D(depthMap,center).r;
    gl_FragColor=vec4(packDepthToRGB(d),occlusion(distanceFromDepth(d)));
  }
`;

// Depth-aware upsampling keeps contact shadows from bleeding onto the sky
// and neighbouring objects. Store depth in RGB so this also works on RGBA8.
const fragmentShader=depthFunctions+`
  uniform sampler2D image,occluded;
  uniform float day,dusk,cover;
  float ambient() {
    float z=distanceFromDepth(texture2D(depthMap,screenUV).r);
    vec2 p=screenUV*aoSize-.5,f=fract(p);
    float tolerance=(perspective?z:1.)*4./focal+.04;
    float sum=.012,weight=.012;
    for(int y=0;y<2;y++)for(int x=0;x<2;x++){
      vec2 offset=vec2(x,y);
      vec4 tap=texture2D(occluded,(floor(p)+offset+.5)/aoSize);
      float dz=(distanceFromDepth(unpackRGBToDepth(tap.rgb))-z)/tolerance;
      vec2 b=mix(1.-f,f,offset);
      float w=b.x*b.y/(1.+dz*dz);
      sum+=w*tap.a;
      weight+=w;
    }
    return sum/weight;
  }
  void main() {
    vec4 sampleColor=texture2D(image,screenUV);
    // MSAA edges are premultiplied. Keep the separate sky canvas visible.
    if(sampleColor.a<.001){gl_FragColor=vec4(0.);return;}
    vec3 c=sampleColor.rgb/sampleColor.a;
    float lum=dot(c,vec3(.2126,.7152,.0722));
    c*=mix(ambient(),1.,smoothstep(.8,1.6,lum));
    float shade=1.-smoothstep(.035,.36,lum);
    float warm=smoothstep(.23,.96,lum)*(1.-.72*cover);
    c*=1.+shade*vec3(-.078,.018,.11)+warm*vec3(.055,.012,-.045);
    c*=1.+dusk*vec3(.14,.015,-.065);
    vec3 film=ACESFilmicToneMapping(c);
    c=mix(min(vec3(1.),c),film,.69);
    c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.055-.11*cover);
    c+=vec3(.002,.003,.005)*(1.-day*.55);
    vec2 edge=(screenUV-.5)*2.;
    c*=1.-.13*smoothstep(.36,1.96,dot(edge,edge));
    gl_FragColor=vec4(max(c,vec3(0.)),sampleColor.a);
    #include <colorspace_fragment>
    gl_FragColor.rgb*=sampleColor.a;
  }
`;

export function createFilm(renderer,scene,lighting) {
  renderer.toneMapping=T.ACESFilmicToneMapping;
  const hdr=!!scene.environment;
  const gl=renderer.getContext();
  const samples=gl.getInternalformatParameter(gl.RENDERBUFFER,hdr?gl.RGBA16F:gl.RGBA8,gl.SAMPLES);
  const target=new T.WebGLRenderTarget(1,1,{
    type:hdr?T.HalfFloatType:T.UnsignedByteType,depthTexture:new T.DepthTexture(1,1),
    samples:samples.find(n=>n<=4)??0
  });
  const ao=new T.WebGLRenderTarget(1,1,{
    depthBuffer:false,magFilter:T.NearestFilter,minFilter:T.NearestFilter
  });
  const uniforms={
    image:{value:target.texture},depthMap:{value:target.depthTexture},
    occluded:{value:ao.texture},aoSize:{value:new T.Vector2()},
    pixel:{value:new T.Vector2()},clipRange:{value:new T.Vector2()},
    perspective:{value:false},focal:{value:1},day:{value:1},dusk:{value:0},cover:{value:0}
  };
  const pass=fragmentShader=>new FullScreenQuad(new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,fragmentShader,
    vertexShader:`varying vec2 screenUV;
      void main(){screenUV=uv;gl_Position=vec4(position.xy,0.,1.);}`
  }));
  const shade=pass(aoShader),grade=pass(fragmentShader);
  return function draw(view) {
    const {width,height}=renderer.domElement;
    const scale=Math.min(1,Math.sqrt(3000000/(width*height)));
    const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
    target.setSize(w,h);
    ao.setSize(Math.ceil(w/2),Math.ceil(h/2));
    uniforms.aoSize.value.set(ao.width,ao.height);
    uniforms.pixel.value.set(1/w,1/h);
    uniforms.clipRange.value.set(view.near,view.far);
    uniforms.focal.value=h*.5*view.projectionMatrix.elements[5];
    uniforms.perspective.value=!!view.isPerspectiveCamera;
    const {day,twilight,cover}=lighting;
    uniforms.day.value=day;
    uniforms.dusk.value=twilight;
    uniforms.cover.value=cover;
    renderer.toneMappingExposure=1.12-.23*day+.08*cover;
    renderer.setRenderTarget(target);
    renderer.render(scene,view);
    renderer.setRenderTarget(ao);
    shade.render(renderer);
    renderer.setRenderTarget(null);
    grade.render(renderer);
  };
}
