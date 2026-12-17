import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const bundle = await build({entryPoints:['src/main.js'], bundle:true, minify:true, write:false, target:'es2020'});
const page = await readFile('src/template.html', 'utf8');
const output = page.replace('<!--bundle-->', () => `<script>${bundle.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script>`);
await writeFile('index.html', output);
console.log('Built index.html:', Buffer.byteLength(output), 'bytes');
if (process.argv.includes('--serve')) {
  createServer(async (request, response) => {
    if (!['/', '/index.html'].includes(request.url)) return response.writeHead(404).end();
    response.writeHead(200, {'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store'});
    response.end(await readFile('index.html'));
  }).listen(5173,'127.0.0.1', () => console.log('http://127.0.0.1:5173'));
}
