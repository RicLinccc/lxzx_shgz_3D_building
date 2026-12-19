import * as THREE from 'three';

function dampedValue(rate,tolerance) {
  let value=0,velocity=0;
  return {
    get value(){return value;},
    advance(goal,seconds,instant) {
      const offset=value-goal;
      if(instant||Math.abs(offset)<tolerance&&Math.abs(velocity)<rate*tolerance) {
        value=goal;
        velocity=0;
        return false;
      }
      const decay=Math.exp(-rate*seconds);
      const motion=(velocity+rate*offset)*seconds;
      value=goal+(offset+motion)*decay;
      velocity=(velocity-rate*motion)*decay;
      if((value-goal)*offset<=0) {
        value=goal;
        velocity=0;
        return false;
      }
      return true;
    }
  };
}

export function createOrbitMotion(controls,radius) {
  const goal=controls.object;
  const camera=goal.clone();
  const yaw=dampedValue(33,.00003),pitch=dampedValue(33,.00003),scale=dampedValue(22,.00005);
  const target=new THREE.Vector3();
  let previous=null;
  function update(time,instant=false) {
    const seconds=previous===null?1/60:Math.max(0,(time-previous)/1000);
    const turn=controls.getAzimuthalAngle()-yaw.value;
    const angle=yaw.value+Math.atan2(Math.sin(turn),Math.cos(turn));
    const turning=yaw.advance(angle,seconds,instant);
    const tilting=pitch.advance(controls.getPolarAngle(),seconds,instant);
    const zooming=scale.advance(Math.log(goal.zoom),seconds,instant);
    const moving=turning||tilting||zooming;
    previous=moving?time:null;
    if(instant||!moving) target.copy(controls.target);
    else target.lerp(controls.target,1-Math.exp(-32*seconds));
    camera.top=goal.top;
    camera.bottom=goal.bottom;
    camera.zoom=zooming?Math.exp(scale.value):goal.zoom;
    camera.position.setFromSphericalCoords(radius,pitch.value,yaw.value).add(target);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    return moving;
  }
  return {camera,yaw,pitch,target,update};
}
