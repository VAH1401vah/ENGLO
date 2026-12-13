// الطباعة: أوراق العمل + بطاقات دخول الطالبات
import { $, esc, shuffle, loadScript } from './ui.js';
import { CONFIG } from './config.js';

const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LET = 'abcdefghijklmnop';

function doPrint(html, cls = '') {
  const pa = $('#print-area'); pa.className = cls; pa.innerHTML = html;
  setTimeout(() => window.print(), 400);
}

export function printWorksheet(list, { school = '', sections = ['match', 'fill', 'translate', 'classify', 'odd'], answers = true } = {}) {
  const words = list.words.filter(w => w.en); const parts = []; const keys = []; let n = 0;
  const sec = (title, body, key) => { n++; parts.push(`<section class="ws-sec"><h3>${n}) ${title}</h3>${body}</section>`); if (key) keys.push(`<p><b>${n})</b> ${key}</p>`); };

  if (sections.includes('match')) {
    const ws = shuffle(words.filter(w => w.ar)).slice(0, 8); const right = shuffle(ws);
    sec('صِلي الكلمة بمعناها — Match', `<table class="ws-match" dir="ltr"><tbody>${ws.map((w, i) => `<tr><td class="en" dir="ltr">${i + 1}. ${esc(w.en)}</td><td class="blank">(&nbsp;&nbsp;&nbsp;)</td><td dir="rtl">${esc(right[i].ar)} .${LET[i]}</td></tr>`).join('')}</tbody></table>`,
      ws.map((w, i) => `${i + 1}-${LET[right.indexOf(w)]}`).join('، '));
  }
  if (sections.includes('fill')) {
    const ws = shuffle(words.filter(w => w.sentence && new RegExp(`\\b${reEsc(w.en)}\\b`, 'i').test(w.sentence))).slice(0, 6);
    if (ws.length >= 2) sec('أكملي الفراغ بالكلمة المناسبة — Fill in the blanks',
      `<div class="ws-bank en" dir="ltr">${shuffle(ws).map(w => esc(w.en)).join(' &nbsp;•&nbsp; ')}</div><ol class="en" dir="ltr">${ws.map(w => `<li>${esc(w.sentence).replace(new RegExp(`\\b${reEsc(esc(w.en))}\\b`, 'i'), '______________')}</li>`).join('')}</ol>`,
      ws.map((w, i) => `${i + 1}. ${esc(w.en)}`).join('، '));
  }
  if (sections.includes('translate')) {
    const ws = shuffle(words.filter(w => w.ar)).slice(0, 6);
    sec('ترجمي إلى الإنجليزية — Translate', `<div class="ws-grid">${ws.map(w => `<div>${esc(w.ar)}: <span class="line"></span></div>`).join('')}</div>`, ws.map(w => `${esc(w.ar)} = ${esc(w.en)}`).join('، '));
  }
  const g = {}; words.forEach(w => { if (w.category) (g[w.category] ||= []).push(w); });
  const cats = Object.keys(g).filter(k => g[k].length >= 2).slice(0, 3);
  if (sections.includes('classify') && cats.length >= 2) {
    const items = shuffle(cats.flatMap(k => g[k].slice(0, 4)));
    sec('صنّفي الكلمات — Classify', `<div class="ws-bank en" dir="ltr">${items.map(w => esc(w.en)).join(' &nbsp;•&nbsp; ')}</div>
      <table class="ws-table" dir="ltr"><tr>${cats.map(c => `<th>${esc(c)}</th>`).join('')}</tr>${'<tr>' + cats.map(() => '<td></td>').join('') + '</tr>'}</table>`,
      cats.map(c => `${esc(c)}: ${items.filter(w => w.category === c).map(w => esc(w.en)).join(', ')}`).join(' — '));
  }
  const big = Object.keys(g).filter(k => g[k].length >= 3);
  if (sections.includes('odd') && big.length && Object.keys(g).length >= 2) {
    const rows = []; for (let i = 0; i < 4; i++) {
      const A = big[i % big.length]; const B = shuffle(Object.keys(g).filter(k => k !== A))[0];
      const odd = shuffle(g[B])[0]; rows.push({ items: shuffle([...shuffle(g[A]).slice(0, 3), odd]), odd });
    }
    sec('ضعي دائرة حول الكلمة الشاذة — Odd one out', `<ol class="en" dir="ltr">${rows.map(r => `<li>${r.items.map(w => esc(w.en)).join(' &nbsp;&nbsp; ')}</li>`).join('')}</ol>`, rows.map((r, i) => `${i + 1}. ${esc(r.odd.en)}`).join('، '));
  }
  const ex = list.extras || {};
  if (sections.includes('riddles') && ex.riddles?.length) {
    const rs = shuffle(ex.riddles).slice(0, 5);
    sec('حلّي الألغاز — Riddles', `<ol class="en" dir="ltr">${rs.map(r => `<li>${esc(r.clue)} <span class="line short"></span></li>`).join('')}</ol>`, rs.map((r, i) => `${i + 1}. ${esc(r.answer)}`).join('، '));
  }
  if (sections.includes('questions') && ex.questions?.length) {
    const qs = shuffle(ex.questions).slice(0, 6);
    sec('اختاري الإجابة الصحيحة — Choose', `<ol class="en" dir="ltr">${qs.map(q => `<li>${esc(q.q)}<div class="ws-opts">${shuffle(q.options || []).map((o, k) => `<span>${LET[k]}) ${esc(o)}</span>`).join('')}</div></li>`).join('')}</ol>`,
      qs.map((q, i) => `${i + 1}. ${esc(q.answer)}`).join('، '));
  }
  const header = `<div class="ws-head"><div><b>${esc(school)}</b><br>ورقة عمل اللغة الإنجليزية</div><div class="ws-logo">✨ ${esc(CONFIG.APP_NAME)}</div>
    <div>الاسم: ............................<br>الفصل: ..........  التاريخ: ..........</div></div><h2 class="ws-title">${esc(list.title)} ${list.unit ? '— ' + esc(list.unit) : ''}</h2>`;
  doPrint(`<div class="ws">${header}${parts.join('')}<p class="ws-foot en">${esc(CONFIG.SLOGAN)}</p></div>` +
    (answers ? `<div class="ws page-break"><h2>🔑 الإجابات — ${esc(list.title)}</h2>${keys.join('')}</div>` : ''));
}

export async function printLoginCards(students, codes, { school = '', classLabel = '' } = {}) {
  await loadScript('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js');
  const base = location.origin + location.pathname;
  const html = `<div class="cards-head"><b>${esc(school)}</b> — بطاقات دخول ${esc(classLabel)} — امسحي الرمز ثم اكتبي رمزك السري</div>
    <div class="cards">${students.map(s => `<div class="lcard"><div class="qr" data-url="${esc(base + '?login=' + s.login_no)}"></div>
      <div class="lc-name">${esc(s.full_name)}</div><div class="lc-cls">${esc(classLabel)}</div>
      <div class="lc-row">رقم الدخول: <b>${esc(s.login_no)}</b></div><div class="lc-row">الرمز السري: <b>${esc(codes[s.id] || '—')}</b></div>
      <div class="lc-site en">${esc(location.host)}</div></div>`).join('')}</div>`;
  const pa = $('#print-area'); pa.className = ''; pa.innerHTML = html;
  pa.querySelectorAll('.qr').forEach(el => new window.QRCode(el, { text: el.dataset.url, width: 110, height: 110, correctLevel: window.QRCode.CorrectLevel.M }));
  setTimeout(() => window.print(), 700);
}

// بطاقة مستقلة لكل طالبة (بطاقتين في صفحة A4 للقص) + تعليمات الدخول وتثبيت التطبيق
export function studentCardsHTML(students, codes, { school = '', classLabel = '', site = location.host, base = location.origin + location.pathname, logoSvg = '' } = {}) {
  return `<div class="scards">${students.map((s, i) => `<div class="scard">
    <div class="sc-head"><div class="sc-brand">${logoSvg}<b class="en">${esc(CONFIG.APP_NAME)}</b><small class="en">${esc(CONFIG.SLOGAN || '')}</small></div><div class="sc-school">${esc(school)}</div></div>
    <div class="sc-body"><div class="sc-qr" data-url="${esc(base + '?login=' + s.login_no)}"></div>
      <div class="sc-info"><div class="sc-name">${esc(s.full_name)}</div><div class="sc-cls">الفصل ${esc(classLabel)}</div>
        <div class="sc-box"><span>رقم الدخول</span><b class="en">${esc(s.login_no)}</b></div><div class="sc-box"><span>الرمز السري</span><b class="en">${esc(codes[s.id] || '—')}</b></div></div></div>
    <ol class="sc-steps">
      <li><b>ادخلي:</b> امسحي الرمز بكاميرا الجوال، أو افتحي الرابط <b class="en">${esc(site)}</b></li>
      <li><b>سجّلي:</b> اكتبي رقم الدخول والرمز السري ثم اضغطي «دخول» 🚀</li>
      <li><b>ثبّتي التطبيق على شاشتك:</b><br>📱 آيفون/آيباد: من <b>Safari</b> ← زر المشاركة ⬆️ ← «إضافة إلى الشاشة الرئيسية» (Add to Home Screen)<br>🤖 أندرويد: من <b>Chrome</b> ← ⋮ ← «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»</li>
    </ol>
    <div class="sc-foot">🔒 بطاقتك خاصة فيك — لا تعطين رمزك السري لأحد</div>
  </div>${i % 2 === 1 && i < students.length - 1 ? '<div class="page-break"></div>' : '<div class="sc-cut"></div>'}`).join('')}</div>`;
}
export async function printStudentCards(students, codes, opts = {}) {
  await loadScript('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js');
  const logoSvg = document.querySelector('.brand svg')?.outerHTML || '';
  const pa = $('#print-area'); pa.className = ''; pa.innerHTML = studentCardsHTML(students, codes, { ...opts, logoSvg });
  pa.querySelectorAll('.sc-qr').forEach(el => new window.QRCode(el, { text: el.dataset.url, width: 150, height: 150, correctLevel: window.QRCode.CorrectLevel.M }));
  setTimeout(() => window.print(), 700);
}

// طباعة نموذج اختبار كورقة عمل ورقية + مفتاح الإجابة في صفحة منفصلة
export function printExam(list, { school = '', answers = false } = {}) {
  const ex = list.extras || {}; let n = 0; const key = [];
  const L = 'abcd';
  const q = (x) => { n++; const opts = shuffle([...new Set(x.options)]); key.push(`${n}- ${L[opts.indexOf(x.answer)] || ''}) ${esc(x.answer)}`);
    return `<div class="q"><b>${n}.</b> ${esc(x.q)}<div class="opts">${opts.map((o, i) => `<span>${L[i]}) ${esc(o)}</span>`).join('')}</div></div>`; };
  const sec = (title, body) => body ? `<div class="ws-sec"><h3>${title}</h3>${body}</div>` : '';
  const by = s => (ex.questions || []).filter(x => x.skill === s).map(q).join('');
  const head = `<div class="ws-head"><span class="ws-logo">${esc(CONFIG.APP_NAME)}</span><span>${esc(school)}</span><span>Name: ____________ Class: ______</span></div>
    <h2 class="ws-title">${esc(list.title.replace(/^🎯\s*/, ''))}</h2>`;
  const reading = (ex.reading || []).map(r => `<div class="passage-p">${esc(r.passage)}</div>${r.questions.map(q).join('')}`).join('');
  const body = [sec('I. Reading Comprehension', reading), sec('II. Grammar', by('grammar')), sec('III. Vocabulary', by('vocabulary')), sec('IV. Orthography', by('spelling')),
    sec('V. Guided Composition', (ex.writing || []).map(w => `<p>${esc(w)}</p>`).join('') + (ex.writing?.length ? `<div class="lines">${'<div></div>'.repeat(7)}</div>` : ''))].join('');
  doPrint(`<div class="ws ex-p">${head}${body}<div class="ws-foot">Good luck 🌸</div>
    ${answers ? `<div class="page-break"></div>${head}<h3>Answer Key</h3><div class="ws-grid">${key.map(k => `<div>${k}</div>`).join('')}</div>` : ''}</div>`);
}
