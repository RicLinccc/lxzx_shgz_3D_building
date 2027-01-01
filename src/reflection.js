import * as T from 'three';
import { shadeWater } from './water.js';

// Both campuses have one continuous water level. The mirrored camera keeps
// the projection of the active view, including orthographic zoom and tilt.
export function createReflection(renderer,scene,water,mist) {
  const {mesh,level}=water;
  mesh.geometry.computeBoundingBox();
  mesh.updateWorldMatrix(true,false);
  const bounds=mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
  const target=new T.WebGLRenderTarget(1,1);
  const uniforms={
    mirrorMap:{value:target.texture},mirrorProjection:{value:new T.Matrix4()},
    mirrorStrength:{value:0},flowTime:{value:0},rain:{value:0},horizon:{value:mist.color}
  };
  shadeWater(water,uniforms);
  const ortho=new T.OrthographicCamera(),perspective=new T.PerspectiveCamera();
  const frustum=new T.Frustum(),projection=new T.Matrix4();
  const direction=new T.Vector3(),up=new T.Vector3(0,1,0);
  const clip=[new T.Plane(up,-level-.005)];
  const orientation=new T.Quaternion(),position=new T.Vector3();
  let lastFrame=-Infinity,lastFlow=-Infinity,lastCamera=null;

  return function reflect(view,time,seconds,rain) {
    uniforms.flowTime.value=seconds;
    uniforms.rain.value=Number(rain);
    view.updateMatrixWorld();
    projection.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection);
    if(!mesh.visible||view.position.y<=level||!frustum.intersectsBox(bounds)) {
      uniforms.mirrorStrength.value=0;
      return;
    }
    // A zoomed-in orthographic view samples a subset of the same reflection.
    // Reuse its projection while the view stays inside the captured rectangle.
    if(uniforms.mirrorStrength.value&&lastCamera===view){
      const samePose=orientation.equals(view.quaternion)&&position.equals(view.position);
      if(view.isOrthographicCamera&&!renderer.shadowMap.needsUpdate&&samePose&&
         view.zoom>=ortho.zoom&&view.zoom<=ortho.zoom*1.6&&view.top===ortho.top&&seconds-lastFlow<.5)return;
      if(view.isPerspectiveCamera&&time-lastFrame<(samePose?100:38))return;
    }
    const mirror=view.isPerspectiveCamera?perspective:ortho;
    mirror.copy(view);
    mirror.position.y=2*level-view.position.y;
    view.getWorldDirection(direction).reflect(up);
    mirror.up.set(0,1,0).applyQuaternion(view.quaternion).reflect(up);
    mirror.lookAt(direction.add(mirror.position));
    mirror.updateMatrixWorld();
    uniforms.mirrorProjection.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    const {width,height}=renderer.domElement;
    const scale=Math.min(.5,896/Math.max(width,height));
    target.setSize(Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale)));
    const planes=renderer.clippingPlanes,output=renderer.getRenderTarget();
    mesh.visible=false;
    try {
      renderer.clippingPlanes=clip;
      renderer.setRenderTarget(target);
      renderer.render(scene,mirror);
    } finally {
      renderer.setRenderTarget(output);
      renderer.clippingPlanes=planes;
      mesh.visible=true;
    }
    lastCamera=view;
    orientation.copy(view.quaternion);
    position.copy(view.position);
    lastFrame=time;
    lastFlow=seconds;
    uniforms.mirrorStrength.value=1;
  };
}
