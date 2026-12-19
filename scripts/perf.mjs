// 渲染开销采样：拦截 WebGL 绘制调用，统计单帧 draw call 与三角形数。
//   npm run perf
import { spawn } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const BROWSER = [
  process.env.EDGE_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].filter(Boolean).find(existsSync);
if (!BROWSER) throw new Error('找不到 Edge/Chrome，请设置 EDGE_PATH');

const ROOT = resolve(import.meta.dirname, '..');
const PAGE_URL = 'file:///' + resolve(ROOT, 'index.html').replaceAll('\\', '/');
const PORT = 9335;
const PROFILE = resolve(ROOT, '.qa/tmp/profile-perf');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const HOOK = `(() => {
  const stats = window.__gpu = { calls: 0, triangles: 0, instances: 0 };
  const wrap = (proto, name, instanced) => {
    const original = proto[name];
    if (!original) return;
    proto[name] = function (mode, count, ...rest) {
      const instances = instanced ? (rest.at(-1) | 0 || 1) : 1;
      stats.calls += 1;
      stats.instances += instances;
      stats.triangles += (count | 0) * instances / 3;
      return original.apply(this, arguments);
    };
  };
  for (const proto of [WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype]) {
    wrap(proto, 'drawElements', false); wrap(proto, 'drawArrays', false);
    wrap(proto, 'drawElementsInstanced', true); wrap(proto, 'drawArraysInstanced', true);
  }
})()`;

await rm(PROFILE, { recursive: true, force: true });
const browser = spawn(BROWSER, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
  '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--hide-scrollbars',
  '--window-size=1600,1000', '--no-first-run', PAGE_URL,
], { stdio: 'ignore' });

let ws;
try {
  let target;
  for (let i = 0; i < 80 && !target; i++) {
    try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find(t => t.type === 'page' && t.url.includes('index.html')); } catch {}
    if (!target) await sleep(250);
  }
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pending = new Map();
  ws.onmessage = event => { const m = JSON.parse(event.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; pending.set(mid, m => m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result)); ws.send(JSON.stringify({ id: mid, method, params })); });
  const evaluate = async expression => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: HOOK });
  await send('Page.reload');
  const deadline = Date.now() + 20000;
  while (!await evaluate('!!window.__gpu && document.getElementById("skip")?.disabled === false')) {
    if (Date.now() > deadline) throw new Error('校园首帧未就绪');
    await sleep(200);
  }
  await evaluate('document.getElementById("skip").click(); true');
  const nextFrame = 'new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))';
  await evaluate(nextFrame);
  if (!await evaluate('document.getElementById("intro").hidden')) throw new Error('尚未进入总览');

  // 静止时不渲染（按需绘制），这里手动触发一次单帧。
  await evaluate('window.__gpu.calls = 0; window.__gpu.triangles = 0; window.__gpu.instances = 0; document.getElementById("plus").click(); true');
  await evaluate(nextFrame);
  const frame = await evaluate('window.__gpu');
  if (!frame?.calls) throw new Error('没有采集到总览绘制调用');
  const heap = await evaluate('performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null');
  const nav = await evaluate(`(() => { const e = performance.getEntriesByType('navigation')[0]; return { domReady: Math.round(e.domContentLoadedEventEnd - e.startTime), load: Math.round(e.loadEventEnd - e.startTime) }; })()`);

  console.log(JSON.stringify({
    drawCallsPerFrame: frame.calls,
    drawInstancesPerFrame: frame.instances,
    trianglesPerFrame: Math.round(frame.triangles),
    jsHeapMB: heap,
    timingMs: nav,
    note: 'SwiftShader 软件渲染，仅代表相对量级；真实 GPU 上耗时低一个量级',
  }, null, 2));
} finally {
  ws?.close();
  browser.kill();
  await sleep(300);
}
