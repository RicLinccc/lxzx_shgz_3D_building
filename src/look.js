// Collect relative mouse motion separately from touch/drag coordinates.
// A cursor warp at lock acquisition or focus change must not rotate the camera.
export function createMouseLook() {
  const sensitivity=.0021;
  let x=0,y=0,lastTime=-Infinity,lastSize=0,settleUntil=0;
  function reset(now) {
    x=y=lastSize=0;
    lastTime=-Infinity;
    settleUntil=now+55;
  }
  function move(dx,dy,time) {
    const size=Math.hypot(dx,dy);
    if(!Number.isFinite(size)||!size||time<settleUntil)return;
    // Preserve a sustained fast sweep, reject isolated large recenter events.
    const recent=time-lastTime<40;
    const threshold=recent?Math.max(128,Math.min(360,lastSize*5)):180;
    if(size>threshold)return;
    x+=dx;y+=dy;lastTime=time;lastSize=size;
  }
  function consume(dt,apply) {
    if(!x&&!y)return;
    // Limit bursts after a stalled frame without adding a smoothing delay to small turns.
    const angle=Math.hypot(x,y)*sensitivity;
    const budget=Math.max(.16,Math.min(.48,dt*22));
    const factor=sensitivity*Math.min(1,budget/angle);
    apply(x*factor,y*factor);
    x=y=0;
  }
  return {reset,move,consume};
}
