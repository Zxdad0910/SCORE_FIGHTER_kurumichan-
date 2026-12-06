// 从页面脚本里取出 demoData() 并写入 test/data/sample.json
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const code = readFileSync('index.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
globalThis.__NO_BOOT__ = true;
new Function(code)();
const d = globalThis.demoData();
mkdirSync('test/data', { recursive: true });
writeFileSync('test/data/sample.json', JSON.stringify(d, null, 1));
console.log('wrote test/data/sample.json', JSON.stringify(d).length, 'bytes, exams:', d.exams.length);
