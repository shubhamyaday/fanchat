// Packs the exported demo into two files: app.html (the app, everything inside) and index.html (the phone frame around it).
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
const from = process.argv[2] ?? 'demo-dist', js = readdirSync(join(from, '_expo/static/js/web')); if (js.length !== 1) throw new Error('Expected one script');
let code = readFileSync(join(from, '_expo/static/js/web', js[0]), 'utf8');
code = code.replace(/(["'`])(\/assets\/[^"'`]+?\.(ttf|png))\1/g, (_m, _q, p, ext) => JSON.stringify(`data:${ext === 'ttf' ? 'font/ttf' : 'image/png'};base64,${readFileSync(join(from, decodeURI(p))).toString('base64')}`)).replaceAll('\ufffd', '\\uFFFD').replace(/<\/script/gi, '<\\/script');
mkdirSync('demo-out', { recursive: true });
writeFileSync('demo-out/app.html', `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Fanchat</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{height:100%;margin:0}body{overflow:hidden}#root{display:flex;height:100%;flex:1}</style>
<script>for(const k of ['pushState','replaceState']){const f=history[k].bind(history);history[k]=(s,t)=>{try{f(s,t)}catch{}}}</script></head><body><div id="root"></div><script>${code}</script></body></html>`);
writeFileSync('demo-out/index.html', readFileSync('demo/frame.html', 'utf8'));
