// 视觉回归：无头 Edge 打开构建产物，逐个机位截图到 .qa/angles/。
//   npm run shots            全部机位
//   npm run shots -- gate    只截某一号机位（按名称或序号）
// 依赖：本机 Edge；可用 EDGE_PATH 环境变量覆盖。
import { spawn } from 'node:child_process';
import { writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const EDGE_CANDIDATES = [
  process.env.EDGE_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].filter(Boolean);
const BROWSER = EDGE_CANDIDATES.find(existsSync);
if (!BROWSER) throw new Error('找不到 Edge/Chrome，请设置 EDGE_PATH');

const ROOT = resolve(import.meta.dirname, '..');
const PAGE_URL = 'file:///' + resolve(ROOT, 'index.html').replaceAll('\\', '/');
const shuren=process.argv.includes('--shuren');
const soundCheck=process.argv.includes('--sound');
const roam=process.argv.includes('--roam');
const waterCheck=process.argv.includes('--water');
const flyCheck=process.argv.includes('--fly');
const speedCheck=process.argv.includes('--speed');
const OUT_DIR = resolve(ROOT, shuren?'.qa/shuren':'.qa/angles');
const PORT = 9333;
const PROFILE = resolve(ROOT, '.qa/tmp/profile');

// 每张图都显式指定视口，避免窗口尺寸随环境变化导致截图不可比。
const DESKTOP = { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false };

const SHOTS = [
  { name: '01-overview', preset: 0 },
  { name: '02-teaching', preset: 1 },
  { name: '03-west', preset: 2 },
  { name: '04-river', preset: 3 },
  { name: '05-sports', preset: 4 },
  { name: '06-gate', preset: 5 },
  { name: '07-plan', plan: true },
  { name: '08-mobile', preset: 0, viewport: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true } },
  { name: '09-walk', walk: true },
  { name: '10-walk-mobile', walk: true, viewport: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true } },
  { name: '11-lakeside', detail: '湖畔小道' },
  { name: '12-countryside', preset: 0, zoomOut: 6 },
  { name: '13-dorm-south', detail: '宿舍南侧' },
  { name: '14-auditorium', detail: '玉苍报告厅' },
  { name: '15-dining', detail: '食堂外梯' },
  { name: '16-update-terrace', detail: '亲水台阶' },
  { name: '17-update-gallery', detail: '跨河连廊' },
  { name: '18-update-main', detail: '综合楼' },
  { name: '19-weather-cloudy', preset: 0, weather: 'cloudy', tilt: 0 },
  { name: '20-weather-rain', preset: 0, weather: 'rain', tilt: 90 },
  { name: '21-weather-clear', preset: 0, weather: 'clear', tilt: 180 },
  { name: '22-weather-fog', walk: true, weather: 'fog' },
  { name: '23-weather-snow', walk: true, weather: 'snow', hour: 18, viewport: {width:390,height:844,deviceScaleFactor:1,mobile:true} },
  { name: '24-weather-night', preset: 0, weather: 'rain', hour: 0, viewport: {width:390,height:844,deviceScaleFactor:1,mobile:true} },
  { name: '25-intro', intro: true },
  { name: '26-main-dusk', detail: '综合楼', weather: 'clear', hour: 18, rotate: -148 },
  { name: '27-detail-parking', detail: '北侧停车场' },
  { name: '28-detail-meeting', detail: '会议室' },
  { name: '29-detail-dorm', detail: '宿舍正门' },
  { name: '30-detail-heya', detail: '走廊与楼梯' },
  { name: '31-detail-pond', detail: '荷花池' },
];

const sleep = ms => new Promise(r => setTimeout(r, ms));

// 机位动画约 790ms，且场景只在变化时重绘。连续两帧截图字节一致才算稳定，
// 避免抓到动画中途造成回归对比的假差异。
async function settledScreenshot(client) {
  let previous = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    const { data } = await client.send('Page.captureScreenshot', { format: 'png' });
    if (data === previous) return data;
    previous = data;
    await sleep(350);
  }
  throw new Error('画面在 3 秒内没有稳定下来');
}

class Cdp {
  #ws; #id = 0; #pending = new Map(); logs = [];
  constructor(ws) {
    this.#ws = ws;
    ws.onmessage = event => {
      const message = JSON.parse(event.data);
      if (message.id && this.#pending.has(message.id)) { this.#pending.get(message.id)(message); this.#pending.delete(message.id); }
      else if (message.method === 'Runtime.exceptionThrown') this.logs.push('EXCEPTION ' + (message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text));
      else if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') this.logs.push('ERROR ' + message.params.entry.text);
      else if (message.method === 'Runtime.consoleAPICalled') this.logs.push('CONSOLE ' + message.params.args.map(a => a.value ?? a.description ?? '').join(' '));
    };
  }
  static async open(url) {
    for (let attempt = 0; attempt < 80; attempt++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
        const target = list.find(t => t.type === 'page' && t.url.includes('index.html'));
        if (target) {
          const ws = new WebSocket(target.webSocketDebuggerUrl);
          await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
          return new Cdp(ws);
        }
      } catch {}
      await sleep(250);
    }
    throw new Error('无法连接浏览器调试端口');
  }
  send(method, params = {}) {
    const id = ++this.#id;
    return new Promise((res, rej) => {
      this.#pending.set(id, m => m.error ? rej(new Error(`${method}: ${JSON.stringify(m.error)}`)) : res(m.result));
      this.#ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? '页面脚本异常');
    return r.result.value;
  }
  close() { this.#ws.close(); }
}

const filters=process.argv.slice(2).filter(s=>!s.startsWith('--'));
const shots=shuren?[
  {name:'entry',intro:true},{name:'overview',preset:0},{name:'plan',plan:true},
  {name:'tower',detail:'校名塔楼'},{name:'gate',preset:5},{name:'teaching',preset:1},
  {name:'court',preset:4},{name:'garden',preset:3},{name:'yard',preset:2},
  {name:'west',detail:'西侧道路'},{name:'north',detail:'北楼'},{name:'east',detail:'东侧楼群'},
  {name:'basketball',detail:'篮球场'},{name:'avenue',detail:'林荫道'},
  {name:'plaza',detail:'门前广场'},{name:'mobile',preset:0,viewport:SHOTS[7].viewport},
  {name:'night',preset:0,weather:'clear',hour:0},
  {name:'walk',walk:true,weather:'clear',hour:12}
]:SHOTS;
const selected=shots.filter((s,i)=>!filters.length||filters.some(value=>s.name.includes(value)||String(i+1)===value));
if (!selected.length) throw new Error(`没有匹配的机位：${filters.join(', ')}`);

await mkdir(OUT_DIR, { recursive: true });
await rm(PROFILE, { recursive: true, force: true });

const browser = spawn(BROWSER, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
  '--disable-extensions', '--disable-background-networking', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--hide-scrollbars',
  '--window-size=1600,1000', '--no-first-run', '--no-default-browser-check', PAGE_URL,
], { stdio: 'ignore' });

let client;
try {
  client = await Cdp.open(PAGE_URL);
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Log.enable');
  await client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  for(let i=0;!await client.eval('document.getElementById("skip")?.disabled===false');i++) {
    if(i>100)throw new Error('学校选择器未就绪 '+client.logs.join(' '));
    await sleep(100);
  }
  const blank = await client.eval('document.getElementById("message").textContent');
  if (blank) throw new Error('场景未就绪：' + blank + (client.logs.length ? '\n' + client.logs.join('\n') : ''));
  if(shuren)await client.eval(`document.querySelector('[data-school="shuren"]').click();true`);
  if (!speedCheck&&!flyCheck&&!waterCheck&&!soundCheck&&!roam&&!process.argv.includes('--tools')&&selected.some(shot => shot.intro)) {
    await client.send('Emulation.setDeviceMetricsOverride', DESKTOP);
    const image = await settledScreenshot(client);
    await writeFile(resolve(OUT_DIR, '25-intro.png'), Buffer.from(image, 'base64'));
    console.log('  ✓ 25-intro.png');
    if(shuren) {
      await client.send('Emulation.setDeviceMetricsOverride',SHOTS[7].viewport);
      const mobile=await settledScreenshot(client);
      await writeFile(resolve(OUT_DIR,'entry-mobile.png'),Buffer.from(mobile,'base64'));
      await client.send('Emulation.setDeviceMetricsOverride',DESKTOP);
    }
  }
  if(process.argv.includes('--flight'))await client.send('Emulation.setEmulatedMedia',{features:[]});
  await client.eval('document.getElementById("skip").click(); true');
  for(let i=0;!await client.eval('document.getElementById("intro").hidden');i++) {
    if(i>200)throw new Error('未进入校园总览 '+client.logs.join(' '));
    await sleep(100);
  }
  if(!speedCheck||!process.argv.includes('--flight'))
    await client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const title=await client.eval('document.querySelector("h1").textContent');
  if(!title.includes(shuren?'树人中学':'灵溪中学'))throw new Error('学校不匹配 '+title);
  await client.eval(`const slider=document.getElementById('time');slider.value=900;slider.dispatchEvent(new Event('input'));true`);

  if(speedCheck){
    const snapshot=async (name,width,height)=>{
      await client.send('Emulation.setDeviceMetricsOverride',{...DESKTOP,width,height,mobile:width<760});
      await client.eval('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))');
      const {data}=await client.send('Page.captureScreenshot',{format:'png'});
      await writeFile(resolve(OUT_DIR,name+'.png'),Buffer.from(data,'base64'));
    };
    const key=async()=>client.eval('window.dispatchEvent(new KeyboardEvent("keydown",{code:"KeyT"}));true');
    const check=async expected=>{
      const actual=await client.eval('document.querySelector("#speed span").textContent');
      if(actual!==expected+'×')throw new Error('Speed '+actual+' expected '+expected);
    };
    await check(1);
    await key();await check(.1);
    await snapshot('speed-map',1100,700);
    await client.eval('document.getElementById("walk").click();true');
    for(let i=0;!await client.eval('document.body.classList.contains("walking")');i++){
      if(i>120)throw new Error(client.logs.join(' '));
      await sleep(100);
    }
    await check(.1);
    await key();await check(.25);
    await snapshot('speed-walk',960,600);
    await snapshot('speed-mobile',375,812);
    await client.eval('document.getElementById("speed").click();true');
    await check(.5);
    for(const rate of [1,2,4,8,16,.1]){
      await key();await check(rate);
    }
    await client.eval('document.getElementById("map").click();true');
    await check(.1);
    console.log('Speed keyboard cycle, touch button and overview/character transitions passed.');
  }else if(flyCheck){
    await client.send('Emulation.setDeviceMetricsOverride',{...DESKTOP,width:960,height:600});
    if(!shuren)await client.eval('const m=document.getElementById("detail");m.value=23;m.dispatchEvent(new Event("change"));true');
    await client.eval('document.getElementById("walk").click();true');
    for(let i=0;!await client.eval('document.body.classList.contains("walking")');i++){
      if(i>120)throw new Error(client.logs.join(' '));
      await sleep(100);
    }
    const snap=async name=>{
      await client.eval('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))');
      const {data}=await client.send('Page.captureScreenshot',{format:'png'});
      await writeFile(resolve(OUT_DIR,name+'.png'),Buffer.from(data,'base64'));
    };
    await snap('fly-start');
    await client.eval('document.getElementById("perspective").click();true');
    await snap('fly-doors');
    await client.eval('document.getElementById("perspective").click();true');
    await client.eval(`new Promise(resolve=>{
      const key=(type,code)=>window.dispatchEvent(new KeyboardEvent(type,{code}));
      key('keydown','Space');key('keyup','Space');key('keydown','Space');
      let last,elapsed=0;
      function frame(t){
        if(last)elapsed+=Math.min(.1,(t-last)/1000);
        last=t;
        if(elapsed<3.8)requestAnimationFrame(frame);
        else {key('keyup','Space');resolve(true);}
      }
      requestAnimationFrame(frame);
    })`);
    if(!await client.eval('document.body.classList.contains("flying")'))throw new Error('flight failed');
    for(const [type,touchPoints] of [['touchStart',[{x:280,y:150}]],['touchMove',[{x:280,y:446}]],['touchEnd',[]]])
      await client.send('Input.dispatchTouchEvent',{type,touchPoints});
    await snap('fly-high');
    await client.send('Emulation.setDeviceMetricsOverride',{...DESKTOP,width:390,height:844,mobile:true});
    await snap('fly-mobile');
    console.log('Flight mode rendered on desktop and mobile');
  }else if(waterCheck){
    await client.send('Emulation.setDeviceMetricsOverride',{...DESKTOP,width:960,height:600});
    await client.eval(shuren?'document.querySelectorAll("nav button")[3].click();true':
      'const detailMenu=document.getElementById("detail");detailMenu.value=20;detailMenu.dispatchEvent(new Event("change"));true');
    await client.eval('document.getElementById("walk").click();true');
    for(let i=0;!await client.eval('document.body.classList.contains("walking")');i++){
      if(i>120)throw new Error(client.logs.join(' '));
      await sleep(100);
    }
    const touch=async(type,x,y)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y}]:[]});
    await touch('touchStart',240,150);
    await touch('touchMove',shuren?240:568,shuren?188:218);
    await touch('touchEnd');
    const snap=async name=>{
      await client.eval('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))');
      const {data}=await client.send('Page.captureScreenshot',{format:'png'});
      await writeFile(resolve(OUT_DIR,name+'.png'),Buffer.from(data,'base64'));
    };
    await snap('water-view');
    await client.eval('document.getElementById("fire").click();true');
    await snap('water-impact');
    await snap('water-after');
    console.log('Water and bridge rendering checked.');
  }else if(roam){
    if(!shuren)throw new Error('Use --shuren --roam');
    await client.send('Emulation.setDeviceMetricsOverride',{...DESKTOP,width:800,height:500});
    await client.eval('document.getElementById("walk").click();true');
    for(let i=0;!await client.eval('document.body.classList.contains("walking")');i++){
      if(i>120)throw new Error(client.logs.join(' '));
      await sleep(100);
    }
    // Back across the south road, then coast to a stop facing the school.
    await client.eval(`new Promise(resolve=>{
      const key=(type,code)=>window.dispatchEvent(new KeyboardEvent(type,{code}));
      let last,elapsed=0;
      function frame(t){
        if(last)elapsed+=Math.min(.1,(t-last)/1000);
        last=t;
        if(elapsed<2.32)requestAnimationFrame(frame);
        else {
          key('keyup','KeyS');key('keyup','ShiftLeft');
          resolve(true);
        }
      }
      key('keydown','ShiftLeft');key('keydown','KeyS');
      requestAnimationFrame(frame);
    })`);
    await client.eval('new Promise(r=>{let n=0;function step(){if(++n>6)r(true);else requestAnimationFrame(step)}step()})');
    const {data}=await client.send('Page.captureScreenshot',{format:'png'});
    await writeFile(resolve(OUT_DIR,'outside.png'),Buffer.from(data,'base64'));
    console.log('Shuren south road walk completed.');
  }else if(soundCheck){
    await client.send('Emulation.setDeviceMetricsOverride',{...DESKTOP,width:960,height:600});
    // Meter the actual master output, with no changes to the production bundle.
    await client.eval(`(()=>{
      const connect=AudioNode.prototype.connect;
      AudioNode.prototype.connect=function(dest,...args){
        if(dest===this.context.destination){
          window.meter=this.context.createAnalyser();
          meter.fftSize=4096;
          connect.call(this,meter);
          AudioNode.prototype.connect=connect;
        }
        return connect.call(this,dest,...args);
      };
      window.peak=()=>{
        const a=new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(a);
        return a.reduce((m,x)=>Math.max(m,Math.abs(x)),0);
      };
      document.querySelector('[data-weather=rain]').click();
    })()`);
    await client.send('Runtime.evaluate',{expression:'document.getElementById("walk").click()',userGesture:true});
    for(let i=0;!await client.eval('document.body.classList.contains("walking")&&window.meter?.context.state==="running"&&peak()>.001');i++){
      if(i>60)throw new Error('No game audio '+client.logs.join(' '));
      await sleep(150);
    }
    const click=async id=>client.eval('document.getElementById("'+id+'").click();true');
    const snap=async name=>{
      const {data}=await client.send('Page.captureScreenshot',{format:'png'});
      await writeFile(resolve(OUT_DIR,name+'.png'),Buffer.from(data,'base64'));
    };
    console.log('Rain peak',await client.eval('peak()'));
    await click('sound');
    await client.eval('const volumeSlider=document.getElementById("volume");volumeSlider.value=47;volumeSlider.dispatchEvent(new Event("input"));true');
    await snap('sound');
    await click('mute');await sleep(350);
    if(await client.eval('peak()>.0001||document.getElementById("volume").value!=="0"'))throw new Error('Mute failed');
    await client.send('Input.dispatchKeyEvent',{type:'keyDown',key:'n',code:'KeyN'});
    await client.send('Input.dispatchKeyEvent',{type:'keyUp',key:'n',code:'KeyN'});
    for(let i=0;!await client.eval('peak()>.001&&volumeSlider.value==="47"');i++){
      if(i>20)throw new Error('Unmute failed '+await client.eval('[peak(),volumeSlider.value,meter.context.state]')+client.logs.join(' '));
      await sleep(180);
    }
    await client.eval('document.querySelector("[data-weather=clear]").click();document.querySelectorAll("#hotbar button")[1].click();true');
    await click('fire');
    await client.send('Emulation.setDeviceMetricsOverride',{...SHOTS[7].viewport,deviceScaleFactor:1});
    await sleep(450);
    await snap('sound-mobile');
    await click('map');await sleep(350);
    if(await client.eval('peak()>.0001'))throw new Error('Overview still playing');
    console.log('Volume, mute, keyboard restore and overview silence passed.');
  }else if(process.argv.includes('--tools')){
    await client.send('Emulation.setDeviceMetricsOverride',{...DESKTOP,width:1100,height:700});
    await client.eval('document.getElementById("walk").click();true');
    for(let i=0;!await client.eval('document.body.classList.contains("walking")');i++){
      if(i>120)throw new Error(client.logs.join(' '));
      await sleep(100);
    }
    const snapshot=async name=>{
      const {data}=await client.send('Page.captureScreenshot',{format:'png'});
      await writeFile(resolve(OUT_DIR,name+'.png'),Buffer.from(data,'base64'));
    };
    const frame='new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))';
    const checkWarning=async()=>{
      const ok=await client.eval(`(()=>{
        const warning=document.querySelector('.disclaimer'),box=warning.getBoundingClientRect();
        return warning.textContent==='⚠️虚拟物理效果演示，现实请勿模仿'&&
          getComputedStyle(warning).color==='rgb(204, 204, 204)'&&box.width>0&&box.left>=0&&
          box.right<=innerWidth&&innerWidth-box.right<30&&box.bottom<=innerHeight&&
          innerHeight-box.bottom<28&&box.top>=document.querySelector('#hotbar').getBoundingClientRect().bottom;
      })()`);
      if(!ok)throw new Error('Warning missing or overlapping hotbar');
    };
    await checkWarning();
    for(const slot of [1,2,3,4,5,6,7,8,9]){
      await client.eval(`document.querySelectorAll('#hotbar button')[${slot-1}].click();true`);
      await client.eval(frame);
      if(slot===4){
        await client.eval('document.getElementById("perspective").click();true');
        await checkWarning();
      }
      const name=await client.eval('document.querySelector("#toolName").textContent');
      console.log(slot,name);
      if(!name||!await client.eval(`document.querySelectorAll('#hotbar button')[${slot-1}].getAttribute('aria-pressed')==='true'`))throw new Error('Tool selection failed');
      await client.eval('document.getElementById("fire").click();true');
      await client.eval(frame);
      await snapshot('tool-'+slot);
      if(slot!==8)await client.eval('document.getElementById("restore").click();true');
      if(client.logs.some(line=>line.startsWith('EXCEPTION')))throw new Error(client.logs.join(' '));
    }
    await client.send('Emulation.setDeviceMetricsOverride',{...SHOTS[7].viewport,deviceScaleFactor:1});
    await client.eval(frame);
    await checkWarning();
    await snapshot('tools-mobile');
    await client.eval('document.getElementById("map").click();true');
    if(await client.eval('document.querySelector(".disclaimer").getClientRects().length'))throw new Error('warning visible in overview');
  }
  for (const shot of speedCheck||flyCheck||waterCheck||soundCheck||roam||process.argv.includes('--tools')?[]:selected) {
    if (shot.intro) continue;
    await client.send('Emulation.setDeviceMetricsOverride', shot.viewport ?? DESKTOP);
    await sleep(400);
    const action = shot.walk ? 'document.getElementById("walk").click()' : shot.plan ? 'document.getElementById("plan").click()' : `document.querySelectorAll('nav button')[${shot.preset}].click()`;
    if (shot.detail) {
      await client.eval(`(() => {
        const menu = document.getElementById('detail');
        menu.value = Array.from(menu.options).find(option => option.text === ${JSON.stringify(shot.detail)}).value;
        menu.dispatchEvent(new Event('change'));
        return true;
      })()`);
    } else await client.eval(action + '; true');
    if(shot.weather) await client.eval(`(() => {
      if(${!!shot.walk}) document.getElementById('walkTime').click();
      document.querySelector('[data-weather="${shot.weather}"]').click();
      const hour=${shot.hour??null};
      if(hour!==null) document.querySelector('[data-hour="'+hour+'"]').click();
      const angle=${shot.tilt??null};
      if(angle!==null) {
        document.getElementById('tiltToggle').click();
        const tilt=document.getElementById('tilt');
        tilt.value=angle;
        tilt.dispatchEvent(new Event('input'));
        if(document.getElementById('tiltValue').textContent!==angle+'°') throw new Error('角度未更新');
      }
      return true;
    })()`);
    await sleep(900);
    if (shot.rotate) {
      for (const [type,offset] of [['mousePressed',0],['mouseMoved',shot.rotate],['mouseReleased',shot.rotate]]) {
        await client.send('Input.dispatchMouseEvent',{type,x:800+offset,y:500,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1});
      }
      await sleep(500);
    }
    if (shot.zoomOut) await client.eval(`for(let step=0;step<${shot.zoomOut};step++) document.getElementById('minus').click(); true`);
    const data = await settledScreenshot(client);
    await writeFile(resolve(OUT_DIR, shot.name + '.png'), Buffer.from(data, 'base64'));
    console.log('  ✓ ' + shot.name + '.png');
  }
  if (client.logs.some(line=>!line.startsWith('CONSOLE '))) throw new Error(client.logs.join('\n'));
  if (client.logs.length) console.log(client.logs.join('\n'));
  else console.log('页面无 JS 报错');
} finally {
  client?.close();
  browser.kill();
  await sleep(300);
}
