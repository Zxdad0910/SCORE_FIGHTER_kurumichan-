/* ============================================================
 *  智学网成绩导出（K 线数据采集脚本）
 *  用法：
 *   1. 用 Edge 打开并登录  https://www.zhixue.com
 *      随便点开一次【学情报告 / 成绩单】，确认页面能正常显示分数；
 *   2. 按 F12 → 选择「控制台 / Console」→ 粘贴本文件全部内容 → 回车；
 *   3. 等它跑完，会自动复制到剪贴板、下载一个 zhixue-scores-日期.json；
 *      也可以点【显示数据】把内容复制出来发给我。
 *
 *  说明：只请求你自己账号本来就能看到的数据，不会发送到任何第三方服务器。
 * ============================================================ */
(async () => {
  'use strict';

  const BASE = 'https://ali-bg.zhixue.com';
  const UA_TOKEN_KEY = 'zxw_kline_token_v1';
  const ACADEMIC_YEAR_START = ''; // 可留空；也可写成 "2025-09-01"

  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* ---------- 1. 获取访问令牌（XToken） ---------- */
  // 页面自己请求智学网时用的 XToken 就藏在 window.__fetch / XMLHttpRequest 的请求头里，先截胡它
  let CAPTURED = '';
  function sniff(fn) {
    for (const n of ['fetch', 'XMLHttpRequest']) {
      try {
        const orig = fn[n];
        if (!orig || orig.__zxwSniffed) continue;
        const wrapped = n === 'fetch'
          ? function (input, init) {
              try {
                const h = (init && init.headers) || (input && input.headers);
                if (h) {
                  if (typeof h.get === 'function') { const v = h.get('XToken'); if (v) CAPTURED = v; }
                  else if (typeof h === 'object') { for (const k in h) if (k.toLowerCase() === 'xtoken') CAPTURED = h[k]; }
                }
              } catch (e) {}
              return orig.apply(this, arguments);
            }
          : function () {
              try {
                const xhr = this;
                const origSet = xhr.setRequestHeader;
                xhr.setRequestHeader = function (k, v) { if (String(k).toLowerCase() === 'xtoken') CAPTURED = v; return origSet.apply(this, arguments); };
              } catch (e) {}
              return orig.apply(this, arguments);
            };
        wrapped.__zxwSniffed = true;
        fn[n] = wrapped;
      } catch (e) {}
    }
  }
  sniff(window);
  await sleep(300); // 给页面一点时间发出带 token 的请求

  async function getXToken() {
    if (CAPTURED) return CAPTURED;
    try {
      const c = sessionStorage.getItem(UA_TOKEN_KEY);
      if (c) return c;
    } catch (e) {}
    try {
      const r = await fetch('https://www.zhixue.com/container/app/token/getToken', { credentials: 'include' });
      const j = await r.json();
      if (j && j.result) return j.result;
    } catch (e) {}
    for (const n of ['api', 'request', 'axios', 'http']) {
      try {
        const m = window[n];
        if (m && typeof m.get === 'function') {
          const r = await m.get('/container/app/token/getToken');
          const d = (r && r.data) || r;
          if (d && d.result) return d.result;
        }
      } catch (e) {}
    }
    return '';
  }

  let XTOKEN = await getXToken();
  console.log('%c[智学网导出] 令牌：', 'color:#3b82f6', XTOKEN ? '已获取' : '未获取（将尝试免令牌访问）');

  async function api(path, params = {}, tried = false) {
    const qs = new URLSearchParams({ ...params, _: Date.now() });
    const url = BASE + path + '?' + qs;
    const r = await fetch(url, {
      credentials: 'include',
      headers: {
        Accept: 'application/json, text/plain, */*',
        'X-Requested-With': 'XMLHttpRequest',
        ...(XTOKEN ? { XToken: XTOKEN } : {}),
      },
    });
    const text = await r.text();
    let j = null;
    try {
      j = JSON.parse(text);
    } catch (e) {
      return { errorCode: -1, errorInfo: '非 JSON：' + text.slice(0, 120) };
    }
    const code = j && j.errorCode;
    const needRefresh =
      !tried && (code === 401 || code === 403 || code === 500 || code === 3002 || /token|登录/i.test(j.errorInfo || ''));
    if (needRefresh) {
      XTOKEN = '';
      CAPTURED = '';
      try {
        sessionStorage.removeItem(UA_TOKEN_KEY);
      } catch (e) {}
      await sleep(400);
      sniff(window);
      XTOKEN = await getXToken();
      return api(path, params, true);
    }
    return j;
  }

  const collect = async (path, params, listKey, pageSize = 10) => {
    const out = [];
    for (let p = 1; p <= 200; p++) {
      const j = await api(path, { ...params, pageIndex: p, pageSize });
      if (!j || j.errorCode !== 0 || !j.result) {
        out.push({ __err: (j && (j.errorInfo || ('code ' + j.errorCode))) || '空响应', path });
        break;
      }
      const list = j.result[listKey] || [];
      out.push(...list);
      if (!j.result.hasNextPage || !list.length) break;
      await sleep(80);
    }
    return out;
  };

  /* ---------- 2. 采集 ---------- */
  const payload = {
    source: 'zhixue-kline-snippet',
    exportedAt: new Date().toISOString(),
    user: {},
    errors: [],
    exams: [],
  };

  try {
    const info = await (await fetch('https://www.zhixue.com/container/container/student/account/', {
      credentials: 'include',
    })).json();
    if (info && info.student) {
      payload.user = {
        name: info.student.name,
        code: info.student.code,
        school: info.student.clazz && info.student.clazz.division && info.student.clazz.division.school.name,
        grade: info.student.clazz && info.student.clazz.division && info.student.clazz.division.grade.name,
        clazz: info.student.clazz && info.student.clazz.name,
      };
    }
  } catch (e) {
    payload.errors.push('基础信息：' + e.message);
  }
  console.log('[智学网导出] 账号：', payload.user);

  // 学年
  let years = [];
  {
    const j = await api('/zhixuebao/base/common/academicYear');
    if (j && j.errorCode === 0 && Array.isArray(j.result)) {
      years = j.result.map(y => ({ name: y.name, begin: y.beginTime, end: y.endTime }));
    }
    if (!years.length) {
      const y = new Date().getFullYear();
      const y0 = new Date().getMonth() >= 8 ? y : y - 1;
      years = [{ name: `${y0}-${y0 + 1}`, begin: `${y0}-09-01`, end: `${y0 + 1}-08-31` }];
    }
  }
  payload.years = years;
  const yearFiltered = years.filter(y => !ACADEMIC_YEAR_START || y.begin >= ACADEMIC_YEAR_START);

  // 考试列表
  const examMap = new Map();
  for (const y of yearFiltered) {
    const list = await collect(
      '/zhixuebao/report/exam/getUserExamList',
      { startSchoolYear: y.begin, endSchoolYear: y.end },
      'examList'
    );
    for (const it of list) {
      if (it.__err) {
        payload.errors.push(`考试列表(${y.name})：${it.__err}`);
        continue;
      }
      if (!examMap.has(it.examId)) {
        examMap.set(it.examId, {
          examId: it.examId,
          examName: it.examName,
          examCreateDateTime: it.examCreateDateTime,
          year: y.name,
        });
      }
    }
    console.log(`[智学网导出] 学年 ${y.name}：累计 ${examMap.size} 场考试`);
  }

  const exams = [...examMap.values()].sort(
    (a, b) => String(a.examCreateDateTime).localeCompare(String(b.examCreateDateTime))
  );
  let ok = 0;
  for (let i = 0; i < exams.length; i++) {
    const ex = exams[i];
    const j = await api('/zhixuebao/report/exam/getReportMain', { examId: ex.examId });
    let rec = { ...ex, papers: [] };
    if (j && j.errorCode === 0 && j.result) {
      for (const p of j.result.paperList || []) {
        rec.papers.push({
          subjectName: p.subjectName,
          subjectCode: p.subjectCode,
          paperId: p.paperId,
          userScore: p.userScore,
          standardScore: p.standardScore,
          classRank: p.classRank,
          gradeRank: p.gradeRank,
        });
      }
      const t = j.result.totalScore;
      if (t) {
        rec.total = {
          subjectName: t.subjectName || '总分',
          userScore: t.userScore,
          standardScore: t.standardScore,
          classRank: t.classRank,
          gradeRank: t.gradeRank,
        };
      }
      ok++;
    } else {
      payload.errors.push(`${ex.examName}：${(j && (j.errorInfo || j.errorCode)) || '失败'}`);
    }
    payload.exams.push(rec);
    if (i % 5 === 0) console.log(`[智学网导出] 成绩详情 ${i + 1}/${exams.length}`);
    await sleep(120);
  }

  payload.summary = { exams: exams.length, ok, papers: payload.exams.reduce((s, e) => s + e.papers.length, 0) };
  console.log('[智学网导出] 完成', payload.summary);
  if (payload.errors.length) console.warn('[智学网导出] 部分错误：', payload.errors);

  const json = JSON.stringify(payload);

  /* ---------- 3. 输出 ---------- */
  try {
    await navigator.clipboard.writeText(json);
    console.log('%c[智学网导出] 已复制到剪贴板，直接粘贴到 K 线页面即可', 'color:#22c55e;font-weight:bold');
  } catch (e) {
    console.warn('[智学网导出] 自动复制失败（剪贴板被占用）；请点下方【显示数据】手动复制，或使用下载的文件。', e);
  }

  try {
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `zhixue-scores-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    console.log('[智学网导出] 已下载 JSON 文件');
  } catch (e) {}
  try {
    localStorage.setItem('zxw_kline_last', json);
  } catch (e) {}

  window.__zxwKlineData = payload;
  const btn = document.createElement('button');
  btn.textContent = `📊 显示智学网数据（${payload.summary.ok} 场）`;
  Object.assign(btn.style, {
    position: 'fixed', right: '24px', bottom: '24px', zIndex: 2147483647,
    padding: '12px 18px', borderRadius: '10px', border: 0, cursor: 'pointer',
    background: '#3b82f6', color: '#fff', fontSize: '15px', boxShadow: '0 6px 20px rgba(0,0,0,.3)',
  });
  btn.onclick = () => {
    const w = window.open('', '_blank');
    if (!w) return alert('请允许弹出窗口');
    w.document.write(
      '<meta charset="utf-8"><title>智学网数据 JSON</title>' +
        '<textarea style="width:100%;height:95vh;font:12px monospace">' +
        json.replace(/&/g, '&amp;').replace(/</g, '&lt;') +
        '</textarea>'
    );
    w.document.close();
  };
  document.body.appendChild(btn);

  return payload;
})();
