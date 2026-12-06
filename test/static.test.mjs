// 静态检查：HTML 中的 id 是否都被 JS 引用时存在、JS 调用的页面函数是否都有定义
import fs from 'node:fs';
const html = fs.readFileSync('index.html', 'utf8');
const js = html.match(/<script>([\s\S]*?)<\/script>/)[1];

// 1) JS 里 $('...') / getElementById 用的 id，必须存在于 HTML
const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
const used = new Set([...js.matchAll(/\$\('#([\w-]+)'\)/g)].map(m => m[1]));
const createdLater = new Set(['symbol-bar', 'toast', 'pg-prev', 'pg-next', 'cursor-line', 'cursor-hline', 'cursor-tag']);
const missing = [...used].filter(id => !ids.has(id) && !createdLater.has(id) && !js.includes(`id="${id}"`));
console.log('HTML ids:', ids.size, '| JS-referenced ids:', used.size);
console.log('missing ids:', missing.length ? missing : 'none');

// 2) 页面函数定义 vs 调用
const defined = new Set([...js.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map(m => m[1]));
const constFns = new Set([...js.matchAll(/const\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/g)].map(m => m[1]));
const builtins = new Set(['if','for','while','switch','catch','function','return','typeof','Number','String','Boolean','Object','Array','Map','Set','JSON','Date','Math','Promise','Error','parseInt','parseFloat','isFinite','isNaN','setTimeout','clearTimeout','setInterval','clearInterval','alert','confirm','fetch','encodeURIComponent','decodeURIComponent','structuredClone','queueMicrotask','requestAnimationFrame','escape','unescape','Symbol','BigInt','Proxy','Reflect']);
const called = new Set([...js.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g)].map(m => m[1]));
const undef = [...called].filter(n => !defined.has(n) && !constFns.has(n) && !builtins.has(n) && !(n in globalThis));
console.log('called-but-undefined:', undef.length ? undef : 'none');

// 3) 重复定义
const defList = [...js.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map(m => m[1]);
const dups = defList.filter((n, i) => defList.indexOf(n) !== i);
console.log('duplicate function defs:', dups.length ? [...new Set(dups)] : 'none');

// 4) 未使用的关键常量（提示性）
for (const name of ['PRICE_H', 'VOL_H', 'TRADE_NAMES', 'sharesPerStep', 'highlight', 'barPriceAt', 'mostCommon', 'exportJson', 'moveCursor', 'paintCursor']) {
  const n = (js.match(new RegExp('\\b' + name + '\\b', 'g')) || []).length;
  console.log(`  ${name}: ${n} refs`);
}
