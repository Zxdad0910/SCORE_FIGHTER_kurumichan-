// 交易引擎自测：JS 逻辑跑在最小 DOM 桩上，渲染路径用 "__LOCKED__" 跳过
const fs = await import('node:fs');
const code = fs.readFileSync('index.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];

const store = {};
function node(extra = {}) {
  return Object.assign({
    value: '5', textContent: '', innerHTML: '', style: {}, dataset: {}, files: [],
    classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
    addEventListener() {}, appendChild() {}, remove() {}, insertBefore() {}, removeChild() {}, querySelectorAll: () => [], querySelector: () => null,
    setAttribute() {}, getAttribute: () => null, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 520 }),
  }, extra);
}
globalThis.__NO_BOOT__ = true;
globalThis.confirm = () => true;
globalThis.alert = () => {};
globalThis.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => (store[k] = String(v)), removeItem: k => { delete store[k]; } };
globalThis.document = {
  querySelector: () => node(), querySelectorAll: () => [], getElementById: () => node(),
  createElement: () => node(), createElementNS: () => node(), addEventListener() {},
  body: node(),
};
globalThis.window = { addEventListener() {}, __rt: 0 };
Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
new Function(code)();

const S = globalThis.S;
const ds = globalThis.normalize(JSON.parse(fs.readFileSync('test/data/sample.json', 'utf8')));
S.ds = ds;
S.active = '语文';
S.cursor = ds.subjects.find(s => s.key === '语文').bars.length - 1;
globalThis.resetSim();

const eq = () => globalThis.equityOf();
console.log('start equity:', eq().equity.toFixed(2));
const o = globalThis.order;
o('语文', 'long', 20);
console.log('after buy  : qty', S.trade.positions['语文'].qty, 'avg', S.trade.positions['语文'].avg.toFixed(2), 'cash', S.trade.cash.toFixed(2));
o('语文', 'long', 10);
console.log('after add  : qty', S.trade.positions['语文'].qty, 'avg', S.trade.positions['语文'].avg.toFixed(2));
o('语文', 'short', 40);
console.log('after flip :', JSON.stringify(S.trade.positions['语文']), 'realized', S.trade.realized.toFixed(2));
o('英语', 'short', 5);
console.log('pos count  :', Object.keys(S.trade.positions).length, 'mv', eq().mv.toFixed(2));
globalThis.flatten();
console.log('after flat : positions', Object.keys(S.trade.positions).length, 'equity', eq().equity.toFixed(2), 'realized', S.trade.realized.toFixed(2));
console.log('history    :', S.trade.history.map(h => h.key + '/' + h.action).join(', '));

S.trade.cash = 10;
o('语文', 'long', 100);
console.log('cash guard : positions', JSON.stringify(S.trade.positions));

S.mode = 'raw';
const ds2 = globalThis.normalize(JSON.parse(fs.readFileSync('test/data/sample.json', 'utf8')));
const b = ds2.subjects.find(s => s.kind === 'total').bars.at(-1);
console.log('raw total  : score', b.score, 'C', b.c.toFixed(1), 'H', b.h.toFixed(1), 'L', b.l.toFixed(1), 'O', b.o.toFixed(1));

const ds3 = globalThis.normalize({ papers: [
  { date: '2026-03-01', examName: 'X', subjectName: '数学', score: '110', fullScore: 150 },
  { date: '2026-04-01', examName: 'Y', subjectName: '数学', score: '125.5' },
] });
console.log('messy ok   :', ds3.subjects[0].bars.length, 'warnings', JSON.stringify(ds3.meta.warnings));
