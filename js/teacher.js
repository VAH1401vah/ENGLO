// صفحات المعلمة والإدارة
import { db } from './db.js';
import { $, $$, esc, toast, empty, fmtDate, modal, confirmBox, promptBox, hydrateMedia, downloadText, weekStart, dayStart } from './ui.js';
import { state, go, className, level, studentStats, showCertificate, schoolBanner, seenText } from './core.js';
import { MODES, availableModes, parseWords, wordsToText } from './activities.js';
import { printWorksheet, printLoginCards, printStudentCards } from './print.js';
import { speak } from './speech.js';
import { CONFIG } from './config.js';
import { sortLists } from './student.js';

export const GRADES = (CONFIG.CURRICULUM || []).map(c => c.grade);
const pct = (a) => a.total ? Math.round(a.score / a.total * 100) : 0;

export async function viewTeacherHome(v) {
  const sid = state.schoolId;
  const [studs, recs, lists, acts] = await Promise.all([db.listProfiles({ school_id: sid, role: 'student' }), db.listRecordings({ school_id: sid }),
    db.listWordLists({ school_id: sid }), db.listActivities({ school_id: sid })]);
  const pending = recs.filter(r => !r.stars).length;
  if (!state.schoolId) return v.innerHTML = `<h2 class="page-title">👋 أهلاً ${esc(state.me.full_name)}</h2>${empty('🏫', 'ابدئي بإضافة مدرستك الأولى')}<div class="row center"><a class="btn big" href="#/admin">⚙️ إضافة مدرسة</a></div>`;
  v.innerHTML = `<h2 class="page-title">👩‍🏫 أهلاً ${esc(state.me.full_name)}</h2>${schoolBanner(state.school)}
    <div class="stats">${[['👧', studs.length, 'طالبة', ''], ['🏫', state.classes.length, 'فصل', ''], ['📚', lists.length, 'قائمة', 't/lists'], ['📝', acts.length, 'مهمة', 't/activities'], ['🎙️', pending, 'تسجيل ينتظر', 't/recordings']]
      .map(([i, n, t, h]) => `<a class="stat ${h === 't/recordings' && n ? 'alert' : ''}" ${h ? `href="#/${h}"` : ''}><span>${i}</span><b>${n}</b><small>${t}</small></a>`).join('')}</div>
    <div class="row between"><h3 class="sec-title">🏫 الفصول</h3><button class="btn" data-add>＋ فصل</button></div>
    ${state.classes.length ? [...GRADES, ...new Set(state.classes.map(c => c.grade || 'أخرى'))].filter((g, i, a) => a.indexOf(g) === i && state.classes.some(c => (c.grade || 'أخرى') === g)).map(g => `
      <div class="grade-title">🎓 ${esc(g)}</div><div class="cards-grid">${state.classes.filter(c => (c.grade || 'أخرى') === g).map(c => { const n = studs.filter(s => s.class_id === c.id); const pts = n.reduce((a, s) => a + s.points, 0);
      return `<a class="list-card" href="#/t/class/${c.id}"><div class="lc-top"><span class="lc-ic">🏫</span></div><b>${esc(c.name)}</b>
        <div class="muted small">${n.length} طالبة • ${pts} نقطة</div></a>`; }).join('')}</div>`).join('') : empty('🏫', 'أضيفي أول فصل')}
    <h3 class="sec-title">⚡ اختصارات</h3>
    <div class="tiles-grid">${[['t/announcements', '📢', 'الإعلانات'], ['t/curriculum', '📖', 'المنهج والوحدات'], ['exams', '🎯', 'نماذج الاختبارات'], ['contests', '⚔️', 'مسابقات المدارس'], ['rank/cup', '🏆', 'كأس المدارس'], ['rank/hall', '🎖️', 'قاعة التكريم'], ['t/library', '📚', 'مكتبة المدارس'], ['t/lists', '📚', 'قوائم الكلمات'], ['t/activities', '📝', 'اختبارات ومهام'], ['t/recordings', '🎙️', 'التسجيلات'], ['messages', '💬', 'الرسائل'],
      ['projects', '🖼️', 'المشاريع'], ['rank', '🏆', 'لوحة الشرف'], ['games', '🎮', 'تجربة الألعاب'], ['help', '❓', 'طريقة الاستخدام']].map(([h, i, t]) => `<a class="tile-link" href="#/${h}"><span>${i}</span>${t}</a>`).join('')}</div>`;
  $('[data-add]', v).onclick = () => {
    const m = modal(`<h3>＋ فصل جديد</h3>
      <label>المرحلة / الصف<select class="input" data-g>${GRADES.map(g => `<option>${g}</option>`).join('')}</select></label>
      <label>اسم الفصل<input class="input" data-n placeholder="مثال: ١/١"></label>
      <p class="muted small">💡 يمكنك إضافة عدة فصول مرة واحدة بفاصلة: ١/١، ١/٢، ١/٣</p>
      <button class="btn big" data-ok>إضافة</button>`);
    $('[data-ok]', m.el).onclick = async (e) => {
      const names = $('[data-n]', m.el).value.split(/[،,]/).map(x => x.trim()).filter(Boolean); if (!names.length) return toast('اكتبي اسم الفصل', 'err');
      e.target.disabled = true; const grade = $('[data-g]', m.el).value;
      try { for (const name of names) state.classes.push(await db.addClass({ school_id: state.schoolId, name, grade })); m.close(); toast('تمت الإضافة ✅', 'ok'); viewTeacherHome(v); }
      catch (er) { toast(er.message, 'err'); e.target.disabled = false; }
    };
  };
}

export async function viewClass(v, { id }) {
  const c = state.classes.find(x => x.id === id); if (!c) return v.innerHTML = empty('🤷', 'الفصل غير موجود');
  const [studs, att, recs, wk, dy] = await Promise.all([db.listProfiles({ class_id: id, role: 'student' }), db.listAttempts({ class_id: id }), db.listRecordings({ class_id: id }),
    db.leaderboard({ school_id: state.schoolId, class_id: id, since: weekStart() }).catch(() => []),
    db.leaderboard({ school_id: state.schoolId, class_id: id, since: dayStart() }).catch(() => [])]);
  const dyOf = sid => dy.find(x => x.student_id === sid)?.points || 0;
  const wkOf = sid => wk.find(x => x.student_id === sid)?.points || 0;
  const rows = studs.map(s => { const a = att.filter(x => x.student_id === s.id); return { s, n: a.length, avg: a.length ? Math.round(a.reduce((t, x) => t + pct(x), 0) / a.length) : null,
    last: a[0]?.created_at, recs: recs.filter(r => r.student_id === s.id).length }; }).sort((a, b) => b.s.points - a.s.points);
  v.innerHTML = `<a class="back" href="#/home">→ الفصول</a><div class="row between"><h2 class="page-title">🏫 فصل ${esc(c.name)}</h2>
    <div class="row"><button class="btn ghost" data-cards>🖨️ بطاقات الدخول</button><button class="btn ghost" data-report>📊 تقرير الأسبوع لأولياء الأمور</button><button class="btn ghost" data-csv>⬇️ Excel</button><button class="btn ghost danger-t" data-delc>حذف الفصل</button></div></div>
    <details class="box" ${studs.length ? '' : 'open'}><summary>➕ إضافة طالبات</summary><p class="muted small">اكتبي اسم كل طالبة في سطر (أو الصقي القائمة من Excel). سيُنشأ لكل طالبة رقم دخول ورمز سري تلقائياً.</p>
      <textarea class="input" rows="6" data-names placeholder="سارة أحمد&#10;نورة خالد"></textarea><button class="btn" data-addst>إنشاء الحسابات</button><div class="prog muted small"></div></details>
    <div class="table-wrap"><table class="tbl"><tr><th>#</th><th>الطالبة</th><th>رقم الدخول</th><th>اليوم</th><th>هذا الأسبوع</th><th>الترم</th><th>المستوى</th><th>🚀 تحدي</th><th>أنشطة</th><th>متوسط</th><th>تسجيلات</th><th>آخر دخول</th></tr>
    ${rows.map((r, i) => `<tr class="click" data-s="${r.s.id}"><td>${i + 1}</td><td><b>${esc(r.s.full_name)}</b></td><td>${esc(r.s.login_no || '')}</td><td>${dyOf(r.s.id) || '<span class="muted">0 😢</span>'}</td><td><b>${wkOf(r.s.id)}</b></td><td>${r.s.points}</td><td>${level(r.s.points).icon}</td><td>${r.s.challenge_points || 0}</td><td>${r.n}</td>
      <td>${r.avg == null ? '—' : `<span class="score-pill ${r.avg >= 70 ? 'g' : r.avg >= 40 ? 'y' : 'r'}">${r.avg}%</span>`}</td><td>${r.recs}</td><td class="small">${r.s.last_seen_at ? seenText(r.s.last_seen_at) : '<span class="muted">لم تدخل بعد</span>'}</td></tr>`).join('')}</table></div>
    ${studs.length ? '' : empty('👧', 'لا توجد طالبات بعد')}`;
  $('[data-addst]', v).onclick = async (e) => {
    const names = $('[data-names]', v).value.split('\n').map(x => x.trim()).filter(Boolean); if (!names.length) return;
    e.target.disabled = true; const pr = $('.prog', v); const created = [];
    for (const [k, n] of names.entries()) { pr.textContent = `جارٍ الإنشاء ${k + 1} / ${names.length}…`;
      try { created.push(await db.addStudent({ full_name: n, class_id: id, school_id: state.schoolId })); } catch (er) { toast(`${n}: ${er.message}`, 'err'); } }
    toast(`تم إنشاء ${created.length} حساب ✅`, 'ok'); viewClass(v, { id });
  };
  $('[data-cards]', v).onclick = async () => { if (!studs.length) return toast('لا توجد طالبات');
    const m = modal(`<h3>🖨️ بطاقات الدخول — ${esc(c.name)}</h3>
      <button class="btn big" data-one>🪪 بطاقة لكل طالبة + طريقة الدخول وتثبيت التطبيق<br><small>(بطاقتين في الصفحة للقص)</small></button>
      <button class="btn ghost big" data-many>🔲 بطاقات صغيرة (١٦ في الصفحة)</button>`);
    const codes = await db.getCodes(studs.map(s => s.id)); const o = { school: state.school?.name, classLabel: c.name };
    $('[data-one]', m.el).onclick = () => { m.close(); printStudentCards(studs, codes, o); };
    $('[data-many]', m.el).onclick = () => { m.close(); printLoginCards(studs, codes, o); }; };
  // تقرير أسبوعي يوصل لمحادثة كل طالبة (يشوفه ولي الأمر في «تواصل ولي الأمر»)
  $('[data-report]', v).onclick = async () => {
    if (!studs.length) return toast('لا توجد طالبات');
    if (!await confirmBox(`إرسال تقرير هذا الأسبوع لأولياء أمور ${studs.length} طالبة في فصل ${c.name}؟`, 'إرسال')) return;
    let n = 0; toast('جارٍ الإرسال…');
    for (const s of studs) { try { const r = await db.pointsSummary(s.id); if (!r) continue;
      const act = r.days.filter(x => x > 0).length;
      const body = `📊 تقرير الأسبوع لولي أمر الطالبة ${s.full_name}:\n⭐ نقاط هذا الأسبوع: ${r.week} (الأسبوع الماضي: ${r.prev_week})\n📅 أيام النشاط: ${act} من 7\n🏅 ترتيبها في الفصل: ${r.rank_class_week} من ${r.class_count}\n🏆 مجموع الترم: ${r.term} نقطة${r.challenge ? `\n🚀 نقاط التحدي: ${r.challenge}` : ''}\n${r.week >= 100 ? 'ما شاء الله، أداء رائع هذا الأسبوع 🌟' : r.week > 0 ? 'نتمنى منها مزيداً من التدريب اليومي 💪' : 'لم تجمع نقاطاً هذا الأسبوع — نرجو تشجيعها على الدخول يومياً 🙏'}`;
      await db.sendMessage({ to_id: s.id, class_id: null, body }); n++; } catch (e) { console.warn(e); } }
    toast(`تم إرسال ${n} تقرير ✅`, 'ok');
  };
  $('[data-csv]', v).onclick = async () => { const codes = await db.getCodes(studs.map(s => s.id));
    downloadText(`فصل-${c.name}.csv`, ['الاسم,رقم الدخول,الرمز السري,النقاط,عدد الأنشطة,المتوسط', ...rows.map(r => [r.s.full_name, r.s.login_no, codes[r.s.id] || '', r.s.points, r.n, r.avg ?? ''].join(','))].join('\n')); };
  $('[data-delc]', v).onclick = async () => { if (!await confirmBox(`حذف فصل ${c.name}؟ (حسابات الطالبات تبقى بدون فصل)`, 'حذف')) return;
    await db.deleteClass(id); state.classes = state.classes.filter(x => x.id !== id); go('home'); };
  $$('[data-s]', v).forEach(tr => tr.onclick = () => studentModal(studs.find(s => s.id === tr.dataset.s), () => viewClass(v, { id })));
}

async function studentModal(s, refresh) {
  const st = await studentStats(s); const codes = await db.getCodes([s.id]);
  const m = modal(`<h3>👧 ${esc(s.full_name)}</h3><p class="muted">رقم الدخول: <b>${esc(s.login_no || '')}</b> • الرمز السري: <b>${esc(codes[s.id] || '—')}</b></p>
    <div class="stats small">${[['⭐', s.points, 'نقطة'], ['🎯', st.attempts, 'نشاط'], ['📊', st.avg + '%', 'متوسط'], ['🏅', st.badges.length, 'وسام']].map(([i, n, t]) => `<div class="stat"><span>${i}</span><b>${n}</b><small>${t}</small></div>`).join('')}</div>
    <div class="row wrap"><button class="btn" data-bonus>🎁 نقاط مكافأة</button><button class="btn ghost" data-cert>🎓 شهادة</button><a class="btn ghost" href="#/progress/${s.id}">📈 التفاصيل</a><a class="btn ghost" href="#/messages/${s.id}">💬 رسالة</a></div>
    <div class="row wrap"><label class="muted small">نقل لفصل:</label><select class="input sm" data-move>${state.classes.map(c => `<option value="${c.id}" ${c.id === s.class_id ? 'selected' : ''}>${esc(className(c.id))}</option>`).join('')}</select>
      <button class="btn ghost" data-rename>✏️ الاسم</button><button class="btn ghost" data-card>🪪 بطاقتها</button><button class="btn ghost" data-speak>🎤 تحدثها</button><button class="btn ghost danger-t" data-del>🗑️ حذف</button></div>
    <label class="check box"><input type="checkbox" data-cc ${s.can_comment === false ? '' : 'checked'}> 💬 تقدر تعلّق على مشاريع زميلاتها</label>`, { wide: true });
  $('[data-speak]', m.el).onclick = async () => {
    const { speakFeedbackHTML, bindFeedback } = await import('./adv.js');
    const sp = (await db.listAttempts({ student_id: s.id })).filter(a => a.mode === 'adv-speak' && a.details?.feedback).sort((a, b) => (b.created_at > a.created_at ? 1 : -1)).slice(0, 15);
    const m2 = modal(`<h3>🎤 تحدي التحدث — ${esc(s.full_name)}</h3>${sp.length ? sp.map(a => `<details class="box"><summary><b class="en">${esc(a.title)}</b> • ${a.score}/10 • <span class="muted small">${fmtDate(a.created_at)}</span></summary>${speakFeedbackHTML(a.details)}</details>`).join('') : empty('🎤', 'ما سجّلت تحدث للحين')}`, { wide: true });
    $$('details', m2.el).forEach((d, i) => bindFeedback(d, sp[i].details.feedback));
  };
  $('[data-card]', m.el).onclick = () => { m.close(); printStudentCards([s], codes, { school: state.school?.name, classLabel: className(s.class_id) }); };
  $('[data-cc]', m.el).onchange = async (e) => { try { await db.updateProfile(s.id, { can_comment: e.target.checked }); s.can_comment = e.target.checked; toast(e.target.checked ? 'تم السماح بالتعليق' : 'تم قفل التعليق لهذه الطالبة', 'ok'); } catch (er) { toast(er.message, 'err'); e.target.checked = !e.target.checked; } };
  $$('a', m.el).forEach(a => a.addEventListener('click', () => m.close()));
  $('[data-bonus]', m.el).onclick = async () => { const n = await promptBox('عدد النقاط', { type: 'number', value: '10' }); if (!n || isNaN(+n)) return;
    const r = await promptBox('السبب', { value: 'مشاركة متميزة في الحصة', okText: 'منح' }); await db.awardPoints({ student_id: s.id, points: +n, reason: r || 'مكافأة' }); toast(`+${n} نقطة لـ ${s.full_name}`, 'ok'); m.close(); refresh(); };
  $('[data-cert]', m.el).onclick = async () => { const t = await promptBox('عنوان الشهادة', { value: 'التميز في اللغة الإنجليزية', okText: 'إنشاء' }); if (!t) return;
    showCertificate({ name: s.full_name, title: t, line: `فصل ${className(s.class_id)}`, school: state.school?.name, icon: '🏆' }); };
  $('[data-move]', m.el).onchange = async (e) => { await db.updateProfile(s.id, { class_id: e.target.value }); toast('تم النقل', 'ok'); m.close(); refresh(); };
  $('[data-rename]', m.el).onclick = async () => { const n = await promptBox('الاسم', { value: s.full_name }); if (!n) return; await db.updateProfile(s.id, { full_name: n }); m.close(); refresh(); };
  $('[data-del]', m.el).onclick = async () => { if (!await confirmBox(`حذف ${s.full_name} وكل بياناتها؟`, 'حذف')) return; await db.deleteProfile(s.id); m.close(); refresh(); };
}

// ============== قوائم الكلمات ==============
export async function viewTLists(v) {
  const [raw, units] = await Promise.all([db.listWordLists({ school_id: state.schoolId }), db.listUnits({ school_id: state.schoolId })]);
  const lists = sortLists(raw);
  const gk = l => l.extras?.exam ? 'exam|' + (l.grade || '') : l.grade ? `${l.grade}|${l.unit_no}` : 'other';
  const ghead = l => { if (l.extras?.exam) return `🎯 نماذج الاختبارات النهائية والمركزية ${l.grade ? '— ' + esc(l.grade) : ''}`; if (!l.grade) return '📦 قوائم أخرى';
    const u = units.find(x => x.grade === l.grade && x.no === l.unit_no) || {}; return `${esc(l.grade)} — ${esc(u.icon || '📘')} <span class="en">Unit ${l.unit_no}</span> <bdi>${esc(u.title || '')}</bdi>`; };
  let prev = null;
  v.innerHTML = `<div class="row between"><h2 class="page-title">📚 قوائم الكلمات</h2><div class="row"><a class="btn ai-btn" href="#/t/ai">🤖 من ملف PDF</a><a class="btn ghost" href="#/t/list/new">＋ قائمة يدوية</a></div></div>
    <div class="table-wrap"><table class="tbl"><tr><th>القائمة</th><th>الوحدة</th><th>الفصل</th><th>الكلمات</th><th>الأنشطة المتاحة</th><th></th></tr>
    ${lists.map(l => `${gk(l) !== prev ? `<tr class="grp-row"><td colspan="6">${ghead(l)}</td></tr>` : ''}${(prev = gk(l), '')}<tr><td><b>${esc(l.title)}</b></td><td>${l.extras?.exam ? '🎯 نموذج اختبار' : l.grade && l.unit_no ? `${esc(l.grade)} • <span class="en">Unit ${l.unit_no}</span>` : esc(l.unit || '—')}</td><td>${l.class_id ? esc(className(l.class_id)) : 'كل الفصول'}</td><td>${l.words.length}</td>
      <td>${availableModes(l.words, l.extras).map(m => MODES[m].icon).join(' ')}</td>
      <td class="nowrap"><a class="btn sm ghost" href="#/t/list/${l.id}">✏️</a><a class="btn sm ghost" href="#/list/${l.id}">👁️</a><button class="btn sm ghost" data-ws="${l.id}">🖨️ ورقة عمل</button></td></tr>`).join('')}</table></div>
    ${lists.length ? '' : empty('📚', 'أنشئي أول قائمة كلمات')}`;
  $$('[data-ws]', v).forEach(b => b.onclick = () => worksheetDialog(lists.find(l => l.id === b.dataset.ws)));
}

function worksheetDialog(list) {
  const secs = [['match', 'توصيل'], ['fill', 'أكملي الفراغ'], ['translate', 'ترجمة'], ['classify', 'تصنيف'], ['odd', 'الكلمة الشاذة'],
    ...(list.extras?.riddles?.length ? [['riddles', 'ألغاز']] : []), ...(list.extras?.questions?.length ? [['questions', 'أسئلة اختيار']] : [])];
  const m = modal(`<h3>🖨️ ورقة عمل: ${esc(list.title)}</h3><p class="muted small">تُولَّد الأسئلة عشوائياً — كل طباعة تعطي ورقة مختلفة</p>
    ${secs.map(([k, t]) => `<label class="check"><input type="checkbox" value="${k}" checked> ${t}</label>`).join('')}
    <label class="check"><input type="checkbox" data-ans checked> إضافة صفحة الإجابات</label><button class="btn big" data-go>طباعة / حفظ PDF</button>`);
  $('[data-go]', m.el).onclick = () => { const sections = $$('input[value]', m.el).filter(x => x.checked).map(x => x.value);
    m.close(); printWorksheet(list, { school: state.school?.name, sections, answers: $('[data-ans]', m.el).checked }); };
}

const riddlesToText = (rs = []) => rs.map(r => [r.clue, r.answer, r.hint].filter(x => x != null && x !== '').join(' | ')).join('\n');
const questionsToText = (qs = []) => qs.map(q => [q.q, q.answer, ...(q.options || []).filter(o => o !== q.answer)].join(' | ')).join('\n');
const parseRiddles = t => t.split('\n').map(l => l.split('|').map(x => x.trim())).filter(p => p[0] && p[1]).map(([clue, answer, hint = '']) => ({ clue, answer, hint }));
const parseQuestions = t => t.split('\n').map(l => l.split('|').map(x => x.trim()).filter(Boolean)).filter(p => p.length >= 3).map(([q, answer, ...wrong]) => ({ q, answer, options: [answer, ...wrong] }));

// draft: قائمة جاهزة من الذكاء الاصطناعي لم تُحفظ بعد
export async function viewTListEdit(v, { id }, draft = null) {
  const l = draft || (id === 'new' ? { title: '', unit: '', class_id: null, words: [], extras: {}, ...(state.listPreset || {}) } : await db.getWordList(id));
  state.listPreset = null;
  if (!l) return v.innerHTML = empty('🤷', 'غير موجودة');
  if (!draft && l.extras?.exam) return viewTExamEdit(v, { id }, l);
  if (!draft && l.extras?.advanced) return go(`t/adv/${l.id}`);
  const CURR = CONFIG.CURRICULUM || []; const unitsOf = g => (CURR.find(c => c.grade === g)?.units || 8);
  const isNew = !l.id; const ex = l.extras || {};
  v.innerHTML = `<a class="back" href="#/t/lists">→ القوائم</a><h2 class="page-title">${draft ? '🤖 راجعي ما أنشأه الذكاء الاصطناعي' : isNew ? '＋ قائمة جديدة' : '✏️ تعديل القائمة'}</h2>
    ${draft ? '<p class="box ai-note">✨ هذه نتيجة الذكاء الاصطناعي — راجعيها وعدّلي ما تريدين ثم احفظي. يمكن أن يخطئ أحياناً.</p>' : ''}
    <div class="form-grid"><label>العنوان<input class="input" data-title value="${esc(l.title)}" placeholder="Jobs — المهن"></label>
    <label>المرحلة (الكتاب)<select class="input" data-grade><option value="">— بدون —</option>${CURR.map(c => `<option value="${esc(c.grade)}" ${c.grade === l.grade ? 'selected' : ''}>${esc(c.grade)} — ${esc(c.book)}</option>`).join('')}</select></label>
    <label>الوحدة<select class="input" data-unitno></select></label>
    <label>اسم الدرس (اختياري)<input class="input" data-unit value="${esc(l.unit || '')}" placeholder="Lesson 1 — Vocabulary"></label>
    <label>لمن؟<select class="input" data-cls><option value="">كل فصول المدرسة</option>${state.classes.map(c => `<option value="${c.id}" ${c.id === l.class_id ? 'selected' : ''}>${esc(className(c.id))}</option>`).join('')}</select></label></div>
    <div class="box"><b>📖 الكلمات</b> — كل كلمة في سطر:<div class="code en" dir="ltr">word | المعنى | A sentence with the word. | Category</div>
      <p class="muted small">الجملة والتصنيف اختياريان: الجملة تفعّل «كلمة في جملة»، والتصنيف (مثل Fruits / Vegetables) يفعّل «التصنيف» و«الكلمة الشاذة». يمكن النسخ من Excel مباشرة.</p>
      <textarea class="input en" dir="ltr" rows="12" data-words placeholder="apple | تفاحة | I eat an apple every day. | Fruits">${esc(wordsToText(l.words))}</textarea></div>
    <details class="box" ${ex.riddles?.length ? 'open' : ''}><summary>🧠 الألغاز (اختياري) — ${ex.riddles?.length || 0}</summary>
      <div class="code en" dir="ltr">riddle clue | answer | تلميح بالعربي</div>
      <textarea class="input en" dir="ltr" rows="6" data-riddles placeholder="I am yellow and monkeys love me. | banana | فاكهة">${esc(riddlesToText(ex.riddles))}</textarea></details>
    <details class="box" ${ex.questions?.length ? 'open' : ''}><summary>❓ أسئلة اختيار (اختياري) — ${ex.questions?.length || 0}</summary>
      <div class="code en" dir="ltr">question | correct answer | wrong 1 | wrong 2 | wrong 3</div>
      <textarea class="input en" dir="ltr" rows="6" data-questions placeholder="She ___ to school every day. | goes | go | going | gone">${esc(questionsToText(ex.questions))}</textarea></details>
    <div class="preview-modes muted small"></div>
    <label class="check box"><input type="checkbox" data-shared ${l.shared ? 'checked' : ''}> 📚 مشاركة هذه القائمة في <b>مكتبة المدارس</b> (تقدر المدارس الأخرى تنسخها)</label>
    ${isNew && state.me.role === 'admin' ? '<label class="check box"><input type="checkbox" data-allsch> 🏫 أضيفيها لكل المدارس (نسخة لكل مدرسة)</label>' : ''}
    <div class="row"><button class="btn big" data-save>💾 حفظ</button>${!isNew ? '<button class="btn ghost danger-t" data-del>🗑️ حذف القائمة</button>' : ''}</div>`;
  const ta = $('[data-words]', v), tr = $('[data-riddles]', v), tq = $('[data-questions]', v), pv = $('.preview-modes', v);
  const gSel = $('[data-grade]', v), uSel = $('[data-unitno]', v);
  const fillUnits = () => { const g = gSel.value; uSel.disabled = !g; uSel.innerHTML = g ? Array.from({ length: unitsOf(g) }, (_, i) => `<option value="${i + 1}" ${l.unit_no === i + 1 ? 'selected' : ''}>Unit ${i + 1}</option>`).join('') : '<option value="">—</option>'; };
  gSel.onchange = fillUnits; fillUnits();
  const read = () => ({ words: parseWords(ta.value), extras: { riddles: parseRiddles(tr.value), questions: parseQuestions(tq.value) } });
  const upd = () => { const r = read(); pv.innerHTML = `${r.words.length} كلمة • ${r.extras.riddles.length} لغز • ${r.extras.questions.length} سؤال<br>الأنشطة المتاحة: ${availableModes(r.words, r.extras).map(m => MODES[m].icon + ' ' + MODES[m].title).join('، ') || '—'}`; };
  [ta, tr, tq].forEach(x => x.oninput = upd); upd();
  $('[data-save]', v).onclick = async (e) => {
    const { words, extras } = read(); const title = $('[data-title]', v).value.trim();
    if (!title) return toast('اكتبي عنوان القائمة', 'err'); if (words.length < 2) return toast('أضيفي كلمتين على الأقل', 'err');
    const obj = { ...(isNew ? {} : { id: l.id }), school_id: state.schoolId, title, unit: $('[data-unit]', v).value.trim() || null, class_id: $('[data-cls]', v).value || null, words, extras,
      grade: gSel.value || null, unit_no: gSel.value ? +uSel.value : null, shared: $('[data-shared]', v).checked };
    e.target.disabled = true;
    obj.extras = { ...(l.extras || {}), ...extras };
    try { await saveToSchools(obj, $('[data-allsch]', v)?.checked); toast('تم الحفظ ✅ الألعاب جاهزة للطالبات', 'ok');
      if (obj.grade) go(`t/unit/${CURR.findIndex(c => c.grade === obj.grade)}/${obj.unit_no}`); else go('t/lists'); } catch (er) { toast(er.message, 'err'); e.target.disabled = false; }
  };
  const d = $('[data-del]', v); if (d) d.onclick = async () => { if (!await confirmBox('حذف القائمة والمهام المرتبطة بها؟', 'حذف')) return; await db.deleteWordList(l.id); go('t/lists'); };
}

// حفظ القائمة في المدرسة الحالية، أو نسخة لكل مدرسة (للمشرفة)
async function saveToSchools(obj, all) {
  if (!all) return db.saveWordList(obj);
  const schools = await db.listSchools();
  const { id, ...rest } = obj; // eslint-disable-line no-unused-vars
  for (const s of schools) await db.saveWordList({ ...rest, school_id: s.id, class_id: null });
}

// ============== محرّر نموذج الاختبار (قراءة + قواعد + مفردات + إملاء + تعبير) ==============
const SKILL_AR = { grammar: '✏️ القواعد', vocabulary: '📚 المفردات', spelling: '🔤 الإملاء' };
export async function viewTExamEdit(v, { id }, draft = null) {
  const l = draft || (id === 'new' ? { title: '', words: [], extras: { exam: true } } : await db.getWordList(id));
  if (!l) return v.innerHTML = empty('🤷', 'غير موجود');
  const isNew = !l.id; const ex = l.extras || {}; const CURR = CONFIG.CURRICULUM || [];
  const reading = (ex.reading || []).length ? ex.reading : [{ passage: '', questions: [] }];
  const qOf = s => (ex.questions || []).filter(q => (q.skill || 'grammar') === s);
  const rBlock = (r, i) => `<div class="box r-block"><b>📖 قطعة القراءة ${i + 1}</b><textarea class="input en" dir="ltr" rows="5" data-pass placeholder="Paste the reading passage here...">${esc(r.passage || '')}</textarea>
    <div class="muted small">أسئلة القطعة — صح/خطأ هكذا: <span class="en" dir="ltr">True or False: ... | True | False</span></div>
    <textarea class="input en" dir="ltr" rows="5" data-rq placeholder="What is Flipper? | a dolphin | a cat | a turtle | a fish">${esc(questionsToText(r.questions))}</textarea></div>`;
  v.innerHTML = `<a class="back" href="#/exams">→ النماذج</a><h2 class="page-title">${draft && isNew ? '🤖 راجعي نموذج الاختبار' : isNew ? '＋ نموذج اختبار' : '✏️ تعديل النموذج'}</h2>
    ${draft && isNew ? '<p class="box ai-note">✨ هذا ما استخرجه الذكاء الاصطناعي وحلّه — راجعي الإجابات (الإجابة الصحيحة دائماً أول خيار بعد السؤال) ثم احفظي.</p>' : ''}
    <div data-exform><div class="form-grid"><label>العنوان<input class="input" data-title value="${esc(l.title || '')}" placeholder="🎯 نموذج 15 — Jana's Friend"></label>
      <label>المرحلة<select class="input" data-grade>${CURR.map(c => `<option value="${esc(c.grade)}" ${c.grade === (l.grade || CURR[0]?.grade) ? 'selected' : ''}>${esc(c.grade)}</option>`).join('')}</select></label></div>
    <div class="code en" dir="ltr">question | correct answer | wrong 1 | wrong 2 | wrong 3</div>
    <div data-reads>${reading.map(rBlock).join('')}</div><button class="btn ghost sm" data-addr>＋ قطعة قراءة أخرى</button>
    ${['grammar', 'vocabulary', 'spelling'].map(s => `<div class="box"><b>${SKILL_AR[s]}</b><textarea class="input en" dir="ltr" rows="6" data-sk="${s}">${esc(questionsToText(qOf(s)))}</textarea></div>`).join('')}
    <div class="box"><b>📝 التعبير</b> <span class="muted small">(كل موضوع في سطر)</span><textarea class="input en" dir="ltr" rows="3" data-writing>${esc((ex.writing || []).join('\n'))}</textarea></div>
    <details class="box"><summary>🖼️ كلمات النموذج (للألعاب — اختياري) — ${l.words?.length || 0}</summary><textarea class="input en" dir="ltr" rows="5" data-words>${esc(wordsToText(l.words || []))}</textarea></details>
    </div><div class="preview-modes muted small" data-cnt></div>
    ${isNew && state.me.role === 'admin' ? '<label class="check box"><input type="checkbox" data-allsch> 🏫 أضيفيه لكل المدارس (نسخة لكل مدرسة)</label>' : ''}
    <div class="row"><button class="btn big" data-save>💾 حفظ النموذج</button>${!isNew ? '<button class="btn ghost danger-t" data-del>🗑️ حذف</button>' : ''}</div>`;
  const read = () => {
    const reading = $$('.r-block', v).map(b => ({ passage: $('[data-pass]', b).value.trim(), questions: parseQuestions($('[data-rq]', b).value) })).filter(r => r.passage || r.questions.length);
    const questions = ['grammar', 'vocabulary', 'spelling'].flatMap(s => parseQuestions($(`[data-sk="${s}"]`, v).value).map(q => ({ ...q, skill: s })));
    const writing = $('[data-writing]', v).value.split('\n').map(x => x.trim()).filter(Boolean);
    return { words: parseWords($('[data-words]', v).value), extras: { ...ex, exam: true, reading, questions, writing, riddles: ex.riddles || [] } };
  };
  const upd = () => { const r = read(); const n = r.extras.questions.length + r.extras.reading.reduce((a, x) => a + x.questions.length, 0);
    $('[data-cnt]', v).textContent = `${n} سؤال • ${r.extras.reading.length} قطعة قراءة • ${r.extras.writing.length} موضوع تعبير • ${r.words.length} كلمة`; };
  const form = $('[data-exform]', v); form.oninput = upd; upd();
  $('[data-addr]', v).onclick = () => { $('[data-reads]', v).insertAdjacentHTML('beforeend', rBlock({ passage: '', questions: [] }, $$('.r-block', v).length)); };
  $('[data-save]', v).onclick = async (e) => {
    const { words, extras } = read(); let title = $('[data-title]', v).value.trim();
    if (!title) return toast('اكتبي عنوان النموذج', 'err');
    const n = extras.questions.length + extras.reading.reduce((a, x) => a + x.questions.length, 0); if (n < 3) return toast('أضيفي 3 أسئلة على الأقل', 'err');
    if (!title.startsWith('🎯')) title = '🎯 ' + title;
    const obj = { ...(isNew ? {} : { id: l.id }), school_id: state.schoolId, title, unit: 'الاستعداد للاختبار النهائي', class_id: null, words, extras, grade: $('[data-grade]', v).value, unit_no: null, shared: false };
    e.target.disabled = true;
    try { await saveToSchools(obj, $('[data-allsch]', v)?.checked); toast('تم حفظ النموذج ✅', 'ok'); go('exams'); } catch (er) { toast(er.message, 'err'); e.target.disabled = false; }
  };
  const d = $('[data-del]', v); if (d) d.onclick = async () => { if (!await confirmBox('حذف النموذج؟', 'حذف')) return; await db.deleteWordList(l.id); go('exams'); };
}

// ============== الذكاء الاصطناعي: من ملف إلى ألعاب ==============
export async function viewTAI(v, params = {}) {
  const preset = state.listPreset; state.listPreset = null;
  let mode = params.mode === 'exam' ? 'exam' : 'unit';
  const CURR = CONFIG.CURRICULUM || [];
  v.innerHTML = `<a class="back" href="#/t/lists">→ القوائم</a><h2 class="page-title">🤖 الذكاء الاصطناعي: من ملف إلى محتوى</h2>
    <div class="seg" data-mode><button data-v="unit" class="${mode === 'unit' ? 'on' : ''}">📚 محتوى وحدة</button><button data-v="exam" class="${mode === 'exam' ? 'on' : ''}">🎯 نموذج اختبار</button></div>
    <p class="muted" data-help></p>
    ${preset ? `<p class="box ai-note">📍 سيُضاف إلى: ${esc(preset.grade)} — Unit ${preset.unit_no}</p>` : ''}
    <label class="drop big-drop"><input type="file" accept="application/pdf,image/*" hidden data-file><span class="drop-ic">📄</span><span data-fname>اختاري ملف PDF أو صورة (حتى 4 ميجا)</span></label>
    <details class="box"><summary>أو الصقي نصاً بدلاً من الملف</summary><textarea class="input en" dir="ltr" rows="6" data-text placeholder="Paste the lesson text or word list here..."></textarea></details>
    <div class="form-grid"><label>المرحلة<select class="input" data-grade>${CURR.map(c => `<option value="${esc(c.grade)}" ${c.grade === preset?.grade ? 'selected' : ''}>${esc(c.grade)} — ${esc(c.book)}</option>`).join('')}</select></label>
      <label data-unitwrap>الوحدة<select class="input" data-unitno></select></label></div>
    <div data-unitopts><label class="check"><input type="checkbox" value="riddles" checked> 🧠 اصنع ألغازاً</label>
      <label class="check"><input type="checkbox" value="questions" checked> ❓ اصنع أسئلة اختيار (ويحل أسئلة الملف)</label></div>
    <button class="btn big" data-go>✨ حوّليه الآن</button><div class="ai-progress hidden"><div class="spin"></div><span>جارٍ قراءة الملف…</span></div>`;
  const gSel = $('[data-grade]', v), uSel = $('[data-unitno]', v);
  const fillUnits = () => { const n = CURR.find(c => c.grade === gSel.value)?.units || 8; uSel.innerHTML = Array.from({ length: n }, (_, i) => `<option value="${i + 1}" ${preset?.unit_no === i + 1 ? 'selected' : ''}>Unit ${i + 1}</option>`).join(''); };
  gSel.onchange = fillUnits; fillUnits();
  const drawMode = () => { $$('[data-mode] button', v).forEach(b => b.classList.toggle('on', b.dataset.v === mode));
    $('[data-help]', v).textContent = mode === 'exam'
      ? 'ارفعي نموذج اختبار نهائي أو مركزي (بإجابة أو بدونها): يستخرج قطعة القراءة وأسئلتها، والقواعد والمفردات والإملاء، وموضوع التعبير، ويحلّ الأسئلة — ويصير نموذجاً في قسم «الاستعداد للاختبارات».'
      : 'ارفعي صفحة كلمات أو ورقة عمل أو اختباراً قصيراً لوحدة: يستخرج الكلمات ومعانيها وجملاً وتصنيفات (لكل الألعاب)، ويصنع ألغازاً وأسئلة ويحلّ أسئلة الملف — وتنحفظ كقسم داخل الوحدة.';
    $('[data-unitwrap]', v).classList.toggle('hidden', mode === 'exam' || !!preset); $('[data-unitopts]', v).classList.toggle('hidden', mode === 'exam'); };
  $$('[data-mode] button', v).forEach(b => b.onclick = () => { mode = b.dataset.v; drawMode(); }); drawMode();
  let file = null;
  $('[data-file]', v).onchange = (e) => { file = e.target.files[0] || null;
    if (file && file.size > 4 * 1024 * 1024) { toast('الملف أكبر من 4 ميجا — قسّميه أو صوّري صفحات منه', 'err'); file = null; }
    $('[data-fname]', v).textContent = file ? '✅ ' + file.name : 'اختاري ملف PDF أو صورة'; };
  $('[data-go]', v).onclick = async (e) => {
    const text = $('[data-text]', v).value.trim(); if (!file && !text) return toast('اختاري ملفاً أو الصقي نصاً', 'err');
    const wants = $$('[data-unitopts] input', v).filter(x => x.checked).map(x => x.value);
    const grade = gSel.value; const cur = CURR.find(c => c.grade === grade);
    e.target.disabled = true; const pr = $('.ai-progress', v); pr.classList.remove('hidden');
    try {
      const r = await db.aiGenerate({ file, text, level: `${grade} (${cur?.book || ''})`, wants, mode }, n => { $('span', pr).textContent = `✨ يكتب… (${n} حرف)`; });
      const okQ = q => q && q.q && q.answer && (q.options || []).length >= 2 && q.options.includes(q.answer);
      if (mode === 'exam') {
        const reading = (r.reading || []).map(x => ({ passage: x.passage || '', questions: (x.questions || []).filter(okQ) })).filter(x => x.passage || x.questions.length);
        const questions = (r.questions || []).filter(okQ).map(q => ({ ...q, skill: ['grammar', 'vocabulary', 'spelling'].includes(q.skill) ? q.skill : 'grammar' }));
        if (!questions.length && !reading.length) throw new Error('لم أجد أسئلة في الملف');
        const nExams = (await db.listWordLists({ school_id: state.schoolId, grade })).filter(l => l.extras?.exam).length;
        viewTExamEdit(v, { id: 'new' }, { title: `🎯 نموذج ${nExams + 1} — ${r.title || 'Exam'}`, grade, words: (r.words || []).filter(w => w.en),
          extras: { exam: true, reading, questions, writing: (r.writing || []).filter(Boolean), riddles: [] } });
      } else {
        const words = (r.words || []).filter(w => w.en);
        if (!words.length) throw new Error('لم أجد كلمات إنجليزية في الملف');
        viewTListEdit(v, { id: 'new' }, { title: r.title || '', unit: r.unit || '', class_id: null, words, grade, unit_no: preset?.unit_no || +uSel.value,
          extras: { riddles: (r.riddles || []).filter(x => x.clue && x.answer), questions: (r.questions || []).filter(okQ) } });
      }
      window.scrollTo(0, 0);
    } catch (er) { toast(er.message, 'err'); e.target.disabled = false; pr.classList.add('hidden'); }
  };
}

// ============== الاختبارات والمهام ==============
export async function viewTActivities(v) {
  const sid = state.schoolId;
  const [acts, lists, att, studs] = await Promise.all([db.listActivities({ school_id: sid }), db.listWordLists({ school_id: sid }), db.listAttempts({ school_id: sid }), db.listProfiles({ school_id: sid, role: 'student' })]);
  v.innerHTML = `<div class="row between"><h2 class="page-title">📝 الاختبارات والمهام</h2><button class="btn" data-new>＋ جديد</button></div>
    ${acts.map(a => { const done = new Set(att.filter(x => x.activity_id === a.id).map(x => x.student_id)); const target = studs.filter(s => !a.class_id || s.class_id === a.class_id).length;
      return `<div class="act-card"><div class="act-ic">${a.kind === 'test' ? '📝' : '✏️'}</div><div class="grow"><b>${esc(a.title)}</b>
        <div class="muted small">${a.class_id ? 'فصل ' + esc(className(a.class_id)) : 'كل الفصول'} • ${esc(lists.find(l => l.id === a.list_id)?.title || '')} • ${a.types.map(t => MODES[t]?.icon).join('')} ${a.due_date ? '• حتى ' + a.due_date : ''}</div>
        <div class="mini-bar"><div style="width:${target ? done.size / target * 100 : 0}%"></div></div><small class="muted">أنجزت ${done.size} من ${target}</small></div>
        <div class="col-btns"><button class="btn sm" data-res="${a.id}">النتائج</button><a class="btn sm ghost" href="#/activity/${a.id}">👁️</a><button class="btn sm ghost danger-t" data-del="${a.id}">🗑️</button></div></div>`; }).join('')
      || empty('📝', 'أنشئي اختباراً أو ورقة عمل تفاعلية من قوائم الكلمات')}`;
  $('[data-new]', v).onclick = () => newActivity(lists, () => viewTActivities(v));
  $$('[data-del]', v).forEach(b => b.onclick = async () => { if (!await confirmBox('حذف المهمة؟', 'حذف')) return; await db.deleteActivity(b.dataset.del); viewTActivities(v); });
  $$('[data-res]', v).forEach(b => b.onclick = () => {
    const a = acts.find(x => x.id === b.dataset.res); const rows = studs.filter(s => !a.class_id || s.class_id === a.class_id).map(s => {
      const xs = att.filter(x => x.activity_id === a.id && x.student_id === s.id); const best = xs.sort((p, q) => pct(q) - pct(p))[0]; return { s, best, n: xs.length }; })
      .sort((p, q) => (q.best ? pct(q.best) : -1) - (p.best ? pct(p.best) : -1));
    const avg = rows.filter(r => r.best).reduce((t, r, _, arr) => t + pct(r.best) / arr.length, 0);
    modal(`<h3>📊 ${esc(a.title)}</h3><p class="muted">متوسط الفصل: <b>${Math.round(avg)}%</b></p><div class="table-wrap"><table class="tbl"><tr><th>الطالبة</th><th>الفصل</th><th>الدرجة</th><th>محاولات</th><th>التاريخ</th></tr>
      ${rows.map(r => `<tr><td>${esc(r.s.full_name)}</td><td>${esc(className(r.s.class_id))}</td><td>${r.best ? `<span class="score-pill ${pct(r.best) >= 70 ? 'g' : pct(r.best) >= 40 ? 'y' : 'r'}"><span class="en">${r.best.score}/${r.best.total}</span></span>` : '<span class="muted">لم تبدأ</span>'}</td><td>${r.n}</td><td>${r.best ? fmtDate(r.best.created_at, true) : ''}</td></tr>`).join('')}</table></div>`, { wide: true });
  });
}

function newActivity(lists, done) {
  if (!lists.length) return toast('أنشئي قائمة كلمات أولاً', 'err');
  const m = modal(`<h3>＋ اختبار / مهمة جديدة</h3>
    <div class="seg" data-kind><button data-v="test" class="on">📝 اختبار (محاولة واحدة)</button><button data-v="practice">✏️ ورقة عمل تفاعلية</button></div>
    <label>العنوان<input class="input" data-title placeholder="اختبار الوحدة الأولى"></label>
    <label>قائمة الكلمات<select class="input" data-list>${lists.map(l => `<option value="${l.id}">${esc(l.title)}</option>`).join('')}</select></label>
    <label>الفصل<select class="input" data-cls><option value="">كل الفصول</option>${state.classes.map(c => `<option value="${c.id}">${esc(className(c.id))}</option>`).join('')}</select></label>
    <label>أنواع الأسئلة</label><div class="types"></div>
    <div class="form-grid"><label>عدد الأسئلة<input class="input" type="number" min="3" max="40" value="10" data-n></label><label>آخر موعد (اختياري)<input class="input" type="date" data-due></label></div>
    <button class="btn big" data-save>حفظ ونشر للطالبات</button>`, { wide: true });
  let kind = 'test';
  $$('[data-kind] button', m.el).forEach(b => b.onclick = () => { $$('[data-kind] button', m.el).forEach(x => x.classList.toggle('on', x === b)); kind = b.dataset.v; });
  const drawTypes = () => { const l = lists.find(x => x.id === $('[data-list]', m.el).value); const ok = availableModes(l.words, l.extras).filter(t => t !== 'speed');
    $('.types', m.el).innerHTML = ok.map(t => `<label class="check"><input type="checkbox" value="${t}" ${['meaning', 'sentence', 'match', 'translate'].includes(t) ? 'checked' : ''}> ${MODES[t].icon} ${MODES[t].title}</label>`).join(''); };
  $('[data-list]', m.el).onchange = drawTypes; drawTypes();
  $('[data-save]', m.el).onclick = async () => {
    const title = $('[data-title]', m.el).value.trim(); const types = $$('.types input', m.el).filter(x => x.checked).map(x => x.value);
    if (!title) return toast('اكتبي العنوان', 'err'); if (!types.length) return toast('اختاري نوعاً واحداً على الأقل', 'err');
    try { await db.saveActivity({ school_id: state.schoolId, class_id: $('[data-cls]', m.el).value || null, list_id: $('[data-list]', m.el).value, kind, title, types,
      question_count: Math.max(3, Math.min(40, +$('[data-n]', m.el).value || 10)), due_date: $('[data-due]', m.el).value || null });
      toast('تم النشر ✅', 'ok'); m.close(); done(); } catch (e) { toast(e.message, 'err'); }
  };
}

// ============== التسجيلات الصوتية ==============
export async function viewTRecordings(v) {
  const [recs, studs] = await Promise.all([db.listRecordings({ school_id: state.schoolId }), db.listProfiles({ school_id: state.schoolId, role: 'student' })]);
  const name = id => studs.find(s => s.id === id)?.full_name || ''; let showAll = false;
  v.innerHTML = `<h2 class="page-title">🎙️ تسجيلات النطق</h2><div class="seg"><button class="on" data-v="new">بانتظار التقييم</button><button data-v="all">الكل</button></div><div class="recs"></div>`;
  const draw = () => {
    const list = recs.filter(r => showAll || !r.stars);
    $('.recs', v).innerHTML = list.map(r => `<div class="rec card" data-id="${r.id}"><div class="row between"><div><b>${esc(name(r.student_id))}</b> <small class="muted">${esc(className(r.class_id))} • ${fmtDate(r.created_at, true)}</small></div>
      <button class="btn sm ghost" data-say="${esc(r.word)}">🔊 <span class="en">${esc(r.word)}</span></button></div>
      <audio controls preload="none" data-path="${esc(r.audio_path)}"></audio>
      <div class="stars-pick">${[1, 2, 3].map(n => `<button data-star="${n}" class="${(r.stars || 0) >= n ? 'on' : ''}">⭐</button>`).join('')}</div>
      <div class="row"><input class="input" placeholder="ملاحظة للطالبة (اختياري)" value="${esc(r.feedback || '')}" data-fb><button class="btn" data-ok>${r.stars ? 'تحديث' : 'تقييم'}</button></div></div>`).join('')
      || empty('🎉', 'لا توجد تسجيلات تنتظر التقييم');
    hydrateMedia(v);
    $$('[data-say]', v).forEach(b => b.onclick = () => speak(b.dataset.say));
    $$('.rec.card', v).forEach(card => { const r = recs.find(x => x.id === card.dataset.id); let stars = r.stars || 0;
      $$('[data-star]', card).forEach(b => b.onclick = () => { stars = +b.dataset.star; $$('[data-star]', card).forEach(x => x.classList.toggle('on', +x.dataset.star <= stars)); });
      $('[data-ok]', card).onclick = async () => { if (!stars) return toast('اختاري عدد النجوم', 'err');
        await db.reviewRecording(r.id, { stars, feedback: $('[data-fb]', card).value.trim() || null }); const first = !r.stars; r.stars = stars; toast(first ? `تم التقييم (+${stars * 5} نقطة للطالبة)` : 'تم التحديث', 'ok'); draw(); };
    });
  };
  $$('.seg button', v).forEach(b => b.onclick = () => { $$('.seg button', v).forEach(x => x.classList.toggle('on', x === b)); showAll = b.dataset.v === 'all'; draw(); });
  draw();
}

// ============== الإدارة العامة ==============
export async function viewAdmin(v) {
  const [schools, profiles] = await Promise.all([db.listSchools(), db.listProfiles({ role: ['pending', 'teacher', 'admin'] })]);
  const pending = profiles.filter(p => p.role === 'pending'); const staff = profiles.filter(p => p.role !== 'pending');
  const sName = id => schools.find(s => s.id === id)?.name || '—';
  v.innerHTML = `<h2 class="page-title">⚙️ الإدارة العامة</h2>
    <div class="row between"><h3 class="sec-title">🏫 المدارس (${schools.length})</h3><button class="btn" data-adds>＋ مدرسة</button></div>
    <div class="table-wrap"><table class="tbl"><tr><th>المدرسة</th><th>المنسّقة</th><th>المديرة</th><th>معلمات</th><th></th></tr>${schools.map(s => `<tr><td>${esc(s.icon || '🏫')} <b>${esc(s.name)}</b> ${s.id === state.schoolId ? '<span class="pill">تديرينها الآن</span>' : ''}<br><small class="muted">${esc(s.region || '')}</small></td>
      <td>${esc(s.coordinator || '—')}</td><td>${esc(s.principal || '—')}</td><td>${staff.filter(p => p.school_id === s.id).length}</td>
      <td class="nowrap"><button class="btn sm" data-use="${s.id}">إدارتها</button><button class="btn sm ghost" data-edit="${s.id}">✏️</button><button class="btn sm ghost danger-t" data-dels="${s.id}">🗑️</button></td></tr>`).join('')}</table></div>
    ${schools.length ? '' : empty('🏫', 'أضيفي مدرستك الأولى والمدارس المشاركة')}
    <h3 class="sec-title">⏳ طلبات تسجيل المعلمات ${pending.length ? `<span class="pill">${pending.length}</span>` : ''}</h3>
    ${pending.map(p => `<div class="act-card"><div class="grow"><b>${esc(p.full_name)}</b><div class="muted small">${esc(sName(p.school_id))} • ${fmtDate(p.created_at)}</div></div>
      <select class="input sm" data-sch="${p.id}">${schools.map(s => `<option value="${s.id}" ${s.id === p.school_id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
      <button class="btn sm" data-ok="${p.id}">قبول ✓</button><button class="btn sm ghost danger-t" data-no="${p.id}">رفض</button></div>`).join('') || '<p class="muted">لا توجد طلبات</p>'}
    <h3 class="sec-title">👩‍🏫 المعلمات</h3>
    <div class="table-wrap"><table class="tbl"><tr><th>الاسم</th><th>المدرسة</th><th>الدور</th><th></th></tr>${staff.map(p => `<tr><td>${esc(p.full_name)}</td><td>${esc(sName(p.school_id))}</td>
      <td>${p.role === 'admin' ? 'مديرة عامة' : 'معلمة'}</td><td>${p.id === state.me.id ? '' : `<button class="btn sm ghost" data-role="${p.id}">${p.role === 'admin' ? 'جعلها معلمة' : 'جعلها مديرة'}</button>`}</td></tr>`).join('')}</table></div>`;
  $('[data-adds]', v).onclick = () => schoolForm(null, async (o) => { const sc = await db.addSchool(o);
    if (!state.me.school_id) { await db.updateProfile(state.me.id, { school_id: sc.id }); localStorage.setItem('ew_admin_school', sc.id); location.reload(); return; } viewAdmin(v); });
  $$('[data-edit]', v).forEach(b => b.onclick = () => schoolForm(schools.find(x => x.id === b.dataset.edit), async (o) => { await db.updateSchool(b.dataset.edit, o);
    if (b.dataset.edit === state.schoolId) Object.assign(state.school, o); viewAdmin(v); }));
  $$('[data-use]', v).forEach(b => b.onclick = () => { localStorage.setItem('ew_admin_school', b.dataset.use); location.hash = '#/home'; location.reload(); });
  $$('[data-dels]', v).forEach(b => b.onclick = async () => { if (!await confirmBox('حذف المدرسة بكل فصولها وبياناتها؟ لا يمكن التراجع!', 'حذف نهائي')) return; await db.deleteSchool(b.dataset.dels); viewAdmin(v); });
  $$('[data-ok]', v).forEach(b => b.onclick = async () => { await db.updateProfile(b.dataset.ok, { role: 'teacher', school_id: $(`[data-sch="${b.dataset.ok}"]`, v).value }); toast('تم القبول ✅', 'ok'); viewAdmin(v); });
  $$('[data-no]', v).forEach(b => b.onclick = async () => { if (!await confirmBox('رفض الطلب وحذفه؟', 'رفض')) return; await db.deleteProfile(b.dataset.no); viewAdmin(v); });
  $$('[data-role]', v).forEach(b => b.onclick = async () => { const p = staff.find(x => x.id === b.dataset.role); await db.updateProfile(p.id, { role: p.role === 'admin' ? 'teacher' : 'admin' }); viewAdmin(v); });
}

function schoolForm(sc, onSave) {
  sc = sc || {}; const icons = ['🏫', '🌿', '🌸', '⭐', '🌙', '🌻', '💎', '🦋', '🌈', '📚'];
  const m = modal(`<h3>${sc.id ? '✏️ تعديل المدرسة' : '＋ مدرسة جديدة'}</h3>
    <label>اسم المدرسة<input class="input" data-f="name" value="${esc(sc.name || '')}" placeholder="المتوسطة التاسعة"></label>
    <label>المنطقة / المدينة<input class="input" data-f="region" value="${esc(sc.region || '')}" placeholder="بريدة"></label>
    <label>اسم المنسّقة<input class="input" data-f="coordinator" value="${esc(sc.coordinator || '')}" placeholder="أ. ..."></label>
    <label>اسم مديرة المدرسة<input class="input" data-f="principal" value="${esc(sc.principal || '')}" placeholder="أ. ..."></label>
    <label>معلمات اللغة الإنجليزية (اختياري)<input class="input" data-f="teachers" value="${esc(sc.teachers || '')}" placeholder="أ. ... ، أ. ..."></label>
    <label>الأيقونة</label><div class="icons">${icons.map(i => `<button type="button" class="ic-pick ${i === (sc.icon || '🏫') ? 'on' : ''}" data-i="${i}">${i}</button>`).join('')}</div>
    <button class="btn big" data-save>حفظ</button>`);
  let icon = sc.icon || '🏫';
  $$('[data-i]', m.el).forEach(b => b.onclick = () => { icon = b.dataset.i; $$('[data-i]', m.el).forEach(x => x.classList.toggle('on', x === b)); });
  $('[data-save]', m.el).onclick = async (e) => {
    const o = { icon }; $$('[data-f]', m.el).forEach(i => o[i.dataset.f] = i.value.trim() || null);
    if (!o.name) return toast('اكتبي اسم المدرسة', 'err'); e.target.disabled = true;
    try { await onSave(o); m.close(); toast('تم الحفظ ✅', 'ok'); } catch (er) { toast(er.message, 'err'); e.target.disabled = false; }
  };
}

// ============== الإعلانات ==============
export async function viewTAnnouncements(v) {
  const anns = await db.listAnnouncements({ school_id: state.schoolId });
  const icons = ['📢', '🎉', '⭐', '📅', '🏆', '📝', '⚠️', '💡'];
  v.innerHTML = `<div class="row between"><h2 class="page-title">📢 لوحة الإعلانات</h2><button class="btn" data-new>＋ إعلان جديد</button></div>
    <p class="muted small">تظهر الإعلانات أعلى الصفحة الرئيسية للطالبات (لكل المدرسة أو لفصل محدد).</p>
    ${anns.map(a => `<div class="ann"><span class="a-ic">${esc(a.icon || '📢')}</span><div class="grow"><b>${esc(a.title)}</b>${a.body ? `<p>${esc(a.body)}</p>` : ''}
      <small>${a.class_id ? 'فصل ' + esc(className(a.class_id)) : 'كل المدرسة'} • ${fmtDate(a.created_at, true)}</small></div><button class="btn-icon" data-del="${a.id}" title="حذف">🗑️</button></div>`).join('') || empty('📢', 'لا توجد إعلانات بعد')}`;
  $('[data-new]', v).onclick = () => {
    const m = modal(`<h3>＋ إعلان جديد</h3><label>العنوان<input class="input" data-t maxlength="100" placeholder="اختبار الوحدة الثانية يوم الأحد"></label>
      <label>التفاصيل (اختياري)<textarea class="input" rows="3" data-b maxlength="600"></textarea></label>
      <label>لمن؟<select class="input" data-c><option value="">كل المدرسة</option>${state.classes.map(c => `<option value="${c.id}">${esc(className(c.id))}</option>`).join('')}</select></label>
      <label>الأيقونة</label><div class="icons">${icons.map((i, k) => `<button type="button" class="ic-pick ${k ? '' : 'on'}" data-i="${i}">${i}</button>`).join('')}</div>
      <button class="btn big" data-save>نشر الإعلان</button>`);
    let icon = '📢';
    $$('[data-i]', m.el).forEach(b => b.onclick = () => { icon = b.dataset.i; $$('[data-i]', m.el).forEach(x => x.classList.toggle('on', x === b)); });
    $('[data-save]', m.el).onclick = async () => { const title = $('[data-t]', m.el).value.trim(); if (!title) return toast('اكتبي عنوان الإعلان', 'err');
      try { await db.addAnnouncement({ school_id: state.schoolId, class_id: $('[data-c]', m.el).value || null, title, body: $('[data-b]', m.el).value.trim() || null, icon }); m.close(); toast('تم النشر ✅', 'ok'); viewTAnnouncements(v); } catch (e) { toast(e.message, 'err'); } };
  };
  $$('[data-del]', v).forEach(b => b.onclick = async () => { if (!await confirmBox('حذف الإعلان؟', 'حذف')) return; await db.deleteAnnouncement(b.dataset.del); viewTAnnouncements(v); });
}

// ============== مكتبة المدارس (محتوى مشترك) ==============
export async function viewTLibrary(v) {
  const [lists, schools] = await Promise.all([db.listSharedLists({ exclude: state.schoolId }), db.listSchools()]);
  const sc = id => schools.find(s => s.id === id) || {};
  const CURR = CONFIG.CURRICULUM || [];
  v.innerHTML = `<h2 class="page-title">📚 مكتبة المدارس</h2><p class="muted small">قوائم شاركتها مدارس Englo الأخرى — انسخي أي قائمة لمدرستك بضغطة، وعدّليها كما تريدين. لمشاركة قوائمك: فعّلي «مشاركة في مكتبة المدارس» عند تعديل القائمة.</p>
    <div class="cards-grid">${lists.map(l => `<div class="list-card lib"><div class="lc-top"><span class="lc-ic">${esc(sc(l.school_id).icon || '🏫')}</span><span class="muted small">${l.grade ? esc(l.grade) + ' • Unit ' + l.unit_no : esc(l.unit || '')}</span></div>
      <b>${esc(l.title)}</b><div class="muted small">${l.words.length} كلمة${l.extras?.riddles?.length ? ` • ${l.extras.riddles.length} لغز` : ''}${l.extras?.questions?.length ? ` • ${l.extras.questions.length} سؤال` : ''}</div>
      <small class="muted">من ${esc(sc(l.school_id).name || '')}${sc(l.school_id).coordinator ? ' • إعداد: ' + esc(sc(l.school_id).coordinator) : ''}</small>
      <button class="btn sm" data-copy="${l.id}">📥 نسخ لمدرستي</button></div>`).join('') || empty('📚', 'لم تشارك المدارس الأخرى قوائم بعد')}</div>`;
  $$('[data-copy]', v).forEach(b => b.onclick = () => {
    const l = lists.find(x => x.id === b.dataset.copy);
    const m = modal(`<h3>📥 نسخ «${esc(l.title)}»</h3><label>إلى المرحلة<select class="input" data-g><option value="">— بدون —</option>${CURR.map(c => `<option ${c.grade === l.grade ? 'selected' : ''}>${esc(c.grade)}</option>`).join('')}</select></label>
      <label>الوحدة<select class="input" data-u>${Array.from({ length: 8 }, (_, i) => `<option value="${i + 1}" ${l.unit_no === i + 1 ? 'selected' : ''}>Unit ${i + 1}</option>`).join('')}</select></label>
      <button class="btn big" data-ok>نسخ</button>`);
    $('[data-ok]', m.el).onclick = async () => { const g = $('[data-g]', m.el).value;
      try { await db.saveWordList({ school_id: state.schoolId, title: l.title, unit: l.unit, words: l.words, extras: l.extras || {}, grade: g || null, unit_no: g ? +$('[data-u]', m.el).value : null, shared: false });
        m.close(); toast('تم النسخ لمدرستك ✅', 'ok'); } catch (e) { toast(e.message, 'err'); } };
  });
}
