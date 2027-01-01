const speeds=[.1,.25,.5,1,2,4,8,16];

export function createTimeScale(button,onChange,ready) {
  // 首次直接进入慢镜头，随后按列表循环，包括中间的正常速度。
  let index=-1;
  function next() {
    if(!ready())return;
    index=(index+1)%speeds.length;
    const speed=speeds[index];
    button.querySelector('span').textContent=speed+'×';
    button.classList.toggle('changed',speed!==1);
    button.title='模拟速度 '+speed+'× · T 切换至 '+speeds[(index+1)%speeds.length]+'×';
    button.setAttribute('aria-label',button.title);
    onChange(speed);
  }
  button.onclick=next;
  addEventListener('keydown',event=>{
    if(event.code!=='KeyT'||event.repeat||event.isComposing||event.ctrlKey||event.metaKey||
       event.altKey||event.defaultPrevented||event.target?.isContentEditable||
       event.target?.matches?.('textarea,input:not([type=range])'))return;
    event.preventDefault();
    next();
  });
  return {
    advance(seconds,step){
      const rate=speeds[index]??1;
      // 先限制卡顿造成的补帧，再变速。单步小于物理引擎的积累上限。
      const realTime=Math.min(.1,seconds);
      const duration=realTime*rate;
      const count=Math.max(1,Math.ceil(duration/.05));
      for(let i=0;i<count;i++)step(duration/count,seconds*rate/count,realTime/count);
      return duration;
    }
  };
}
