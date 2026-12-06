// 数据层回归测试：日期/满分/环节字符串/原始分数/导出往返
import fs from 'node:fs';
const code = fs.readFileSync('index.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];

const store = {};
const stubEl = () => new Proxy(Object.assign(function () {}, { value: '5', textContent: '', innerHTML: '' }), {
  get: (t, k) => (k in t ? t[k] : typeof k === 'string' && /^(then|catch|finally|toJSON)$/.test(k) ? undefined : stubEl()),
  set: () => true,
  apply: () => stubEl(),
});
globalThis.__NO_BOOT__ = true;
globalThis.confirm = () => true;
globalThis.alert = () => {};
globalThis.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => (store[k] = String(v)), removeItem: k => { delete store[k]; } };
globalThis.document = { querySelector: () => stubEl(), querySelectorAll: () => [], getElementById: () => stubEl(), createElement: () => stubEl(), createElementNS: () => stubEl(), addEventListener() {}, body: stubEl() };
globalThis.window = { addEventListener() {} };
Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
new Function(code)();

const S = globalThis.S;
const results = [];
const check = (name, ok, extra = '') => { results.push((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); };

// 1) 混合日期格式
const ds1 = globalThis.normalize({ papers: [
  { date: '2025/9/1', examName: 'A', subjectName: '数学', score: 100, fullScore: 150 },
  { date: '2025-10-05 09:00', examName: 'B', subjectName: '数学', score: 120, fullScore: 150 },
  { date: '20251020', examName: 'C', subjectName: '数学', score: 135, fullScore: 150 },
  { date: '2025年11月3日', examName: 'D', subjectName: '数学', score: 140, fullScore: 150 },
] });
const dates = ds1.subjects[0].bars.map(b => b.date);
check('mixed date formats normalized & sorted', dates.join('|') === '2025-09-01 00:00|2025-10-05 09:00|2025-10-20 00:00|2025-11-03 00:00', dates.join(' | '));

// 2) 缺满分：早期缺、后期满分不同，应按该科众数补
const ds2 = globalThis.normalize({ exams: [
  { examName: 'E1', examCreateDateTime: '2025-09-01', papers: [{ subjectName: '数学', userScore: 120 }] },
  { examName: 'E2', examCreateDateTime: '2025-10-01', papers: [{ subjectName: '数学', userScore: 90, standardScore: 150 }] },
] });
const b2 = ds2.subjects[0].bars;
check('missing full-score filled from other exams', b2[0].standard === 150 && Math.abs(b2[0].rate - 80) < 1e-9, `std=${b2[0].standard} rate=${b2[0].rate}`);

// 3) 环节里 rate 是字符串
const ds3 = globalThis.normalize({ exams: [
  { examName: 'E1', examCreateDateTime: '2025-09-01', papers: [{ subjectName: '语文', userScore: 100, standardScore: 150,
    parts: [{ name: '客观题', rate: '55.5' }, { name: '主观题', rate: '72.25' }] }] },
] });
const b3 = ds3.subjects[0].bars[0];
check('string part rate -> numeric high/low', b3.high === 72.25 && b3.low === 55.5, `hi=${b3.high} lo=${b3.low}`);
check('high/low bracket rate', b3.high >= b3.rate && b3.low <= b3.rate);

// 4) OHLC 合法性 + 开盘=上次收盘
const sample = JSON.parse(fs.readFileSync('test/data/sample.json', 'utf8'));
const ds4 = globalThis.normalize(sample);
let bad = 0;
for (const s of ds4.subjects) s.bars.forEach((b, i) => {
  if (!(b.h >= Math.max(b.o, b.c) - 1e-9 && b.l <= Math.min(b.o, b.c) + 1e-9)) bad++;
  if (i > 0 && Math.abs(b.o - s.bars[i - 1].c) > 1e-9 && S.mode === 'rate') bad++;
  if (!(b.rate >= 0 && b.rate <= 100)) bad++;
});
check('sample OHLC valid', bad === 0, `bad=${bad}`);

// 5) 原始分数模式 + 导出往返
S.ds = ds4;
S.mode = 'raw';
const ds5 = globalThis.normalize({
  exams: ds4.exams.map(e => ({ examName: e.examName, examCreateDateTime: e.date, papers: e.papers.map(p => ({ subjectName: p.subjectName, userScore: p.userScore, standardScore: p.standardScore, parts: p.parts })) })),
});
const ywRaw = ds5.subjects.find(s => s.key === '语文');
check('raw mode close == score', ywRaw.bars[24].c === ywRaw.bars[24].score, `C=${ywRaw.bars[24].c} score=${ywRaw.bars[24].score}`);
check('raw mode open == prev score', ywRaw.bars[24].o === ywRaw.bars[23].score);
S.mode = 'rate';

// 导出结构可再次导入
const exported = JSON.parse(JSON.stringify({
  exams: ds4.exams.map(e => ({ examName: e.examName, examCreateDateTime: e.date, papers: e.papers.map(p => ({ subjectName: p.subjectName, userScore: p.userScore, standardScore: p.standardScore })) })),
}));
const ds6 = globalThis.normalize(exported);
const r1 = ds4.subjects.find(s => s.key === '数学').bars.map(x => x.rate.toFixed(4)).join(',');
const r2 = ds6.subjects.find(s => s.key === '数学').bars.map(x => x.rate.toFixed(4)).join(',');
check('export -> import round trip stable', r1 === r2);

// 6) 总分识别不误伤
check('total detection', globalThis.S && ds4.subjects.find(s => s.key === '总分').kind === 'total' && ds4.subjects.find(s => s.key === '数学').kind === 'paper');

console.log(results.join('\n'));
console.log(results.some(r => r.startsWith('FAIL')) ? 'HAS FAILURES' : 'ALL PASS');
