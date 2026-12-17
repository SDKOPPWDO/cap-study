// 掃描「講義」和「練習」資料夾，產生 content.json（網站讀這個檔案來顯示內容）
// GitHub 每次有檔案變動時會自動執行；老師不需要手動跑。
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const ROOT = process.argv[2] || '.';
const SUBJ = { 國文: 'chi', 英文: 'eng', 數學: 'math', 地科: 'earth', 理化: 'sci', 生物: 'bio', 歷史: 'hist', 地理: 'geo', 公民: 'civ', 社會: 'soc' };
const GRADES = ['國一上', '國一下', '國二上', '國二下', '國三上', '國三下', '總複習'];
const warnings = [];
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function parseName(file) {
  const base = path.basename(file).replace(/\.[^.]+$/, '');
  const parts = base.split('_');
  if (parts.length < 3) return { error: `檔名要用「科目_學期_標題」，例如「數學_國二上_乘法公式」` };
  const [s, g, ...rest] = parts;
  if (!SUBJ[s]) return { error: `科目「${s}」看不懂，請用：${Object.keys(SUBJ).join('、')}` };
  if (!GRADES.includes(g)) return { error: `學期「${g}」看不懂，請用：${GRADES.join('、')}` };
  let order = 999, title = rest.join('_');
  if (rest.length > 1 && /^\d+$/.test(rest[0])) { order = +rest[0]; title = rest.slice(1).join('_'); }
  return { subject: SUBJ[s], subjectName: s, grade: g, order, title: title.trim() };
}
const listFiles = dir => { const p = path.join(ROOT, dir); return fs.existsSync(p) ? fs.readdirSync(p).filter(f => !f.startsWith('.') && !f.startsWith('~') && !/^readme\.md$/i.test(f)).sort() : []; };
const idOf = (kind, file) => kind + '-' + crypto.createHash('sha1').update(path.basename(file).normalize('NFC')).digest('hex').slice(0, 10);

/* ---------- 講義 ---------- */
const handouts = [];
for (const f of listFiles('講義')) {
  const ext = path.extname(f).toLowerCase();
  if (!['.html', '.htm', '.pdf', '.md'].includes(ext)) { warnings.push(`講義/${f}：不支援的檔案類型（可以用 .html、.pdf、.md）`); continue; }
  const n = parseName(f);
  if (n.error) { warnings.push(`講義/${f}：${n.error}`); continue; }
  let desc = '';
  const full = path.join(ROOT, '講義', f);
  if (ext === '.html' || ext === '.htm') {
    const t = fs.readFileSync(full, 'utf8');
    const m = t.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i) || t.match(/<p[^>]*>([^<]{6,120})/i);
    if (m) desc = m[1].trim();
  } else if (ext === '.md') {
    const t = fs.readFileSync(full, 'utf8').split(/\r?\n/).find(l => l.trim() && !l.startsWith('#'));
    if (t) desc = t.trim().slice(0, 100);
  } else desc = 'PDF 講義';
  handouts.push({ id: idOf('h', f), subject: n.subject, grades: [n.grade], order: n.order, title: n.title, desc, file: '講義/' + f, type: ext === '.pdf' ? 'pdf' : ext === '.md' ? 'md' : 'html' });
}
handouts.sort((a, b) => a.subject.localeCompare(b.subject) || GRADES.indexOf(a.grades[0]) - GRADES.indexOf(b.grades[0]) || a.order - b.order || a.title.localeCompare(b.title, 'zh-Hant'));

/* ---------- 引導（逐題檢討時給學生的思考步驟） ---------- */
const GUIDES = {};
for (const f of listFiles('引導')) {
  if (!/\.txt$/i.test(f)) continue;
  let subj = '';
  for (const raw of fs.readFileSync(path.join(ROOT, '引導', f), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = raw.trim(); if (!line || line.startsWith('#')) continue;
    const sm = line.match(/^【\s*([^】]+?)\s*】$/); if (sm) { subj = sm[1]; GUIDES[subj] = GUIDES[subj] || {}; continue; }
    const m = line.match(/^([^：:]+)[：:]\s*(.+)$/);
    if (m && subj) GUIDES[subj][m[1].trim()] = m[2].split(/[／]/).map(x => esc(x.trim())).filter(Boolean);
  }
}


/* 文章：「／／」換行；含「｜」的連續行變成表格（第一行是表頭） */
/* 折線圖：〔折線圖：標題；x1,x2,…；y1,y2,…〕→ 內嵌 SVG（題目、選項、文章都能用） */
function lineChart(title, xs, ys) {
  const X = xs.split(',').map(s => s.trim()), Y = ys.split(',').map(Number);
  const W = 320, H = 190, L = 52, R = 22, T = title ? 30 : 12, B = 26, mx = Math.max(...Y) || 1, s0 = mx / 4, mg = Math.pow(10, Math.floor(Math.log10(s0))), nn = s0 / mg, step = (nn <= 1 ? 1 : nn <= 2 ? 2 : nn <= 2.5 ? 2.5 : nn <= 5 ? 5 : 10) * mg, top = Math.ceil(mx / step) * step;
  const px = i => L + (W - L - R) * (X.length > 1 ? i / (X.length - 1) : .5), py = v => T + (H - T - B) * (1 - v / top);
  const fmtN = v => v >= 1000 ? (v % 1000 ? (v / 1000).toFixed(1) : v / 1000) + 'k' : String(+v.toFixed(2));
  const ticks = []; for (let v = 0; v <= top + 1e-9; v += step) ticks.push(v);
  return `<svg class="qchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${title || '折線圖'}">` +
    (title ? `<text x="${W / 2}" y="16" text-anchor="middle" class="qc-t">${title}</text>` : '') +
    ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${py(v)}" y2="${py(v)}" class="qc-g"/><text x="${L - 5}" y="${py(v) + 4}" text-anchor="end" class="qc-l">${fmtN(v)}</text>`).join('') +
    `<line x1="${L}" x2="${L}" y1="${T}" y2="${H - B}" class="qc-a"/><line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" class="qc-a"/>` +
    X.map((x, i) => `<text x="${px(i)}" y="${H - 8}" text-anchor="middle" class="qc-l">${x}</text>`).join('') +
    `<polyline fill="none" class="qc-p" points="${Y.map((v, i) => px(i) + ',' + py(v)).join(' ')}"/>` +
    Y.map((v, i) => `<circle cx="${px(i)}" cy="${py(v)}" r="3.5" class="qc-d"/>`).join('') + '</svg>';
}
const chartify = s => String(s).replace(/〔折線圖：([^；〕]*)；([^；〕]+)；([^〕]+)〕/g, (m, t, x, y) => lineChart(t.trim(), x, y));
function fmtPassage(v) {
  const rows = v.split('／／'); if (!rows.some(r => r.includes('｜'))) return esc(v).replace(/／／/g, '<br>');
  let out = '', tb = [];
  const flush = () => { if (!tb.length) return; out += '<table class="ptab">' + tb.map((r, i) => '<tr>' + r.split('｜').map(c => i === 0 ? `<th>${esc(c.trim())}</th>` : `<td>${esc(c.trim())}</td>`).join('') + '</tr>').join('') + '</table>'; tb = []; };
  rows.forEach(r => { if (r.includes('｜')) tb.push(r); else { flush(); out += (out ? '<br>' : '') + esc(r); } });
  flush(); return out;
}
/* ---------- 練習 ---------- */
function parseTxt(text, file) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  const set = { title: '', description: '', feedback: 'end', topics: {}, questions: [], handoutName: '' };
  let sec = '', secLv = 0;
  let q = null, field = null; const errs = [];
  const KEY = /^(標題|說明|回饋|講義|答案|解析|單元|難度|提示|引導|聽力|文章|圖片)\s*[：:]\s*(.*)$/;
  // 段落名稱有「考古題、基測、會考、特別、★」→ 這段的題目在作答畫面特別框起來
  const BOXSEC = t => /考古|基測|會考|特別|★/.test(t);
  const SEC = /^(?:【\s*([^】]+?)\s*】|#+\s*(.+))$/;
  const SECLV = t => /超難|超級|魔王/.test(t) ? 4 : /複習/.test(t) ? 2 : /基礎|基本|簡單/.test(t) ? 1 : /進階|中等|普通/.test(t) ? 2 : /困難|挑戰|難/.test(t) ? 3 : 0;
  const finish = () => {
    if (!q) return;
    let bad = false;
    if (!q.answer.length) { errs.push(`第 ${q._n} 題沒有「答案：」，這題先不會出現`); bad = true; }
    else if (q.options.length === 1) { errs.push(`第 ${q._n} 題只有一個選項，這題先不會出現`); bad = true; }
    else if (q.options.length) {
      const L = q.answer[0].trim().toUpperCase().replace(/[（）()]/g, '');
      const i = 'ABCDEFGH'.indexOf(L);
      if (i < 0 || i >= q.options.length) { errs.push(`第 ${q._n} 題的答案「${q.answer[0]}」要寫選項字母（A、B、C…），這題先不會出現`); bad = true; }
      q.answer = 'ABCDEFGH'[i]; q.type = 'choice';
    } else { q.type = 'input'; delete q.options; }
    if (bad) { q = null; return; }
    q.topic = q.topic || set.title || '綜合';
    if (q.topic && !set.topics[q.topic]) set.topics[q.topic] = {};
    if (q.tip && q.topic) set.topics[q.topic].tip = q.tip;
    q.q = chartify(q.q); if (q.options) q.options = q.options.map(chartify);
    q._sec = sec; if (BOXSEC(sec)) q.box = sec.replace(/^★\s*/, ''); delete q.tip; delete q._n; set.questions.push(q); q = null;
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { field = null; continue; }
    const sm = line.match(SEC);
    if (sm) { finish(); sec = (sm[1] || sm[2]).trim(); secLv = SECLV(sec); field = null; continue; }
    const km = line.match(KEY);
    const qm = line.match(/^(\d+)\s*[.、．)）]\s*(.+)$/);
    const om = q && line.match(/^[(（]?([A-Ha-h])[)）.、．]\s*(.+)$/);
    if (qm && !(q && field === 'q' && false)) { finish(); q = { _n: +qm[1], q: esc(qm[2]), options: [], answer: [], explain: '', topic: '', level: secLv || 1 }; field = 'q'; continue; }
    if (km) {
      const [, k, v] = km;
      if (!q) { if (k === '標題') set.title = v; else if (k === '說明') set.description = v; else if (k === '回饋') set.feedback = /立即|每題/.test(v) ? 'each' : 'end'; else if (k === '講義') set.handoutName = v.trim(); continue; }
      if (k === '答案') q.answer = v.split(/[／｜|，、]/).map(s => s.trim()).filter(Boolean);
      else if (k === '解析') { q.explain = esc(v); field = 'explain'; }
      else if (k === '單元') q.topic = v;
      else if (k === '難度') q.level = Math.min(4, Math.max(1, parseInt(v) || 1));
      else if (k === '聽力') q.listen = v.trim();
      else if (k === '文章') q.passage = chartify(fmtPassage(v));
      else if (k === '提示') q.tip = v;
      else if (k === '圖片') q.img = v.trim();
      else if (k === '引導') q.guide = v.split(/[／]/).map(x => esc(x.trim())).filter(Boolean);
      continue;
    }
    if (om) { q.options.push(esc(om[2])); field = 'opt'; continue; }
    if (q && field === 'q') { q.q += '<br>' + esc(line); continue; }
    if (q && field === 'explain') { q.explain += '<br>' + esc(line); continue; }
    if (!q) continue;
  }
  finish();
  if (!set.questions.length) errs.push('沒有可以用的題目（題目要用「1.」「2.」開頭，每題都要有「答案：」），整份先不會出現');
  if (!set.title) set.title = path.basename(file).replace(/\.[^.]+$/, '').split('_').slice(2).join('_');
  set.questions.forEach(q => { if (!q.topic) q.topic = set.title; if (!set.topics[q.topic]) set.topics[q.topic] = {}; });
  errs.forEach(e => warnings.push(`${file}：${e}`));
  return set;
}
const sets = [], exams = [];
const SECLVG = t => /基礎|基本|簡單/.test(t) ? 1 : /進階|中等|普通/.test(t) ? 2 : /困難|挑戰|難/.test(t) ? 3 : 0;
function scanSets(DIR, sets) {
for (const f of listFiles(DIR)) {
  const ext = path.extname(f).toLowerCase();
  if (!['.txt', '.json'].includes(ext)) { warnings.push(`${DIR}/${f}：不支援的檔案類型（可以用 .txt 或 .json）`); continue; }
  const n = parseName(f);
  if (n.error) { warnings.push(`${DIR}/${f}：${n.error}`); continue; }
  const text = fs.readFileSync(path.join(ROOT, DIR, f), 'utf8');
  let s;
  if (ext === '.json') { try { s = JSON.parse(text); } catch (e) { warnings.push(`${DIR}/${f}：JSON 格式錯誤`); continue; } }
  else s = parseTxt(text, DIR + "/" + f);
  if (!s.questions || !s.questions.length) continue;
  Object.assign(s, { id: idOf(DIR === '考試' ? 'e' : 'p', f), subject: n.subjectName, grade: n.grade, title: s.title || n.title, published: true, fromFile: true, file: DIR + '/' + f, order: n.order });
  // 對應講義：檔頭「講義：」優先，否則用標題開頭比對同科同學期的講義
  const same = handouts.filter(h => h.subject === n.subject);
  let h = null;
  if (s.handoutName) { h = same.find(x => x.title === s.handoutName) || same.find(x => x.title.includes(s.handoutName) || s.handoutName.includes(x.title));
    if (!h) warnings.push(`${DIR}/${f}：找不到講義「${s.handoutName}」，這份練習會放在${n.subjectName}${n.grade}底下`); }
  if (!h) h = same.filter(x => x.grades.includes(n.grade) && s.title.startsWith(x.title)).sort((a, b) => b.title.length - a.title.length)[0] || null;
  if (h) s.handout = h.id;
  delete s.handoutName;
  // 分段（【基礎】【進階】【困難】）：每段是一份小練習，學生可以自己選先做哪段
  // 【基礎】【進階】【困難】只決定每題的難度（題號方格的顏色），整份還是一份試卷
  s.questions.forEach(q => delete q._sec);
  const G = GUIDES[n.subjectName] || {};
  for (const t of Object.keys(s.topics || {})) if (G[t]) s.topics[t].guide = G[t];
  s.count = s.questions.length;
  s.description = s.description || `共 ${s.count} 題`;
  sets.push(s);
}
}
scanSets('練習', sets);
scanSets('考試', exams);
const out = { generated: new Date().toISOString(), handouts, sets, exams, warnings };
fs.writeFileSync(path.join(ROOT, 'content.json'), JSON.stringify(out));
console.log(`講義 ${handouts.length} 份、練習 ${sets.length} 份、考試題目 ${exams.length} 份` + (warnings.length ? `\n⚠ 需要注意：\n- ${warnings.join('\n- ')}` : ''));
