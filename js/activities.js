// محرّك الأنشطة: توليد الأسئلة من قائمة الكلمات + تشغيلها
import { $, $$, esc, shuffle, confirmBox } from './ui.js';
import { speak, beep } from './speech.js';

export const MODES = {
  meaning:  { title: 'اختاري المعنى',   icon: '🎯', desc: 'كلمة إنجليزية واختاري معناها' },
  listen:   { title: 'استماع',          icon: '🎧', desc: 'استمعي للكلمة واختاري كتابتها' },
  translate:{ title: 'ترجمة وكتابة',     icon: '✍️', desc: 'اكتبي الكلمة بالإنجليزية' },
  sentence: { title: 'كلمة في جملة',     icon: '🧩', desc: 'أكملي الفراغ بالكلمة المناسبة' },
  match:    { title: 'توصيل',           icon: '🔗', desc: 'صِلي الكلمة بمعناها' },
  classify: { title: 'تصنيف',           icon: '🗂️', desc: 'ضعي كل كلمة في مجموعتها' },
  odd:      { title: 'الكلمة الشاذة',    icon: '🕵️', desc: 'اكتشفي الكلمة المختلفة' },
  scramble: { title: 'رتّبي الحروف',     icon: '🔤', desc: 'كوّني الكلمة من حروفها' },
  riddle:   { title: 'الألغاز',          icon: '🧠', desc: 'حلّي اللغز واكتبي الكلمة' },
  quiz:     { title: 'أسئلة الدرس',      icon: '❓', desc: 'أسئلة اختيار من ورقة العمل' },
  speed:    { title: 'مسابقة السرعة',    icon: '⏱️', desc: 'أكبر عدد من الإجابات في 60 ثانية' },
};

const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRe = w => new RegExp(`\\b${reEsc(w)}\\b`, 'i');
const hasSentence = w => w.sentence && wordRe(w.en).test(w.sentence);
const blank = (s, w) => s.replace(wordRe(w), '______');
const isSimple = w => /^[a-z]{3,10}$/i.test(w.en);
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
function groups(words) { const m = {}; words.forEach(w => { if (w.category) (m[w.category] ||= []).push(w); }); return m; }

export function parseWords(text) {
  return text.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const parts = (l.includes('|') ? l.split('|') : l.split('\t')).map(x => x.trim());
    const [en = '', ar = '', sentence = '', category = ''] = parts;
    return { en, ar, sentence, category };
  }).filter(w => w.en);
}
export const wordsToText = (words) => words.map(w => [w.en, w.ar, w.sentence, w.category].map(x => x || '').join(' | ').replace(/( \| )+$/, '')).join('\n');

export function availableModes(words, extras = {}) {
  const out = []; const n = words.length; const g = groups(words); const names = Object.keys(g);
  if (n >= 2) out.push('meaning', 'listen', 'translate');
  if (words.filter(hasSentence).length >= 2) out.push('sentence');
  if (n >= 3) out.push('match');
  if (names.filter(k => g[k].length >= 2).length >= 2) out.push('classify');
  if (names.length >= 2 && names.some(k => g[k].length >= 3)) out.push('odd');
  if (words.filter(isSimple).length >= 1) out.push('scramble');
  if ((extras?.riddles || []).length >= 1) out.push('riddle');
  if ((extras?.questions || []).length >= 1) out.push('quiz');
  if (n >= 4) out.push('speed');
  return out;
}

function opts(correct, pool, n = 4) {
  const others = shuffle([...new Set(pool.filter(x => x && x !== correct))]).slice(0, n - 1);
  return shuffle([correct, ...others]);
}
function pickN(arr, k) { const out = []; let pool = []; while (out.length < k && arr.length) { if (!pool.length) pool = shuffle(arr); out.push(pool.pop()); } return out; }
function scrambleLetters(w) { let s; let i = 0; do { s = shuffle(w.toLowerCase().split('')); } while (s.join('') === w.toLowerCase() && i++ < 10); return s; }

export function generate(words, mode, count = 10, extras = {}) {
  words = words.filter(w => w.en);
  const ens = words.map(w => w.en), ars = words.map(w => w.ar);
  switch (mode) {
    case 'meaning': return pickN(words, count).map(w => ({ type: 'choice', mode, word: w.en, title: 'ما معنى هذه الكلمة؟', prompt: w.en, promptEn: true, speakText: w.en, options: opts(w.ar, ars), answer: w.ar }));
    case 'listen': return pickN(words, count).map(w => ({ type: 'choice', mode, word: w.en, title: 'استمعي واختاري الكلمة الصحيحة', prompt: '', speakText: w.en, autoSpeak: true, options: opts(w.en, ens), answer: w.en, optEn: true }));
    case 'translate': return pickN(words, count).map(w => ({ type: 'type', mode, word: w.en, title: 'اكتبي الكلمة بالإنجليزية', prompt: w.ar, hint: `تبدأ بحرف ${w.en[0].toUpperCase()} — ${w.en.length} أحرف`, answer: w.en }));
    case 'sentence': return pickN(words.filter(hasSentence), count).map(w => ({ type: 'choice', mode, word: w.en, title: 'اختاري الكلمة المناسبة للفراغ', prompt: blank(w.sentence, w.en), promptEn: true, options: opts(w.en, ens), answer: w.en, optEn: true, after: w.sentence }));
    case 'scramble': return pickN(words.filter(isSimple), count).map(w => ({ type: 'scramble', mode, word: w.en, title: 'رتّبي الحروف لتكوين الكلمة', prompt: w.ar, letters: scrambleLetters(w.en), answer: w.en.toLowerCase() }));
    case 'match': {
      const boards = Math.max(1, Math.ceil(count / 5)); const out = [];
      for (let b = 0; b < boards; b++) {
        const seen = new Set(); const pairs = shuffle(words).filter(w => w.ar && !seen.has(w.ar) && seen.add(w.ar)).slice(0, 5);
        out.push({ type: 'match', mode, title: 'صِلي الكلمة بمعناها', pairs });
      }
      return out;
    }
    case 'classify': {
      const g = groups(words); const names = shuffle(Object.keys(g).filter(k => g[k].length >= 2)).slice(0, 3);
      return [{ type: 'classify', mode, title: 'صنّفي الكلمات في مجموعاتها', categories: names, items: shuffle(names.flatMap(k => shuffle(g[k]).slice(0, 4))) }];
    }
    case 'riddle': return pickN(extras?.riddles || [], Math.min(count, (extras?.riddles || []).length)).map(r => ({ type: 'type', mode, word: r.answer, title: 'حلّي اللغز 🧠', prompt: r.clue, promptEn: true,
      hint: `${r.hint ? r.hint + ' — ' : ''}تبدأ بحرف ${String(r.answer)[0].toUpperCase()} (${String(r.answer).length} أحرف)`, answer: r.answer }));
    case 'quiz': return pickN(extras?.questions || [], Math.min(count, (extras?.questions || []).length)).map(q => ({ type: 'choice', mode, title: 'اختاري الإجابة الصحيحة', prompt: q.q, promptEn: /^[\x00-\x7F]*$/.test(q.q),
      options: shuffle([...new Set(q.options || [])]), answer: q.answer, optEn: (q.options || []).every(o => /^[\x00-\x7F]*$/.test(o)) }));
    case 'speed': return shuffle([...generate(words, 'meaning', 15), ...generate(words, 'listen', 8), ...generate(words, 'sentence', 8),
      ...generate(words, 'quiz', 8, extras)]).map(q => ({ ...q, mode: 'speed', title: q.title }));
    case 'odd': {
      const g = groups(words); const big = Object.keys(g).filter(k => g[k].length >= 3); const all = Object.keys(g);
      if (!big.length || all.length < 2) return [];
      return Array.from({ length: Math.min(count, 8) }, () => {
        const A = big[Math.floor(Math.random() * big.length)]; const others = all.filter(k => k !== A);
        const B = others[Math.floor(Math.random() * others.length)]; const three = shuffle(g[A]).slice(0, 3); const odd = shuffle(g[B])[0];
        return { type: 'choice', mode, word: odd.en, title: 'أي كلمة لا تنتمي للمجموعة؟', prompt: '', options: shuffle([...three.map(w => w.en), odd.en]), answer: odd.en, optEn: true,
          explain: `${three.map(w => w.en).join(', ')} → ${A}  |  ${odd.en} → ${B}` };
      });
    }
  }
  return [];
}

export function generateMixed(words, types, count = 10, extras = {}) {
  const ok = availableModes(words, extras).filter(t => t !== 'speed'); types = (types || []).filter(t => ok.includes(t));
  if (!types.length) types = ok.slice(0, 3);
  const per = Math.max(1, Math.round(count / types.length));
  return shuffle(types.flatMap(t => (t === 'match' || t === 'classify') ? generate(words, t, 5).slice(0, 1) : generate(words, t, per, extras)));
}

const qTotal = q => q.type === 'match' ? q.pairs.length : q.type === 'classify' ? q.items.length : 1;

// ============ المشغّل ============
export function runQuiz(root, questions, { onFinish, onExit, timeLimit = 0 }) {
  let i = 0, score = 0, total = 0, ended = false, left = timeLimit, timer = null; const details = [];
  const end = () => { if (ended) return; ended = true; clearInterval(timer); onFinish({ score, total, details }); };
  if (timeLimit) timer = setInterval(() => { left--; const t = root.querySelector('.timer'); if (t) { t.textContent = '⏱️ ' + left; t.classList.toggle('low', left <= 10); } if (left <= 0) end(); }, 1000);
  if (!questions.length) { root.innerHTML = '<p class="empty">لا توجد كلمات كافية لهذا النشاط.</p>'; return; }

  const top = q => `<div class="quiz-top"><button class="btn-icon" data-exit aria-label="خروج">✕</button>
    ${timeLimit ? `<span class="timer">⏱️ ${left}</span><span class="qcount">✅ ${score}</span>` : `<div class="qbar"><div style="width:${(i / questions.length) * 100}%"></div></div><span class="qcount">${i + 1}/${questions.length}</span>`}</div>
    <div class="q-title"><span>${MODES[q.mode]?.icon || ''}</span> ${esc(q.title)}</div>`;

  function bindCommon(q) {
    $('[data-exit]', root).onclick = async () => { if (await confirmBox('الخروج من النشاط؟ لن تُحفظ النتيجة.', 'خروج')) { ended = true; clearInterval(timer); onExit(); } };
    $$('[data-speak]', root).forEach(b => b.onclick = () => speak(b.dataset.speak || q.speakText));
    if (q.autoSpeak) setTimeout(() => speak(q.speakText), 350);
  }

  function finish(q, got, max, msgHtml) {
    if (ended) return;
    score += got; total += max; details.push({ mode: q.mode, word: q.word || null, got, max });
    const good = got === max; beep(good);
    if (timeLimit) { const fb = $('.feedback', root); fb.className = 'feedback show ' + (good ? 'ok' : 'bad'); fb.innerHTML = `<div class="fb-text">${good ? '✅' : '❌ ' + esc(q.answer || '')}</div>`; setTimeout(() => { i++; next(); }, good ? 350 : 900); return; }
    const fb = $('.feedback', root);
    fb.className = 'feedback show ' + (good ? 'ok' : 'bad');
    fb.innerHTML = `<div class="fb-text">${good ? '🎉 أحسنتِ!' : (got > 0 ? `👍 ${got} من ${max}` : '💡 الإجابة الصحيحة:')} ${msgHtml || ''}</div>
      <button class="btn" data-next>${i + 1 < questions.length ? 'التالي ←' : 'النتيجة 🏁'}</button>`;
    $('[data-next]', fb).onclick = () => { i++; next(); };
    $('[data-next]', fb).focus();
  }

  function choice(q) {
    root.innerHTML = top(q) + `<div class="q-card">
      ${q.speakText ? `<button class="speak-big" data-speak="${esc(q.speakText)}">🔊</button>` : ''}
      ${q.prompt ? `<div class="q-prompt ${q.promptEn ? 'en' : ''}">${esc(q.prompt)}</div>` : ''}</div>
      <div class="opts">${q.options.map((o, k) => `<button class="opt ${q.optEn ? 'en' : ''}" data-k="${k}">${esc(o)}</button>`).join('')}</div>
      <div class="feedback"></div>`;
    bindCommon(q);
    $$('.opt', root).forEach(b => b.onclick = () => {
      const pick = q.options[+b.dataset.k]; const right = pick === q.answer;
      $$('.opt', root).forEach(x => { x.disabled = true; if (q.options[+x.dataset.k] === q.answer) x.classList.add('right'); });
      if (!right) b.classList.add('wrong');
      if (!timeLimit) { if (q.optEn) speak(q.answer); if (q.after) setTimeout(() => speak(q.after), 700); }
      const extra = (right ? '' : `<b class="en">${esc(q.answer)}</b>`) + (q.explain ? `<div class="explain en">${esc(q.explain)}</div>` : '') + (q.after && !right ? `<div class="explain en">${esc(q.after)}</div>` : '');
      finish(q, right ? 1 : 0, 1, extra);
    });
  }

  function typeQ(q) {
    root.innerHTML = top(q) + `<div class="q-card"><div class="q-prompt ${q.promptEn ? 'en' : ''}">${esc(q.prompt)}</div><div class="hint">${esc(q.hint)}</div></div>
      <div class="type-row"><input class="input en big" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="type here..."><button class="btn" data-check>تحقّقي</button></div>
      <div class="feedback"></div>`;
    bindCommon(q); const inp = $('input', root); inp.focus();
    const check = () => {
      if (!inp.value.trim()) return; const right = norm(inp.value) === norm(q.answer);
      inp.disabled = true; $('[data-check]', root).disabled = true; inp.classList.add(right ? 'right' : 'wrong'); speak(q.answer);
      finish(q, right ? 1 : 0, 1, right ? '' : `<b class="en">${esc(q.answer)}</b>`);
    };
    $('[data-check]', root).onclick = check; inp.onkeydown = e => { if (e.key === 'Enter') check(); };
  }

  function scramble(q) {
    let built = []; const used = new Set();
    root.innerHTML = top(q) + `<div class="q-card"><div class="q-prompt">${esc(q.prompt)}</div></div>
      <div class="built en" dir="ltr"></div><div class="tiles" dir="ltr">${q.letters.map((l, k) => `<button class="tile" data-k="${k}">${esc(l)}</button>`).join('')}</div>
      <div class="row center"><button class="btn ghost" data-undo>↩︎ تراجع</button><button class="btn" data-check>تحقّقي</button></div><div class="feedback"></div>`;
    bindCommon(q);
    const draw = () => { $('.built', root).innerHTML = q.letters.map((_, k) => `<span class="slot">${built[k] != null ? esc(q.letters[built[k]]) : ''}</span>`).join(''); $$('.tile', root).forEach(t => t.disabled = used.has(+t.dataset.k)); };
    draw();
    $$('.tile', root).forEach(t => t.onclick = () => { const k = +t.dataset.k; if (used.has(k)) return; used.add(k); built.push(k); draw(); if (built.length === q.letters.length) check(); });
    $('[data-undo]', root).onclick = () => { const k = built.pop(); used.delete(k); draw(); };
    const check = () => {
      const word = built.map(k => q.letters[k]).join(''); const right = word === q.answer;
      $$('button.tile, [data-undo], [data-check]', root).forEach(b => b.disabled = true); speak(q.answer);
      $('.built', root).classList.add(right ? 'right' : 'wrong');
      finish(q, right ? 1 : 0, 1, right ? '' : `<b class="en">${esc(q.answer)}</b>`);
    };
    $('[data-check]', root).onclick = () => built.length && check();
  }

  function match(q) {
    const left = shuffle(q.pairs), right = shuffle(q.pairs); let sel = null; let got = 0, done = 0; const missed = new Set();
    root.innerHTML = top(q) + `<p class="muted center">اضغطي الكلمة ثم معناها</p><div class="match">
      <div class="col">${left.map(w => `<button class="m-item en" data-en="${esc(w.en)}">${esc(w.en)}</button>`).join('')}</div>
      <div class="col">${right.map(w => `<button class="m-item" data-ar="${esc(w.en)}">${esc(w.ar)}</button>`).join('')}</div></div><div class="feedback"></div>`;
    bindCommon(q);
    $$('[data-en]', root).forEach(b => b.onclick = () => { $$('[data-en]', root).forEach(x => x.classList.remove('sel')); b.classList.add('sel'); sel = b.dataset.en; speak(sel); });
    $$('[data-ar]', root).forEach(b => b.onclick = () => {
      if (!sel) return; const L = $(`[data-en="${CSS.escape(sel)}"]`, root);
      if (b.dataset.ar === sel) {
        L.classList.remove('sel'); L.classList.add('done'); b.classList.add('done'); L.disabled = b.disabled = true;
        if (!missed.has(sel)) got++; done++; sel = null; beep(true);
        if (done === q.pairs.length) finish(q, got, q.pairs.length, '');
      } else { missed.add(sel); b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 400); beep(false); }
    });
  }

  function classify(q) {
    let sel = null, got = 0, done = 0; const missed = new Set();
    root.innerHTML = top(q) + `<p class="muted center">اضغطي الكلمة ثم المجموعة المناسبة</p>
      <div class="chips">${q.items.map(w => `<button class="chip-w en" data-w="${esc(w.en)}">${esc(w.en)}</button>`).join('')}</div>
      <div class="buckets">${q.categories.map(c => `<div class="bucket" data-c="${esc(c)}"><div class="b-title en">${esc(c)}</div><div class="b-body"></div></div>`).join('')}</div><div class="feedback"></div>`;
    bindCommon(q);
    $$('[data-w]', root).forEach(b => b.onclick = () => { $$('[data-w]', root).forEach(x => x.classList.remove('sel')); b.classList.add('sel'); sel = b.dataset.w; speak(sel); });
    $$('.bucket', root).forEach(bk => bk.onclick = () => {
      if (!sel) return; const item = q.items.find(w => w.en === sel); const chip = $(`[data-w="${CSS.escape(sel)}"]`, root);
      if (item.category === bk.dataset.c) {
        if (!missed.has(sel)) got++; done++; chip.remove(); $('.b-body', bk).insertAdjacentHTML('beforeend', `<span class="chip-w done en">${esc(sel)}</span>`); sel = null; beep(true);
        if (done === q.items.length) finish(q, got, q.items.length, '');
      } else { missed.add(sel); bk.classList.add('shake'); setTimeout(() => bk.classList.remove('shake'), 400); beep(false); }
    });
  }

  function next() {
    if (ended) return;
    if (i >= questions.length) return end();
    const q = questions[i]; window.scrollTo(0, 0);
    ({ choice, type: typeQ, scramble, match, classify })[q.type](q);
  }
  next();
}

export const totalOf = (qs) => qs.reduce((a, q) => a + qTotal(q), 0);
