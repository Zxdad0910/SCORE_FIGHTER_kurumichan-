// 构建：把真实成绩 JSON 内嵌进页面，生成可直接双击打开的最终 HTML
// 用法: node build.mjs [数据文件] [输出文件]
import fs from 'node:fs';
import path from 'node:path';

const src = path.resolve('index.html');
const dataFile = path.resolve(process.argv[2] || 'zhixue-scores.json');
const outFile = path.resolve(process.argv[3] || '成绩K线.html');

let html = fs.readFileSync(src, 'utf8');
let data = null;
if (fs.existsSync(dataFile)) {
  const raw = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  // 只保留有分数的卷子，控制体积
  if (Array.isArray(raw.exams)) {
    raw.exams = raw.exams.filter(e => (e.papers || []).some(p => p.userScore != null) || (e.total && e.total.userScore != null));
  }
  data = JSON.stringify(raw);
}

const inject = data
  ? `<script>window.__ZXW_EMBED__ = ${data};</script>\n`
  : '';

// 在页面主脚本之前注入数据（<script> 主脚本是最后一个）
const idx = html.lastIndexOf('<script>');
html = html.slice(0, idx) + inject + html.slice(idx);

fs.writeFileSync(outFile, html, 'utf8');
console.log('built:', outFile);
console.log('  size:', (fs.statSync(outFile).size / 1024).toFixed(1), 'KB');
console.log('  embedded data:', data ? (data.length / 1024).toFixed(1) + ' KB' : '(none)');
console.log('  title:', (html.match(/<title>(.*?)<\/title>/) || [])[1]);
