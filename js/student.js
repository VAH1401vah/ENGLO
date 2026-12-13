// صفحات الطالبة
import { db } from './db.js';
import { $, $$, esc, toast, empty, fmtDate, modal } from './ui.js';
import { state, go, level, chLevel, BADGES, studentStats, showCertificate, recordModal, className, isStaff, isVisitor, schoolBanner, seenText } from './core.js';
import { MODES, availableModes, generate, generateMixed, runQuiz } from './activities.js';
import { unitData, curFor, unitKey, journeyCard, CUR, challengeLocked, myGrade } from './curriculum.js';
import { CONFIG } from './config.js';
import { contestCard, honorCertificate } from './contests.js';
import { speak, confetti } from './speech.js';

export async function viewStudentHome(v) {
  if (isVisitor()) {
    v.innerHTML = `<div class="visitor-bar"><span>👀 أنتِ في وضع الزائرة — النقاط والتقدّم لا تُحفظ</span><a class="btn sm" href="javascript:void 0" data-leave>تسجيل الدخول</a></div>
      ${schoolBanner(state.school)}${await journeyCard()}
      <div class="tiles-grid">${[['journey', '🗺️', 'خريطة الرحلة'], ['exams', '🎯', 'الاستعداد للاختبارات'], ['lists', '📚', 'قواميس الكلمات'], ['games', '🎮', 'الألعاب'], ['help', '❓', 'طريقة الاستخدام']]
        .map(([h, i, t]) => `<a class="tile-link" href="#/${h}"><span>${i}</span>${t}</a>`).join('')}</div>`;
    $('[data-leave]', v).onclick = async () => { await db.logout(); location.hash = '#/login'; location.reload(); };
    return;
  }
  const me = state.me = await db.getSession() || state.me;
  const anns = await db.listAnnouncements({ school_id: me.school_id, class_id: me.class_id }).catch(() => []);
  const [lists, acts, att] = await Promise.all([
    db.listWordLists({ school_id: me.school_id, class_id: me.class_id }),
    db.listActivities({ school_id: me.school_id, class_id: me.class_id }), db.listAttempts({ student_id: me.id }),
  ]);
  const [sum, stars] = await Promise.all([db.pointsSummary().catch(() => null), db.weeklyStars({ school_id: me.school_id }).catch(() => [])]);
  const lv = level(me.points);
  const doneActs = new Set(att.filter(a => a.activity_id).map(a => a.activity_id));
  const todo = acts.filter(a => !doneActs.has(a.id));
  v.innerHTML = `${schoolBanner(state.school)}
    ${anns.slice(0, 3).map(a => `<div class="ann"><span class="a-ic">${esc(a.icon || '📢')}</span><div><b>${esc(a.title)}</b>${a.body ? `<p>${esc(a.body)}</p>` : ''}<small>${fmtDate(a.created_at)}</small></div></div>`).join('')}
    <section class="hero">
      <div class="hero-top"><div><div class="muted-l">مرحباً 👋</div><h2>${esc(me.full_name)}</h2><div class="muted-l">${esc(className(me.class_id))}</div></div>
        <div class="lv-badge"><span>${lv.icon}</span><small>${esc(lv.name)}</small></div></div>
      <div class="pts"><b>${me.points}</b> نقطة</div>
      <div class="lv-bar"><div style="width:${lv.pct}%"></div></div>
      <div class="muted-l small">${lv.next ? `باقي ${lv.next.min - me.points} نقطة للمستوى «${lv.next.name}» ${lv.next.icon}` : 'وصلتِ لأعلى مستوى 👑'}</div>
    </section>
    ${sum ? pointsCard(sum, state.prevSeen) : ''}
    ${starsCard(stars, me.id)}
    ${await contestCard()}
    ${await journeyCard()}
    <div class="tiles-grid">
      ${[['exams', '🎯', 'الاستعداد للاختبارات'], ['lists', '📚', 'قواميس الكلمات'], ['games', '🎮', 'الألعاب'], ['contests', '⚔️', 'مسابقات المدارس'], ['rank', '🏆', 'لوحة الشرف'], ['mywords', '📒', 'كلماتي'], ['rank/hall', '🎖️', 'قاعة التكريم'],
        ['badges', '🏅', 'أوسمتي وشهاداتي'], ['progress', '📈', 'تقدّمي'], ['projects', '🖼️', 'المشاريع'], ['messages', '💬', 'الرسائل']]
        .map(([h, i, t]) => `<a class="tile-link" href="#/${h}"><span>${i}</span>${t}</a>`).join('')}
    </div>
    <a class="parent-card" href="#/messages/parent"><span class="p-ic">👨‍👩‍👧</span><div class="grow"><b>تواصل ولي الأمر مع المعلمة</b><small>محادثة خاصة مع معلمات اللغة الإنجليزية</small></div><span class="btn sm">فتح المحادثة</span></a>
    <h3 class="sec-title">📝 مهامي ${todo.length ? `<span class="pill">${todo.length}</span>` : ''}</h3>
    ${acts.length ? acts.map(a => actCard(a, doneActs.has(a.id), att)).join('') : empty('🎈', 'لا توجد مهام حالياً — تدرّبي بالألعاب!')}
    <h3 class="sec-title">📚 أحدث القوائم</h3>
    <div class="cards-grid">${lists.filter(l => !l.extras?.exam && !l.extras?.advanced).slice(0, 4).map(l => listCard(l)).join('') || empty('📭', 'لم تُضف قوائم بعد')}</div>`;
}

function actCard(a, done, att) {
  const best = att.filter(x => x.activity_id === a.id).sort((x, y) => y.score / y.total - x.score / x.total)[0];
  return `<a class="act-card ${done ? 'done' : ''}" href="#/activity/${a.id}">
    <div class="act-ic">${a.kind === 'test' ? '📝' : '✏️'}</div>
    <div class="grow"><b>${esc(a.title)}</b><div class="muted small">${a.kind === 'test' ? 'اختبار' : 'ورقة عمل تفاعلية'} • ${a.question_count} سؤال ${a.due_date ? '• حتى ' + esc(a.due_date) : ''}</div></div>
    ${done ? `<span class="score-pill">${best ? Math.round(best.score / best.total * 100) + '%' : '✓'}</span>` : '<span class="go">ابدئي ←</span>'}</a>`;
}
// ترتيب القوائم: حسب المرحلة ثم الوحدة ثم رقم الدرس (Lesson 1-2 قبل Lesson 3)، والنماذج آخر شي
const CUR_ORDER = g => { const i = (CONFIG.CURRICULUM || []).findIndex(c => c.grade === g); return i < 0 ? 99 : i; };
export const lessonNo = l => { const m = String(l.unit || '').match(/\d+/); return m ? +m[0] : 99; };
export const sortLists = ls => [...ls].sort((a, b) => (!!a.extras?.exam - !!b.extras?.exam) || (CUR_ORDER(a.grade) - CUR_ORDER(b.grade))
  || ((a.unit_no ?? 99) - (b.unit_no ?? 99)) || (lessonNo(a) - lessonNo(b)) || String(a.created_at).localeCompare(String(b.created_at)));
export const listCard = (l, i) => `<a class="list-card" href="#/list/${l.id}"><div class="lc-top"><span class="lc-ic">${typeof i === 'number' ? `<span class="sec-no">${i + 1}</span>` : '📘'}</span><span class="muted small en">${esc(l.unit || '')}</span></div>
  <b>${esc(l.title)}</b><div class="muted small">${l.words.length} كلمة${l.extras?.questions?.length ? ` • ${l.extras.questions.length} سؤال` : ''}</div></a>`;

// قواميس الكلمات مرتّبة: كل وحدة باسمها، وتحتها أقسامها بالترتيب
export async function viewLists(v) {
  const me = state.me; const staff = isStaff(me);
  const grade = staff ? undefined : myGrade();
  const [all, units] = await Promise.all([db.listWordLists({ school_id: state.schoolId, grade, class_id: staff || isVisitor() ? undefined : me.class_id }), db.listUnits({ school_id: state.schoolId })]);
  const lists = sortLists(all.filter(l => !l.extras?.exam && !l.extras?.advanced));
  const groups = []; lists.forEach(l => { const k = l.grade ? `${l.grade}|${l.unit_no}` : 'other'; let g = groups.find(x => x.k === k); if (!g) groups.push(g = { k, l0: l, items: [] }); g.items.push(l); });
  const head = g => { if (g.k === 'other') return '📦 قوائم أخرى'; const u = units.find(x => x.grade === g.l0.grade && x.no === g.l0.unit_no) || {};
    return `${esc(u.icon || '📘')} <span class="en">Unit ${g.l0.unit_no}</span>${u.title ? ` — <bdi>${esc(u.title)}</bdi>` : ''} ${staff ? `<small class="muted">${esc(g.l0.grade)}</small>` : ''}`; };
  v.innerHTML = `<h2 class="page-title">📚 قواميس الكلمات</h2>
    ${groups.map(g => `<h3 class="sec-title unit-group">${head(g)}</h3><div class="cards-grid">${g.items.map((l, i) => listCard(l, g.k === 'other' ? undefined : i)).join('')}</div>`).join('') || empty('📭', 'لا توجد قوائم بعد')}
    <a class="card exam-link" href="#/exams">🎯 نماذج الاختبارات النهائية والمركزية — في قسمها الخاص ←</a>`;
}

export async function viewList(v, { id }) {
  const [list, saved] = await Promise.all([db.getWordList(id), isStaff(state.me) ? [] : db.listSaved()]);
  if (!list) return v.innerHTML = empty('🤷', 'القائمة غير موجودة');
  if (list.extras?.advanced) return go(`adv/${list.id}`);
  const savedSet = new Set(saved.map(s => s.en)); const modes = availableModes(list.words, list.extras);
  v.innerHTML = `<a class="back" href="#/lists">→ القوائم</a><h2 class="page-title">${esc(list.title)}</h2><p class="muted">${esc(list.unit || '')} • ${list.words.length} كلمة</p>
    <h3 class="sec-title">🎮 تدرّبي على هذه القائمة</h3>
    <div class="modes">${modes.map(m => `<a class="mode" href="#/play/${list.id}/${m}"><span>${MODES[m].icon}</span>${MODES[m].title}</a>`).join('')}</div>
    <h3 class="sec-title">📖 الكلمات</h3>
    <div class="words">${list.words.map((w, k) => `<div class="word">
      <div class="w-main"><div class="w-en en">${esc(w.en)}</div><div class="w-ar">${esc(w.ar)}</div>
        ${w.sentence ? `<div class="w-sent en">${esc(w.sentence)} <button class="mini" data-say="${esc(w.sentence)}">🔊</button></div>` : ''}
        ${w.category ? `<span class="tag en">${esc(w.category)}</span>` : ''}</div>
      <div class="w-btns"><button class="wb" data-say="${esc(w.en)}" title="استمعي">🔊</button><button class="wb" data-slow="${esc(w.en)}" title="ببطء">🐢</button>
        ${isStaff(state.me) ? '' : `<button class="wb" data-rec="${k}" title="سجّلي نطقك">🎙️</button>
        <button class="wb ${savedSet.has(w.en) ? 'on' : ''}" data-save="${k}" title="احفظي في كلماتي">${savedSet.has(w.en) ? '⭐' : '☆'}</button>`}</div></div>`).join('')}</div>`;
  $$('[data-say]', v).forEach(b => b.onclick = () => speak(b.dataset.say));
  $$('[data-slow]', v).forEach(b => b.onclick = () => speak(b.dataset.slow, 0.5));
  $$('[data-rec]', v).forEach(b => b.onclick = () => { const w = list.words[+b.dataset.rec];
    recordModal({ title: 'سجّلي نطقك للكلمة', word: w.en, onSend: async blob => { await db.addRecording({ blob, word: w.en, list_id: list.id }); toast('وصل تسجيلك للمعلمة 🎉 ستحصلين على نقاط عند تقييمه', 'ok'); } }); });
  $$('[data-save]', v).forEach(b => b.onclick = async () => {
    const w = list.words[+b.dataset.save];
    if (savedSet.has(w.en)) { await db.removeSaved(w.en); savedSet.delete(w.en); b.textContent = '☆'; b.classList.remove('on'); }
    else { await db.saveWord({ en: w.en, ar: w.ar }); savedSet.add(w.en); b.textContent = '⭐'; b.classList.add('on'); toast('أُضيفت إلى كلماتي ⭐'); }
  });
}

async function playAndSave(v, { questions, list_id = null, activity_id = null, mode, title, back, timeLimit = 0, unitPass = false }) {
  v.classList.add('quiz-mode');
  runQuiz(v, questions, { timeLimit,
    onExit: () => { v.classList.remove('quiz-mode'); location.hash = back; },
    onFinish: async ({ score, total, details }) => {
      v.classList.remove('quiz-mode');
      let pts = 0, preview = isStaff(state.me);
      if (!preview) { try { const r = await db.addAttempt({ list_id, activity_id, mode, title, score, total, details }); pts = r.points; state.me = await db.getSession(); } catch (e) { toast(e.message, 'err'); } }
      const pct = total ? Math.round(score / total * 100) : 0; const stars = pct >= 90 ? 3 : pct >= 70 ? 2 : pct >= 40 ? 1 : 0;
      if (pct >= 70) confetti();
      v.innerHTML = `<div class="result"><div class="r-stars">${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
        <h2>${pct >= 90 ? 'ممتاز! 🏆' : pct >= 70 ? 'أحسنتِ! 🎉' : pct >= 40 ? 'جيد، استمري 💪' : 'حاولي مرة أخرى 🌱'}</h2>
        <div class="r-score en">${score} / ${total}</div><div class="r-pct">${pct}%</div>
        ${unitPass ? (pct >= Math.round((CONFIG.PASS_RATIO || 0.7) * 100) ? '<div class="unlock">🔓 اجتزتِ التحدي! انفتحت المحطة التالية على الخريطة</div>' : `<div class="muted">تحتاجين ${Math.round((CONFIG.PASS_RATIO || 0.7) * 100)}٪ لفتح المحطة التالية — راجعي كلمات الوحدة وحاولي مجدداً 💪</div>`) : ''}
        ${preview ? '<p class="muted">(معاينة معلمة — لا تُحفظ النتيجة)</p>' : pts ? `<div class="r-points">+${pts} نقطة ✨</div>` : score ? '<p class="muted small">النقاط تُحسب مرة واحدة يومياً لكل نشاط</p>' : ''}
        <div class="row center"><button class="btn ghost" data-again>🔁 مرة أخرى</button><a class="btn" href="${back}">متابعة</a>${unitPass ? '<a class="btn ghost" href="#/journey">🗺️ الخريطة</a>' : ''}</div></div>`;
      $('[data-again]', v).onclick = () => { window.dispatchEvent(new HashChangeEvent('hashchange')); };
    },
  });
}

export async function viewPlay(v, { list: listId, mode }) {
  let words, title, list_id = listId, extras = {}, back = `#/list/${listId}`;
  const um = listId.match(/^u-(.*)-(\d+)$/);
  if (listId === 'saved') { words = (await db.listSaved()).map(s => ({ en: s.en, ar: s.ar })); title = 'كلماتي'; list_id = null; back = '#/mywords'; }
  else if (um) {
    const grade = um[1], no = +um[2], cur = curFor(grade); ({ words, extras } = await unitData(grade, no)); list_id = null;
    title = `Unit ${no}`; const gi = CUR().findIndex(c => c.grade === grade); back = isStaff(state.me) ? `#/t/unit/${gi}/${no}` : `#/unit/${no}`;
    if (mode === 'unit') {
      if (await challengeLocked(grade, no)) return v.innerHTML = empty('🔒', 'اجتازي تحدي الوحدة السابقة أولاً');
      const ok = availableModes(words, extras).filter(m => !['speed', 'memory', 'balloon'].includes(m));
      const qs = generateMixed(words, ok, 12, extras);
      if (!qs.length) return v.innerHTML = empty('🧩', 'لا يوجد محتوى كافٍ في هذه الوحدة');
      return playAndSave(v, { questions: qs, mode: 'unit', title: unitKey(cur, no), back, unitPass: true });
    }
  }
  else { const l = await db.getWordList(listId); if (!l) return v.innerHTML = empty('🤷', 'القائمة غير موجودة'); words = l.words; title = l.title; extras = l.extras || {}; }
  const speed = mode === 'speed';
  const qs = generate(words, mode, 10, extras);
  if (!qs.length) return v.innerHTML = empty('🧩', 'هذه القائمة لا تكفي لهذا النوع من الأنشطة');
  playAndSave(v, { questions: qs, list_id, mode, title: `${MODES[mode]?.title} — ${title}`, back, timeLimit: speed ? 60 : 0 });
}

export async function viewActivity(v, { id }) {
  const a = await db.getActivity(id); if (!a) return v.innerHTML = empty('🤷', 'المهمة غير موجودة');
  const list = await db.getWordList(a.list_id); if (!list) return v.innerHTML = empty('🤷', 'قائمة الكلمات محذوفة');
  const prev = isStaff(state.me) ? [] : await db.listAttempts({ student_id: state.me.id, activity_id: id });
  const start = () => playAndSave(v, { questions: generateMixed(list.words, a.types, a.question_count, list.extras), list_id: list.id, activity_id: a.id, mode: a.kind, title: a.title, back: isStaff(state.me) ? '#/t/activities' : '#/home' });
  v.innerHTML = `<a class="back" href="#/home">→ الرئيسية</a><div class="intro-card"><div class="big-ic">${a.kind === 'test' ? '📝' : '✏️'}</div><h2>${esc(a.title)}</h2>
    <p class="muted">${a.kind === 'test' ? 'اختبار — محاولة واحدة فقط' : 'ورقة عمل تفاعلية — يمكنك الإعادة'} • ${a.question_count} سؤال • ${esc(list.title)}</p>
    <div class="modes small-modes">${a.types.map(t => `<span class="mode-chip">${MODES[t]?.icon} ${MODES[t]?.title}</span>`).join('')}</div>
    ${prev.length ? `<p>نتيجتك السابقة: <b class="en">${prev[0].score}/${prev[0].total}</b></p>` : ''}
    ${a.kind === 'test' && prev.length ? '<p class="muted">✅ أنهيتِ هذا الاختبار</p>' : '<button class="btn big" data-start>ابدئي 🚀</button>'}</div>`;
  const b = $('[data-start]', v); if (b) b.onclick = start;
}

export async function viewGames(v) {
  const lists = await db.listWordLists({ school_id: state.schoolId, class_id: isStaff(state.me) ? undefined : state.me.class_id });
  if (!lists.length) return v.innerHTML = empty('🎮', 'لا توجد قوائم كلمات بعد');
  v.innerHTML = `<h2 class="page-title">🎮 الألعاب</h2><label class="lbl">اختاري القائمة</label>
    <select class="input" data-list>${lists.map(l => `<option value="${l.id}">${esc(l.title)}</option>`).join('')}</select><div class="games"></div>`;
  const draw = () => {
    const l = lists.find(x => x.id === $('[data-list]', v).value); const ok = availableModes(l.words, l.extras);
    $('.games', v).innerHTML = Object.entries(MODES).map(([k, m]) => ok.includes(k)
      ? `<a class="game" href="#/play/${l.id}/${k}"><span>${m.icon}</span><b>${m.title}</b><small>${m.desc}</small></a>`
      : `<div class="game off"><span>${m.icon}</span><b>${m.title}</b><small>تحتاج القائمة ${k === 'classify' || k === 'odd' ? 'تصنيفات للكلمات' : k === 'sentence' ? 'جملاً' : k === 'riddle' ? 'ألغازاً' : k === 'quiz' ? 'أسئلة' : 'كلمات أكثر'}</small></div>`).join('');
  };
  $('[data-list]', v).onchange = draw; draw();
}

export async function viewMyWords(v) {
  const saved = await db.listSaved();
  v.innerHTML = `<h2 class="page-title">📒 كلماتي</h2>
    ${saved.length >= 2 ? `<div class="modes">${['meaning', 'listen', 'translate', 'match', 'scramble'].map(m => `<a class="mode" href="#/play/saved/${m}"><span>${MODES[m].icon}</span>${MODES[m].title}</a>`).join('')}</div>` : ''}
    <div class="words">${saved.map(s => `<div class="word"><div class="w-main"><div class="w-en en">${esc(s.en)}</div><div class="w-ar">${esc(s.ar || '')}</div></div>
      <div class="w-btns"><button class="wb" data-say="${esc(s.en)}">🔊</button><button class="wb" data-del="${esc(s.en)}">🗑️</button></div></div>`).join('')
      || empty('⭐', 'اضغطي ☆ بجانب أي كلمة في القواميس لتُحفظ هنا')}</div>`;
  $$('[data-say]', v).forEach(b => b.onclick = () => speak(b.dataset.say));
  $$('[data-del]', v).forEach(b => b.onclick = async () => { await db.removeSaved(b.dataset.del); b.closest('.word').remove(); });
}

export async function viewBadges(v) {
  const me = state.me = await db.getSession(); const s = await studentStats(me); const lv = level(me.points);
  const myHonors = (await db.hallOfFame().catch(() => [])).filter(h => h.student_id === me.id);
  const school = state.school?.name || '';
  v.innerHTML = `<h2 class="page-title">🏅 أوسمتي وشهاداتي</h2><p class="muted">${s.badges.length} من ${BADGES.length} أوسمة — اضغطي الوسام المكتسب لتحصلي على شهادته</p>
    <div class="badges">${BADGES.map(b => { const has = s.badges.includes(b.id); return `<button class="badge ${has ? 'has' : ''}" data-b="${b.id}" ${has ? '' : 'disabled'}>
      <span class="b-ic">${has ? b.icon : '🔒'}</span><b>${b.name}</b><small>${b.desc}</small>${has ? '<em>🎓 الشهادة</em>' : ''}</button>`; }).join('')}</div>
    <h3 class="sec-title">🎓 شهادة المستوى</h3><button class="btn" data-lv>شهادة مستوى «${esc(lv.name)}» ${lv.icon}</button>
    ${myHonors.length ? `<h3 class="sec-title">🎖️ تكريماتي</h3>${myHonors.map(h => `<div class="honor"><span class="h-ic">${esc(h.icon || '🎖️')}</span><div class="grow"><div class="h-title">${esc(h.title)}</div><small class="muted">${esc(h.reason || '')}</small></div><button class="btn sm" data-hc="${h.id}">🎓 الشهادة</button></div>`).join('')}` : ''}`;
  $$('[data-hc]', v).forEach(b => b.onclick = () => honorCertificate(myHonors.find(h => h.id === b.dataset.hc)));
  $$('[data-b]', v).forEach(b => b.onclick = () => { const bd = BADGES.find(x => x.id === b.dataset.b);
    showCertificate({ name: me.full_name, title: `وسام «${bd.name}»`, line: bd.desc, school, icon: bd.icon }); });
  $('[data-lv]', v).onclick = () => showCertificate({ name: me.full_name, title: `مستوى «${lv.name}»`, line: `لجمعها ${me.points} نقطة في منصة Englo`, school, icon: lv.icon });
}

export async function viewProgress(v, { id } = {}) {
  const p = id ? (await db.listProfiles({ school_id: state.schoolId })).find(x => x.id === id) : (state.me = await db.getSession());
  if (!p) return v.innerHTML = empty('🤷', 'غير موجودة');
  const [s, log] = await Promise.all([studentStats(p), db.listPointsLog({ student_id: p.id })]);
  const byMode = {}; s.att.forEach(a => (Array.isArray(a.details) ? a.details : []).forEach(d => { const m = (byMode[d.mode] ||= { got: 0, max: 0 }); m.got += d.got; m.max += d.max; }));
  v.innerHTML = `${id ? '<a class="back" href="javascript:history.back()">→ رجوع</a>' : ''}<h2 class="page-title">📈 ${id ? 'تقدّم ' + esc(p.full_name) : 'تقدّمي'}</h2>
    <div class="stats">${[['⭐', p.points, 'نقطة'], ['🎯', s.attempts, 'نشاط'], ['📊', s.avg + '%', 'متوسط الدقة'], ['🎙️', s.recordings, 'تسجيل'], ['🎨', s.projects, 'مشروع'], ['🔥', s.days, 'يوم تدرّب']]
      .map(([i, n, t]) => `<div class="stat"><span>${i}</span><b>${n}</b><small>${t}</small></div>`).join('')}</div>
    <h3 class="sec-title">الدقة حسب نوع النشاط</h3>
    ${Object.keys(byMode).length ? Object.entries(byMode).map(([m, x]) => { const pc = Math.round(x.got / x.max * 100); return `<div class="bar-row"><span>${MODES[m]?.icon || ''} ${MODES[m]?.title || m}</span><div class="bar"><div style="width:${pc}%" class="${pc >= 70 ? 'g' : pc >= 40 ? 'y' : 'r'}"></div></div><b>${pc}%</b></div>`; }).join('') : empty('📊', 'لا توجد أنشطة بعد')}
    <h3 class="sec-title">آخر الأنشطة</h3>
    <div class="table-wrap"><table class="tbl"><tr><th>النشاط</th><th>النتيجة</th><th>النقاط</th><th>التاريخ</th></tr>
      ${s.att.slice(0, 20).map(a => `<tr><td>${esc(a.title || a.mode)}</td><td class="en">${a.score}/${a.total}</td><td>+${a.points}</td><td>${fmtDate(a.created_at, true)}</td></tr>`).join('')}</table></div>
    <h3 class="sec-title">سجل النقاط</h3>
    <div class="table-wrap"><table class="tbl"><tr><th>السبب</th><th>النقاط</th><th>التاريخ</th></tr>
      ${log.slice(0, 30).map(l => `<tr><td>${esc(l.reason || '')}</td><td>+${l.points}</td><td>${fmtDate(l.created_at)}</td></tr>`).join('')}</table></div>
    ${s.recs.length ? `<h3 class="sec-title">التسجيلات الصوتية</h3><div class="recs">${s.recs.slice(0, 20).map(r => `<div class="rec"><b class="en">${esc(r.word)}</b><audio controls preload="none" data-path="${esc(r.audio_path)}"></audio>
      <span>${r.stars ? '⭐'.repeat(r.stars) : '<small class="muted">بانتظار التقييم</small>'}</span>${r.feedback ? `<small>💬 ${esc(r.feedback)}</small>` : ''}</div>`).join('')}</div>` : ''}`;
  (await import('./ui.js')).hydrateMedia(v);
}

// ===== بطاقة نقاطي: اليوم / الأسبوع / الترم + أيام الأسبوع + الترتيب =====
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export function pointsCard(s, prevSeen, { parent = false } = {}) {
  const todayIdx = new Date(Date.now() + 3 * 3600e3).getUTCDay(); const max = Math.max(10, ...s.days);
  const active = s.days.filter(x => x > 0).length;
  return `<section class="pts-card">
    ${!parent && !s.today ? `<div class="no-pts">😢 لم تحصلي على نقاط هذا اليوم! <small>العبي نشاطاً واحداً وابدئي يومك 💪</small></div>` : ''}
    <div class="pts-row"><div><b>${s.today}</b><span>اليوم</span></div><div class="main"><b>${s.week}</b><span>هذا الأسبوع</span></div><div><b>${s.term}</b><span>مجموع الترم</span></div></div>
    <div class="week-bars">${s.days.map((x, i) => `<div class="wb ${i === todayIdx ? 'today' : ''} ${i > todayIdx ? 'future' : ''}"><small class="en">${x || ''}</small><i style="height:${Math.round(x / max * 100)}%"></i><span>${DAYS[i].replace('ال', '').slice(0, 3)}</span></div>`).join('')}</div>
    <div class="rank-row"><span>🏅 ترتيب${parent ? 'ها' : 'ك'} هذا الأسبوع: <b>#${s.rank_class_week}</b> في الفصل من ${s.class_count} • <b>#${s.rank_school_week}</b> في المدرسة من ${s.school_count}</span>
      <span>🏆 في الترم: <b>#${s.rank_class_term}</b> في الفصل • <b>#${s.rank_school_term}</b> في المدرسة</span>
      <span>📅 أيام النشاط هذا الأسبوع: <b>${active}</b> من 7 • الأسبوع الماضي: <b>${s.prev_week}</b> نقطة</span>
      ${s.challenge ? `<span>🚀 نقاط التحدي: <b>${s.challenge}</b> — ${chLevel(s.challenge).icon} ${chLevel(s.challenge).name}</span>` : ''}
      <span class="muted">🕒 ${parent ? 'آخر دخول لها' : 'آخر دخول لك'}: ${seenText(parent ? s.last_seen : (prevSeen || s.prev_seen))}</span></div>
    <div class="muted small">نقاط الأسبوع تبدأ من جديد كل أحد، وتنضاف لمجموع الترم تلقائياً ✨</div>
  </section>`;
}
export function starsCard(stars, meId) {
  if (!stars?.length) return '';
  const mine = stars.some(s => s.student_id === meId);
  return `<section class="stars-card">${mine ? '<div class="me-star">⭐ أنتِ نجمة الأسبوع الماضي في فصلك! مبروك 🎉</div>' : ''}
    <b>⭐ نجمات الأسبوع الماضي</b><div class="stars-list">${stars.map(s => `<span><b>${esc(s.full_name)}</b> <small>${esc(className(s.class_id))} • ${s.points} نقطة</small></span>`).join('')}</div></section>`;
}
