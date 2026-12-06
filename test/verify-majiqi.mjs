// 校验马佳琪的模拟数据：结构、字段、分布、唯一性，以及能否被页面正常解析
import fs from 'node:fs';
const file = '马佳琪-模拟成绩.json';
const raw = JSON.parse(fs.readFileSync(file, 'utf8'));

const out = [];
const ok = (name, cond, extra = '') => out.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);

ok('学生姓名', raw.user.name === '马佳琪' && raw.student.name === '马佳琪');
const graded = raw.exams.filter(e => e.papers.length);
ok('有成绩的考试场数 = 1000', graded.length === 1000, String(graded.length));
ok('缺考场次单独标注', raw.exams.length - graded.length === 2 && raw.exams.filter(e => !e.papers.length).every(e => e.status && e.total === null));
const papers = graded.reduce((n, e) => n + e.papers.length, 0);
const withTotal = graded.filter(e => e.total).length;
ok('单科成绩记录数 = 场数×9', papers === graded.length * 9, String(papers));
ok('另有总分记录', withTotal === graded.length, String(withTotal));
ok('summary.records 一致', raw.summary.records === papers);
ok('summary 与数据一致', raw.summary.exams === graded.length && raw.summary.records === papers && raw.summary.examsAll === raw.exams.length);

const ids = new Set(raw.exams.map(e => e.examName + '@' + e.examCreateDateTime));
ok('考试 id 唯一', ids.size === raw.exams.length, `${ids.size}/${raw.exams.length}`);

const dates = raw.exams.map(e => e.examCreateDateTime).sort();
ok('日期升序且格式统一', dates.every(d => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(d)) &&
  raw.exams.every((e, i) => i === 0 || e.examCreateDateTime >= raw.exams[i - 1].examCreateDateTime),
  `${dates[0]} → ${dates.at(-1)}`);

const subs = new Set();
let badScore = 0, badParts = 0, badRank = 0, badRate = 0;
for (const e of raw.exams) {
  for (const p of e.papers) {
    subs.add(p.subjectName);
    if (!(p.userScore >= 0 && p.userScore <= p.standardScore)) badScore++;
    if (!(p.classRank >= 1 && p.classRank <= 52 && p.gradeRank >= 1)) badRank++;
    const r = p.userScore / p.standardScore * 100;
    if (!(r > 0 && r <= 100)) badRate++;
    const mian = p.parts.find(x => x.name === '卷面');
    const sum = p.parts.filter(x => x.name !== '卷面').reduce((n, x) => n + x.score, 0);
    if (!mian || mian.score !== p.userScore || sum !== p.userScore) badParts++;
  }
  if (!e.total) continue;
  const ts = e.papers.reduce((n, p) => n + p.userScore, 0);
  if (ts !== e.total.userScore) badParts++;
}
ok('分数均在 [0, 满分] 内', badScore === 0, String(badScore));
ok('环节合计 = 卷面分 = 总分', badParts === 0, String(badParts));
ok('班排/年排合法', badRank === 0, String(badRank));
ok('9 门学科齐全', subs.size === 9, [...subs].join('、'));

// 分布
const rates = graded.flatMap(e => e.papers.map(p => p.userScore / p.standardScore * 100)).sort((a, b) => a - b);
const q = f => rates[Math.floor(f * (rates.length - 1))].toFixed(1);
const bySub = {};
for (const e of raw.exams) for (const p of e.papers) {
  (bySub[p.subjectName] ||= []).push(p.userScore / p.standardScore * 100);
}
console.log('学科平均得分率（前 100 场 vs 后 100 场）：');
for (const [k, v] of Object.entries(bySub)) {
  const head = v.slice(0, 100), tail = v.slice(-100);
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  console.log(`  ${k}: ${avg(head).toFixed(1)}% → ${avg(tail).toFixed(1)}%  (整体 ${avg(v).toFixed(1)}%)`);
}
console.log(`得分率分位：P10=${q(0.1)} P50=${q(0.5)} P90=${q(0.9)}`);
console.log('考试名称示例：', [...new Set(raw.exams.map(e => e.examName))].slice(0, 8).join('、'), '…');

// 用页面自带的解析器处理一遍
const code = fs.readFileSync('index.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const store = {};
const stub = () => new Proxy(Object.assign(function () {}, { value: '5', textContent: '', innerHTML: '' }), {
  get: (t, k) => (k in t ? t[k] : typeof k === 'string' && /^(then|catch|finally|toJSON)$/.test(k) ? undefined : stub()),
  set: () => true, apply: () => stub(),
});
globalThis.__NO_BOOT__ = true;
globalThis.confirm = () => true; globalThis.alert = () => {};
globalThis.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => (store[k] = String(v)), removeItem: k => { delete store[k]; } };
globalThis.document = { querySelector: () => stub(), querySelectorAll: () => [], getElementById: () => stub(), createElement: () => stub(), createElementNS: () => stub(), addEventListener() {}, body: stub() };
globalThis.window = { addEventListener() {} };
Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
new Function(code)();
const t0 = Date.now();
const ds = globalThis.normalize(raw);
const ms = Date.now() - t0;
ok('页面解析成功', !!ds && ds.subjects.length === 10, `解析耗时 ${ms}ms`);
console.log('  品种:', ds.subjects.map(s => `${s.name}(${s.bars.length})`).join(' '));
console.log('  考试场数:', ds.exams.length, '| 警告:', ds.meta.warnings.length);

console.log('\n' + out.join('\n'));
console.log(out.some(l => l.startsWith('FAIL')) ? 'HAS FAILURES' : 'ALL PASS');
