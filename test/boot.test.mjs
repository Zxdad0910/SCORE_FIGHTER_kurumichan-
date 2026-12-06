// 最终版自检验收：在最小 DOM 桩里执行 <script>（含内嵌数据），确认启动流程与刷新流程无异常
import fs from 'node:fs';
const file = process.argv[2] || 'test/out-demo.html';
const html = fs.readFileSync(file, 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);

const store = {};
const mkNode = () => new Proxy(Object.assign(function () {}, { value: '5', textContent: '', innerHTML: '' }), {
  get: (t, k) => (k in t ? t[k] : ['style', 'dataset', 'classList'].includes(k) ? (t[k] || (t[k] = k === 'classList' ? { toggle() {}, add() {}, remove() {}, contains: () => false } : {})) : typeof k === 'string' && /^(then|catch|finally|toJSON|length|constructor)$/.test(k) ? [] : (t[k] = mkNode())),
  set: (t, k, v) => { t[k] = v; return true; },
  apply: () => mkNode(),
});
const calls = [];
globalThis.__NO_BOOT__ = false;
globalThis.confirm = () => true;
globalThis.alert = m => calls.push('alert:' + m);
globalThis.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => (store[k] = String(v)), removeItem: k => { delete store[k]; } };
const one = () => mkNode();
globalThis.document = {
  querySelector: sel => { calls.push('$' + sel); return one(); },
  querySelectorAll: () => [],
  getElementById: () => one(),
  createElement: () => one(), createElementNS: () => one(),
  addEventListener() {}, body: one(),
};
globalThis.window = { addEventListener() {} };
Object.defineProperty(globalThis, 'navigator', { value: { clipboard: { writeText: async () => {} } }, configurable: true });

let ok = true;
for (const b of blocks) {
  try { new Function(b)(); } catch (e) { ok = false; console.log('BOOT ERROR:', e.message, '\n', (e.stack || '').split('\n').slice(0, 4).join('\n')); }
}
console.log('boot ok:', ok);
const S = globalThis.S;
if (S && S.ds) {
  console.log('datasets:', S.ds.exams.length, 'exams,', S.ds.subjects.length, 'symbols,', S.ds.subjects[0].bars.length, 'bars for', S.ds.subjects[0].name);
  console.log('cursor:', S.cursor, 'active:', S.active);
  // 走一遍交互
  try {
    const o = globalThis.order;
    o(S.active, 'long', 10);
    S.cursor = 3; globalThis.equityOf();
    globalThis.setMode('raw');
    globalThis.setMode('rate');
    const eq = globalThis.equityOf();
    console.log('equity after interactions:', eq.equity.toFixed(2), 'positions:', JSON.stringify(S.trade.positions));
  } catch (e) { ok = false; console.log('INTERACTION ERROR:', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); }
} else {
  ok = false;
  console.log('no dataset loaded');
}
console.log('DOM calls made:', calls.length);
console.log(ok ? 'SELFTEST PASS' : 'SELFTEST FAIL');
process.exit(ok ? 0 : 1);
