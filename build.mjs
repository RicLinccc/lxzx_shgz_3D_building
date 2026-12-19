// 构建：把 src/main.js 打包内联进 src/template.html，产出单文件 index.html。
//   node build.mjs           一次性构建
//   node build.mjs --serve   构建后本地预览 http://127.0.0.1:5173
//   node build.mjs --watch   监听 src/ 变更自动重建（配合 --serve 即为 npm run dev）
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { watch } from 'node:fs';

const watchMode = process.argv.includes('--watch');
const serveMode = process.argv.includes('--serve') || watchMode;
const PORT = 5173;

const options = { entryPoints: ['src/main.js'], bundle: true, minify: true, write: false, target: 'es2020', logLevel: 'silent', loader: {'.jpg':'dataurl'} };

async function emit() {
  const started = performance.now();
  const bundle = await build(options);
  const page = await readFile('src/template.html', 'utf8');
  if (!page.includes('<!--bundle-->')) throw new Error('src/template.html 里找不到 <!--bundle--> 占位符，拒绝产出没有脚本的页面');
  // 用函数替换，避免 bundle 里的 $& 等被当成替换模式；
  // 转义 </script 防止提前闭合，转义 <!-- 防止进入 script-data-escaped 状态。
  const inline = bundle.outputFiles[0].text.replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--');
  const output = page.replace('<!--bundle-->', () => `<script>${inline}</script>`);
  await writeFile('index.html', output);
  console.log(`Built index.html: ${Buffer.byteLength(output)} bytes in ${Math.round(performance.now() - started)} ms`);
}

await emit();

if (watchMode) {
  console.log('Watching src/ — 修改 src/*.js 或 src/template.html 会自动重建');
  let timer;
  watch('src', { recursive: true }, (_event, file) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      emit().then(() => console.log(`  ↳ ${file} 已重建`)).catch(error => console.error('Build failed:', error.message));
    }, 80);
  });
}

if (serveMode) {
  createServer(async (request, response) => {
    const pathname = new URL(request.url, 'http://127.0.0.1').pathname;
    if (pathname !== '/' && pathname !== '/index.html') return response.writeHead(404).end();
    try {
      const body = await readFile('index.html');
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(body);
    } catch (error) {
      response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end(String(error));
    }
  }).listen(PORT, '127.0.0.1', () => console.log(`http://127.0.0.1:${PORT}`));
}
