// 🚀 المستوى المتقدم: English-only — أسئلة مهارات عليا + تحدي القراءة + تحدي التحدث (نقاط تحدي معزولة)
import { db } from './db.js';
import { $, $$, esc, toast, empty, shuffle, confirmBox } from './ui.js';
import { state, isStaff, isVisitor, go, chLevel, CH_LEVELS } from './core.js';
import { speak, confetti, beep } from './speech.js';
import { CONFIG } from './config.js';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const words = s => (String(s).toLowerCase().match(/[a-z']+/g) || []);

// قائمة المستوى المتقدم لوحدة معيّنة
export async function advFor(grade, no) {
  const ls = await db.listWordLists({ school_id: state.schoolId, grade });
  return ls.find(l => l.extras?.advanced && l.unit_no === no) || null;
}
export const advCard = (l, no) => l ? `<a class="adv-card" href="#/adv/${l.id}"><span class="adv-ic">🚀</span><div class="grow"><b class="en">Advanced Level — Unit ${no}</b>
  <small class="en">Higher-order questions • Reading challenge • Speaking challenge</small></div><span class="en">→</span></a>` : '';

function header(l, me) {
  const pts = me?.challenge_points || 0; const L = chLevel(pts);
  return `<div class="adv-head en" dir="ltr"><div><h2>🚀 Advanced Level — Unit ${l.unit_no || ''}</h2><p>English only. Think deeply, read carefully, speak confidently!</p></div>
    ${me?.role === 'student' ? `<div class="adv-lv"><span>${L.icon}</span><b>${L.name}</b><small>${pts} challenge pts</small><div class="lv-bar"><div style="width:${L.pct}%"></div></div>
      <small>${L.next ? `${L.next.min - pts} pts to ${L.next.icon} ${L.next.name}` : 'Top level! 👑'}</small></div>` : ''}</div>`;
}

export async function viewAdv(v, { id, part }) {
  const l = await db.getWordList(id);
  if (!l?.extras?.advanced) return v.innerHTML = empty('🤷', 'Not found');
  const me = state.me; const ex = l.extras;
  if (part === 'quiz') return advQuiz(v, l, 'questions');
  if (part === 'hots') return advQuiz(v, l, 'hots');
  if (part === 'read') return advReading(v, l);
  const ai = await db.aiStatus();
  if (part?.startsWith('speak')) return advSpeak(v, l, +(part.split('-')[1] || 0), ai);
  const nR = (ex.reading || []).length, nS = (ex.speaking || []).length, nQ = (ex.questions || []).length, nH = (ex.hots || []).length;
  v.innerHTML = `<a class="back" href="#/unit/${l.unit_no}">→</a>${header(l, me)}
    <div class="adv-grid en" dir="ltr">
      ${nH ? `<a class="adv-tile" href="#/adv/${id}/hots"><span>🧠</span><b>Higher-Order Thinking</b><small>${nH} questions — find the error, infer, analogies, logic, best response, cause & effect, evaluate</small></a>` : ''}
      ${nQ ? `<a class="adv-tile" href="#/adv/${id}/quiz"><span>🔤</span><b>Vocabulary Skills</b><small>${nQ} questions — classify, opposites, synonyms, meaning, parts of speech, odd one out, sentence order</small></a>` : ''}
      ${nR ? `<a class="adv-tile" href="#/adv/${id}/read"><span>📖</span><b>Reading Challenge</b><small>${nR} passage${nR > 1 ? 's' : ''} — read and answer</small></a>` : ''}
      ${nS ? (ai ? `<div class="adv-tile static"><span>🎤</span><b>Speaking Challenge</b><small>Talk for up to 2 minutes. AI checks your fluency, pronunciation and grammar, then reads you a model talk.</small>
        <div class="sp-list">${ex.speaking.map((c, i) => `<a class="sp-pick" href="#/adv/${id}/speak-${i}">${esc(c.emoji || '🗣️')} ${esc(c.title)}</a>`).join('')}</div></div>`
        : `<div class="adv-tile static locked"><span>🔒</span><b>Speaking Challenge</b><small>Coming soon!</small>${isStaff(me) ? '<small dir="rtl">يتفعّل تلقائياً بعد تفعيل الذكاء الاصطناعي في Netlify</small>' : ''}</div>`) : ''}
    </div>
    ${isStaff(me) ? `<div class="row"><a class="btn ghost" href="#/t/adv/${id}">✏️ تعديل محتوى المستوى المتقدم</a></div>` : ''}
    <p class="muted small en" dir="ltr">⭐ Challenge points are separate from your normal points. Each activity gives points once a day. Climb the 🚀 Challenge Ladder on the Honor Board!</p>`;
}

async function save(l, mode, title, score, total, details) {
  if (state.me?.role !== 'student') return 0;
  try { const r = await db.addAttempt({ list_id: l.id, mode, title, score, total, details }); state.me = await db.getSession(); return r?.points || 0; }
  catch (e) { toast(e.message, 'err'); return 0; }
}
const resultBox = (score, total, pts, back, extra = '') => { const p = total ? Math.round(score / total * 100) : 0;
  return `<div class="result en" dir="ltr"><h2>${p >= 90 ? 'Outstanding! 🏆' : p >= 70 ? 'Great job! 🎉' : p >= 50 ? 'Good effort! 💪' : 'Keep practising! 🌱'}</h2>
    <div class="r-score">${score} / ${total}</div>${extra}${pts ? `<div class="r-points">+${pts} challenge pts 🚀</div>` : state.me?.role === 'student' ? '<p class="muted small">Points are given once a day per activity.</p>' : ''}
    <div class="row center"><a class="btn ghost" href="${back}">↩ Back</a></div></div>`; };

// 🧠 أسئلة المهارات العليا: سؤال سؤال، بالإنجليزي بالكامل
function advQuiz(v, l, key) {
  const qs = shuffle([...(l.extras[key] || [])]); let i = 0, score = 0;
  const mode = key === 'hots' ? 'adv-hots' : 'adv-quiz', title = `Advanced U${l.unit_no} — ${key === 'hots' ? 'Thinking' : 'Vocabulary'}`;
  const step = () => {
    if (i >= qs.length) { const pct = score / qs.length; pct >= 0.7 ? (confetti(), beep(true)) : beep(false);
      return save(l, mode, title, score, qs.length).then(pts => { v.innerHTML = resultBox(score, qs.length, pts, `#/adv/${l.id}`); }); }
    const q = qs[i]; const opts = shuffle([...new Set(q.options)]);
    v.innerHTML = `<div class="en adv-q" dir="ltr"><a class="back" href="#/adv/${l.id}">✕ Exit</a><div class="quiz-top"><div class="qbar"><div style="width:${i / qs.length * 100}%"></div></div><span class="qcount">${i + 1}/${qs.length}</span></div>
      <small class="muted">Question ${i + 1} of ${qs.length} • Score ${score}</small>${q.type ? `<span class="q-type">${esc(q.type)}</span>` : ''}<div class="q-prompt en">${esc(q.q)}</div>
      <div class="opts">${opts.map(o => `<button class="opt en" data-o="${esc(o)}">${esc(o)}</button>`).join('')}</div><div data-fb></div></div>`;
    $$('.opt', v).forEach(b => b.onclick = () => { const ok = b.dataset.o === q.answer; if (ok) score++; beep(ok);
      $$('.opt', v).forEach(x => { x.disabled = true; if (x.dataset.o === q.answer) x.classList.add('right'); else if (x === b) x.classList.add('wrong'); });
      $('[data-fb]', v).innerHTML = `<p class="fb ${ok ? 'g' : 'r'}">${ok ? 'Correct! ✅' : `Not quite — the answer is <b>${esc(q.answer)}</b>`}</p>${q.why ? `<p class="muted small">${esc(q.why)}</p>` : ''}<button class="btn" data-next>Next →</button>`;
      $('[data-next]', v).onclick = () => { i++; step(); }; });
  };
  step();
}

// 📖 تحدي القراءة
function advReading(v, l) {
  const rs = l.extras.reading || []; const qs = []; let n = 0;
  const qh = q => { const k = qs.length; qs.push(q); n++; return `<div class="exq" data-i="${k}"><div class="exq-q en"><span class="exq-n">${n}</span> ${esc(q.q)}</div>
    <div class="exq-opts">${shuffle([...new Set(q.options)]).map(o => `<button class="exq-o en" data-o="${esc(o)}">${esc(o)}</button>`).join('')}</div></div>`; };
  v.innerHTML = `<div class="en" dir="ltr"><a class="back" href="#/adv/${l.id}">✕ Exit</a><h2 class="page-title">📖 Reading Challenge</h2>
    ${rs.map(r => `${r.title ? `<h3>${esc(r.title)}</h3>` : ''}<div class="passage en"><button class="btn sm ghost" data-say>🔊</button>${esc(r.passage)}</div>${r.questions.map(qh).join('')}`).join('')}
    <div class="exam-submit"><button class="btn big" data-submit>✅ Submit</button></div><div data-result></div></div>`;
  const ans = {}; let done = false;
  $$('.exq', v).forEach(el => $$('.exq-o', el).forEach(b => b.onclick = () => { if (done) return; $$('.exq-o', el).forEach(x => x.classList.toggle('sel', x === b)); ans[el.dataset.i] = b.dataset.o; }));
  $$('[data-say]', v).forEach(b => b.onclick = () => speak(b.parentElement.textContent.replace('🔊', '').trim(), 0.9));
  $('[data-submit]', v).onclick = async () => {
    if (Object.keys(ans).length < qs.length && !await confirmBox(`${qs.length - Object.keys(ans).length} question(s) unanswered. Submit anyway?`, 'Submit')) return;
    done = true; let score = 0;
    qs.forEach((q, i) => { const ok = ans[i] === q.answer; if (ok) score++; const el = $(`.exq[data-i="${i}"]`, v); el.classList.add(ok ? 'ok' : 'bad');
      $$('.exq-o', el).forEach(b => { if (b.dataset.o === q.answer) b.classList.add('right'); else if (b.classList.contains('sel')) b.classList.add('wrong'); }); });
    score / qs.length >= 0.7 ? (confetti(), beep(true)) : beep(false);
    const pts = await save(l, 'adv-read', `Advanced U${l.unit_no} — Reading`, score, qs.length);
    $('[data-submit]', v).remove(); $('[data-result]', v).innerHTML = resultBox(score, qs.length, pts, `#/adv/${l.id}`);
    $('[data-result]', v).scrollIntoView({ behavior: 'smooth' });
  };
}

// 🎤 تحدي التحدث: دقيقتين، تحويل الكلام لنص على الجهاز، ثم تقييم وتغذية راجعة بالذكاء الاصطناعي
const bar = (label, n) => `<div class="fb-bar"><span>${label}</span><div><i style="width:${Math.max(0, Math.min(10, +n || 0)) * 10}%"></i></div><b>${+n || 0}/10</b></div>`;
const listOf = a => (Array.isArray(a) ? a : []).filter(Boolean);
function feedbackHTML(f) {
  const sc = f.scores || {};
  return `<div class="sp-fb">
    <div class="fb-top"><div class="fb-score">${+f.score || 0}<small>/10</small></div><div><b>${esc(f.level || '')}</b><p>${esc(f.summary || '')}</p></div></div>
    <div class="fb-bars">${bar('🗣️ Fluency', sc.fluency)}${bar('🔊 Pronunciation*', sc.pronunciation)}${bar('✏️ Grammar', sc.grammar)}${bar('📚 Vocabulary', sc.vocabulary)}${bar('🎯 Task', sc.task)}</div>
    ${listOf(f.strengths).length ? `<div class="fb-box good"><h4>✅ Strengths</h4><ul>${listOf(f.strengths).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    ${listOf(f.improve).length ? `<div class="fb-box work"><h4>🎯 To improve</h4><ul>${listOf(f.improve).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
    ${listOf(f.mistakes).length ? `<div class="fb-box"><h4>✏️ Grammar & sentence corrections</h4>${listOf(f.mistakes).map(m => `<div class="fb-mis"><s>${esc(m.wrong)}</s> → <b>${esc(m.right)}</b>${m.why ? `<small>${esc(m.why)}</small>` : ''}</div>`).join('')}</div>` : ''}
    ${listOf(f.pronunciation).length ? `<div class="fb-box"><h4>🔊 Pronunciation</h4>${listOf(f.pronunciation).map(p => `<div class="fb-pr"><button class="chip" data-say="${esc(p.word)}">🔊 ${esc(p.word)}</button><small>${esc(p.tip || '')}</small></div>`).join('')}</div>` : ''}
    ${f.fluency ? `<div class="fb-box"><h4>🌊 Fluency</h4><p>${esc(f.fluency)}</p></div>` : ''}
    ${f.corrected ? `<div class="fb-box"><h4>📝 Your talk — corrected <button class="btn sm ghost" data-read="corrected">🔊 Listen</button></h4><p class="fb-text">${esc(f.corrected)}</p></div>` : ''}
    ${f.model ? `<div class="fb-box model"><h4>⭐ Model talk — listen and copy <button class="btn sm" data-read="model">🔊 Listen</button></h4><p class="fb-text">${esc(f.model)}</p></div>` : ''}
    <p class="muted small">* Pronunciation is an estimate from speech recognition.</p></div>`;
}
function bindFeedback(box, f) {
  $$('[data-say]', box).forEach(b => b.onclick = () => speak(b.dataset.say));
  $$('[data-read]', box).forEach(b => b.onclick = () => { try { speechSynthesis.cancel(); } catch { /* */ } speak(f[b.dataset.read], 0.85); });
}
function advSpeak(v, l, idx, ai) {
  const c = (l.extras.speaking || [])[idx]; if (!c) return go(`adv/${l.id}`);
  if (!ai) return go(`adv/${l.id}`);
  const targets = c.words || []; const LIMIT = 120;
  v.innerHTML = `<div class="en sp-wrap" dir="ltr"><a class="back" href="#/adv/${l.id}">✕ Exit</a>
    <div class="sp-card"><div class="sp-emoji">${esc(c.emoji || '🗣️')}</div><h2>${esc(c.title)}</h2><p class="sp-prompt">${esc(c.prompt)}</p>
      ${c.image ? `<img class="sp-img" data-path="${esc(c.image)}" alt="">` : ''}
      <div class="sp-words">${targets.map(t => `<button class="chip" data-w="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      <p class="muted small">Tap a word to hear it. Try to use as many of these words as you can.</p></div>
    ${SR ? `<div class="sp-ctrl"><div class="sp-timer" data-time>2:00</div><button class="btn big" data-start>🎙️ Start speaking</button><button class="btn big danger hidden" data-stop>⏹ Stop</button></div>
    <div class="sp-live" data-live>Your words will appear here as you speak…</div>`
    : `<div class="sp-live">⚠️ This browser can't turn speech into text. Please open ENGLO in <b>Safari</b> (iPhone/iPad) or <b>Chrome</b> (Android/computer).</div>`}
    <div data-result></div></div>`;
  $$('[data-w]', v).forEach(b => b.onclick = () => speak(b.dataset.w));
  if (!SR) return;
  let rec = null, running = false, finalText = '', interim = '', t0 = 0, tick = null, lastAt = 0, pauses = 0, unclear = [];
  const live = $('[data-live]', v), timer = $('[data-time]', v), res = $('[data-result]', v);
  const paint = () => { const txt = (finalText + ' ' + interim).trim(); const set = new Set(words(txt));
    live.innerHTML = txt ? esc(txt) : '…'; $$('[data-w]', v).forEach(b => b.classList.toggle('used', words(b.dataset.w).every(x => set.has(x)))); };
  const evaluate = async (data) => {
    res.innerHTML = `<div class="sp-wait"><div class="spin"></div><b>Checking your speaking…</b><small>This takes a few seconds ⏳</small></div>`;
    res.scrollIntoView({ behavior: 'smooth' });
    try {
      const f = await db.aiSpeak(data);
      const score = Math.max(0, Math.min(10, Math.round(+f.score || 0)));
      score >= 7 ? (confetti(), beep(true)) : beep(score >= 4);
      const pts = await save(l, 'adv-speak', `Speaking: ${c.title}`, score, 10, { transcript: data.transcript.slice(0, 3000), seconds: data.seconds, words: data.count, feedback: f });
      res.innerHTML = `${pts ? `<div class="r-points">+${pts} challenge pts 🚀</div>` : ''}${feedbackHTML(f)}
        <div class="row center"><a class="btn ghost" href="#/adv/${l.id}">↩ Back</a></div>`;
      bindFeedback(res, f);
      if (f.model) setTimeout(() => speak(f.model, 0.85), 600);   // يقرأ لها النموذج
    } catch (e) {
      res.innerHTML = `<div class="sp-err"><p>😕 ${esc(e.message)}</p><button class="btn" data-retry>🔁 Check again</button></div>`;
      $('[data-retry]', res).onclick = () => evaluate(data);
    }
    $('[data-start]', v).classList.remove('hidden'); $('[data-start]', v).textContent = '🔁 Speak again';
  };
  const stop = async () => {
    if (!running) return; running = false; clearInterval(tick); try { rec && rec.stop(); } catch { /* */ }
    $('[data-stop]', v).classList.add('hidden');
    const secs = Math.max(1, Math.min(LIMIT, Math.round((Date.now() - t0) / 1000)));
    await new Promise(r => setTimeout(r, 700)); const text = (finalText + ' ' + interim).trim(); const count = words(text).length;
    if (count < 8) { res.innerHTML = `<div class="sp-err"><p>🎙️ I heard only ${count} word${count === 1 ? '' : 's'}. Please speak more — try for at least 30 seconds!</p></div>`;
      $('[data-start]', v).classList.remove('hidden'); $('[data-start]', v).textContent = '🔁 Speak again'; return; }
    evaluate({ title: c.title, prompt: c.prompt, words: targets, transcript: text, seconds: secs, count, wpm: Math.round(count / secs * 60), pauses, unclear: unclear.slice(0, 20) });
  };
  const start = () => {
    finalText = ''; interim = ''; pauses = 0; unclear = []; res.innerHTML = ''; paint();
    try { speechSynthesis.cancel(); } catch { /* */ }
    rec = new SR(); rec.lang = 'en-US'; rec.continuous = true; rec.interimResults = true;
    rec.onresult = e => { const now = Date.now(); if (lastAt && now - lastAt > 3000) pauses++; lastAt = now; interim = '';
      for (let k = e.resultIndex; k < e.results.length; k++) { const r = e.results[k];
        if (r.isFinal) { finalText += ' ' + r[0].transcript; const cf = r[0].confidence; if (cf > 0 && cf < 0.7) unclear.push(r[0].transcript.trim()); }
        else interim += r[0].transcript; }
      paint(); };
    rec.onerror = e => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      running = false; clearInterval(tick); rec = null;
      $('[data-stop]', v).classList.add('hidden'); $('[data-start]', v).classList.remove('hidden');
      toast(e.error === 'not-allowed' || e.error === 'audio-capture' ? 'Please allow the microphone 🎙️' : 'Speech-to-text stopped. Please try again.', 'err');
    };
    rec.onend = () => { if (running && rec) { try { rec.start(); } catch { /* */ } } };   // يكمل بعد السكتات
    try { rec.start(); } catch (e) { toast(e.message, 'err'); return; }
    running = true; t0 = Date.now(); lastAt = t0;
    $('[data-start]', v).classList.add('hidden'); $('[data-stop]', v).classList.remove('hidden');
    tick = setInterval(() => { const left = LIMIT - Math.floor((Date.now() - t0) / 1000); timer.textContent = `${Math.floor(Math.max(0, left) / 60)}:${String(Math.max(0, left) % 60).padStart(2, '0')}`; if (left <= 0) stop(); }, 250);
  };
  $('[data-start]', v).onclick = start; $('[data-stop]', v).onclick = stop;
  state.cleanups.push(() => { running = false; clearInterval(tick); try { rec && rec.abort(); } catch { /* */ } try { speechSynthesis.cancel(); } catch { /* */ } });
}

// عرض تغذية راجعة محفوظة (للمعلمة من سجل الطالبة)
export function speakFeedbackHTML(d) { return d?.feedback ? `<div class="en" dir="ltr"><p class="fb-text"><b>🗣️ What she said:</b> ${esc(d.transcript || '')}</p>${feedbackHTML(d.feedback)}</div>` : ''; }
export { bindFeedback };

// ✏️ محرر المستوى المتقدم (للمعلمة)
const qText = qs => (qs || []).map(q => [(q.type && q.type !== 'Thinking' ? `[${q.type}] ` : '') + q.q, q.answer, ...q.options.filter(o => o !== q.answer)].join(' | ')).join('\n');
const parseQ = t => t.split('\n').map(x => x.split('|').map(s => s.trim()).filter(Boolean)).filter(p => p.length >= 3).map(p => { const m = p[0].match(/^\[(.+?)\]\s*(.*)$/); return { type: m ? m[1] : 'Thinking', q: m ? m[2] : p[0], answer: p[1], options: p.slice(1) }; });
const spText = sp => (sp || []).map(c => [c.emoji || '🗣️', c.title, c.prompt, (c.words || []).join(', ')].join(' | ')).join('\n');
const parseSp = t => t.split('\n').map(x => x.split('|').map(s => s.trim())).filter(p => p.length >= 3 && p[1]).map(p => ({ emoji: p[0], title: p[1], prompt: p[2], words: (p[3] || '').split(',').map(s => s.trim()).filter(Boolean) }));
export async function viewTAdvEdit(v, { id }, preset = null) {
  const CURR = CONFIG.CURRICULUM || [];
  const l = id === 'new' ? { title: '', words: [], extras: { advanced: true }, grade: preset?.grade || CURR[0]?.grade, unit_no: preset?.unit_no || 1 } : await db.getWordList(id);
  if (!l) return v.innerHTML = empty('🤷', 'غير موجود');
  const ex = l.extras || {}; const r0 = (ex.reading || [])[0] || { passage: '', questions: [] };
  v.innerHTML = `<a class="back" href="#/${l.id ? 'adv/' + l.id : 't/curriculum'}">→ رجوع</a><h2 class="page-title">🚀 محتوى المستوى المتقدم</h2>
    <p class="muted">كل المحتوى بالإنجليزي فقط. الإجابة الصحيحة أول خيار بعد السؤال (التطبيق يخلط الخيارات).</p>
    <div class="form-grid"><label>المرحلة<select class="input" data-grade>${CURR.map(c => `<option ${c.grade === l.grade ? 'selected' : ''}>${esc(c.grade)}</option>`).join('')}</select></label>
      <label>الوحدة<input class="input" type="number" min="1" max="12" data-unit value="${l.unit_no || 1}"></label></div>
    <div class="box"><b>🧠 Higher-Order Thinking</b><div class="code en" dir="ltr">[Type] question | correct | wrong 1 | wrong 2 | wrong 3</div><textarea class="input en" dir="ltr" rows="8" data-h>${esc(qText(ex.hots))}</textarea></div>
    <div class="box"><b>🔤 Vocabulary Skills</b><div class="code en" dir="ltr">[Type] question | correct | wrong 1 | wrong 2 | wrong 3</div><textarea class="input en" dir="ltr" rows="8" data-q>${esc(qText(ex.questions))}</textarea></div>
    <div class="box"><b>📖 Reading Challenge</b><input class="input en" dir="ltr" data-rt placeholder="Passage title" value="${esc(r0.title || '')}">
      <textarea class="input en" dir="ltr" rows="6" data-rp placeholder="Passage...">${esc(r0.passage)}</textarea><textarea class="input en" dir="ltr" rows="5" data-rq placeholder="question | correct | wrong...">${esc(qText(r0.questions))}</textarea></div>
    <div class="box"><b>🎤 Speaking Cards</b><div class="code en" dir="ltr">emoji | title | prompt | word1, word2, word3</div><textarea class="input en" dir="ltr" rows="5" data-sp>${esc(spText(ex.speaking))}</textarea></div>
    <div class="row"><button class="btn big" data-save>💾 حفظ</button>${l.id ? '<button class="btn ghost danger-t" data-del>🗑️ حذف</button>' : ''}</div>`;
  $('[data-save]', v).onclick = async (e) => {
    const unit_no = +$('[data-unit]', v).value || 1, grade = $('[data-grade]', v).value;
    const reading = $('[data-rp]', v).value.trim() ? [{ title: $('[data-rt]', v).value.trim(), passage: $('[data-rp]', v).value.trim(), questions: parseQ($('[data-rq]', v).value) }] : [];
    const extras = { ...ex, advanced: true, questions: parseQ($('[data-q]', v).value), hots: parseQ($('[data-h]', v).value), reading, speaking: parseSp($('[data-sp]', v).value), riddles: [] };
    e.target.disabled = true;
    try { const saved = await db.saveWordList({ ...(l.id ? { id: l.id } : {}), school_id: state.schoolId, title: `🚀 Advanced — Unit ${unit_no}`, unit: 'Advanced Level', class_id: null, words: l.words || [], extras, grade, unit_no, shared: false });
      toast('تم الحفظ ✅', 'ok'); go(`adv/${saved?.id || l.id}`); } catch (er) { toast(er.message, 'err'); e.target.disabled = false; }
  };
  const d = $('[data-del]', v); if (d) d.onclick = async () => { if (!await confirmBox('حذف المستوى المتقدم لهذه الوحدة؟', 'حذف')) return; await db.deleteWordList(l.id); go('t/curriculum'); };
}
export { CH_LEVELS };
