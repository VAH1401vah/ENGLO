// التفاعل بين المدارس: المسابقات + كأس المدارس + نجمات Englo + قاعة التكريم + الشهادات
import { db } from './db.js';
import { CONFIG } from './config.js';
import { $, $$, esc, toast, empty, modal, confirmBox, fmtDate, weekStart } from './ui.js';
import { state, isStaff, go, showCertificate } from './core.js';
import { MODES, availableModes, generateMixed, runQuiz } from './activities.js';
import { confetti } from './speech.js';

const isAdmin = () => state.me?.role === 'admin';
const nowIso = () => new Date().toISOString();
const statusOf = c => { const t = nowIso(); return t < c.starts_at ? 'soon' : t > c.ends_at ? 'ended' : 'live'; };
const STATUS = { soon: ['⏳', 'قريباً'], live: ['🟢', 'جارية الآن'], ended: ['🏁', 'انتهت'] };
const fmtDT = iso => new Date(iso).toLocaleString('ar-SA-u-ca-gregory', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const MEDALS = ['🥇', '🥈', '🥉'];
const myGradeOf = () => state.classes.find(c => c.id === state.me?.class_id)?.grade || null;
const forMe = c => isStaff(state.me) || !c.grade || c.grade === myGradeOf();

// بطاقة المسابقة الجارية في رئيسية الطالبة
export async function contestCard() {
  const [cs, mine] = await Promise.all([db.listCompetitions(), db.myEntries()]);
  const live = cs.filter(c => statusOf(c) === 'live' && forMe(c) && !mine.some(e => e.competition_id === c.id));
  if (!live.length) return '';
  const c = live[0];
  return `<a class="contest-card" href="#/contest/${c.id}"><span class="cc-ic">${esc(c.icon || '⚔️')}</span><div class="grow"><small>⚔️ مسابقة بين مدارس Englo</small><b>${esc(c.title)}</b>
    <small>تنتهي ${fmtDT(c.ends_at)}</small></div><span class="btn sm">شاركي</span></a>`;
}

// ======== قائمة المسابقات ========
export async function viewContests(v) {
  const [cs, mine] = await Promise.all([db.listCompetitions(), isStaff(state.me) ? [] : db.myEntries()]);
  const list = cs.filter(forMe);
  v.innerHTML = `<div class="row between"><h2 class="page-title">⚔️ مسابقات المدارس</h2>${isAdmin() ? '<button class="btn" data-new>＋ مسابقة جديدة</button>' : ''}</div>
    <p class="muted small">مسابقات تجمع طالبات مدارس Englo — لكل طالبة محاولة واحدة، والترتيب حسب النسبة ثم السرعة.</p>
    ${list.map(c => { const st = statusOf(c); const done = mine.find(e => e.competition_id === c.id);
      return `<a class="act-card" href="#/contest/${c.id}"><div class="act-ic">${esc(c.icon || '⚔️')}</div><div class="grow"><b>${esc(c.title)}</b>
        <div class="muted small">${STATUS[st][0]} ${STATUS[st][1]} • ${c.grade ? esc(c.grade) : 'كل المراحل'} • ${c.question_count} سؤال</div>
        <div class="muted small">${fmtDT(c.starts_at)} ← ${fmtDT(c.ends_at)}</div></div>
        ${done ? `<span class="score-pill">${Math.round(done.score / (done.total || 1) * 100)}%</span>` : st === 'live' && !isStaff(state.me) ? '<span class="go">شاركي ←</span>' : ''}</a>`; }).join('') || empty('⚔️', isAdmin() ? 'أنشئي أول مسابقة بين المدارس' : 'لا توجد مسابقات حالياً')}`;
  const n = $('[data-new]', v); if (n) n.onclick = () => contestForm(() => viewContests(v));
}

async function contestForm(done) {
  const lists = await db.listWordLists({ school_id: state.schoolId });
  if (!lists.length) return toast('أضيفي قائمة كلمات أولاً — المسابقة تُبنى منها', 'err');
  const d = new Date(); const pad = x => String(x).padStart(2, '0'); const loc = dt => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  const end = new Date(d.getTime() + 7 * 864e5);
  const icons = ['⚔️', '🏆', '🚀', '🌟', '🧠', '🎯', '🔥', '👑'];
  const m = modal(`<h3>＋ مسابقة بين المدارس</h3>
    <label>العنوان<input class="input" data-t placeholder="تحدي كلمات المهن"></label>
    <label>وصف قصير (اختياري)<textarea class="input" rows="2" data-d></textarea></label>
    <div class="form-grid"><label>المرحلة<select class="input" data-g><option value="">كل المراحل</option>${(CONFIG.CURRICULUM || []).map(c => `<option>${esc(c.grade)}</option>`).join('')}</select></label>
      <label>من قائمة الكلمات<select class="input" data-l>${lists.map(l => `<option value="${l.id}">${esc(l.title)}</option>`).join('')}</select></label></div>
    <label>أنواع الأسئلة</label><div class="types"></div>
    <div class="form-grid"><label>عدد الأسئلة<input class="input" type="number" min="5" max="40" value="15" data-n></label>
      <label>تبدأ<input class="input" type="datetime-local" data-s value="${loc(d)}"></label><label>تنتهي<input class="input" type="datetime-local" data-e value="${loc(end)}"></label></div>
    <label>الأيقونة</label><div class="icons">${icons.map((i, k) => `<button type="button" class="ic-pick ${k ? '' : 'on'}" data-i="${i}">${i}</button>`).join('')}</div>
    <button class="btn big" data-save>نشر المسابقة لكل المدارس 🚀</button>`, { wide: true });
  let icon = '⚔️';
  $$('[data-i]', m.el).forEach(b => b.onclick = () => { icon = b.dataset.i; $$('[data-i]', m.el).forEach(x => x.classList.toggle('on', x === b)); });
  const drawTypes = () => { const l = lists.find(x => x.id === $('[data-l]', m.el).value); const ok = availableModes(l.words, l.extras).filter(t => !['speed', 'memory', 'balloon'].includes(t));
    $('.types', m.el).innerHTML = ok.map(t => `<label class="check"><input type="checkbox" value="${t}" ${['meaning', 'sentence', 'listen', 'quiz', 'truefalse'].includes(t) ? 'checked' : ''}> ${MODES[t].icon} ${MODES[t].title}</label>`).join(''); };
  $('[data-l]', m.el).onchange = drawTypes; drawTypes();
  $('[data-save]', m.el).onclick = async (e) => {
    const title = $('[data-t]', m.el).value.trim(); const types = $$('.types input', m.el).filter(x => x.checked).map(x => x.value);
    const l = lists.find(x => x.id === $('[data-l]', m.el).value);
    const s = new Date($('[data-s]', m.el).value), en = new Date($('[data-e]', m.el).value);
    if (!title) return toast('اكتبي العنوان', 'err'); if (!types.length) return toast('اختاري نوعاً واحداً على الأقل', 'err'); if (!(en > s)) return toast('موعد النهاية يجب أن يكون بعد البداية', 'err');
    e.target.disabled = true;
    try { await db.saveCompetition({ title, description: $('[data-d]', m.el).value.trim() || null, grade: $('[data-g]', m.el).value || null, icon, types,
        question_count: Math.max(5, Math.min(40, +$('[data-n]', m.el).value || 15)), starts_at: s.toISOString(), ends_at: en.toISOString(),
        content: { words: l.words, extras: l.extras || {}, source: l.title, school: state.school?.name || '' } });
      m.close(); toast('تم نشر المسابقة لكل المدارس ✅', 'ok'); done(); } catch (er) { toast(er.message, 'err'); e.target.disabled = false; }
  };
}

// ======== صفحة المسابقة ========
export async function viewContest(v, { id }) {
  const c = (await db.listCompetitions()).find(x => x.id === id); if (!c) return v.innerHTML = empty('🤷', 'المسابقة غير موجودة');
  const staff = isStaff(state.me); const st = statusOf(c);
  const mine = staff ? null : (await db.myEntries()).find(e => e.competition_id === id);
  const canSee = staff || mine || st === 'ended' || c.finalized;
  const res = canSee ? await db.competitionResults(id) : [];
  const bySchool = {}; res.forEach(r => { const k = r.school_name || '—'; (bySchool[k] ||= { icon: r.school_icon, n: 0, sum: 0 }); bySchool[k].n++; bySchool[k].sum += +r.pct; });
  const schools = Object.entries(bySchool).map(([name, x]) => ({ name, icon: x.icon, n: x.n, avg: Math.round(x.sum / x.n) })).sort((a, b) => b.avg - a.avg);
  v.innerHTML = `<a class="back" href="#/contests">→ المسابقات</a>
    <div class="intro-card contest-head"><div class="big-ic">${esc(c.icon || '⚔️')}</div><h2>${esc(c.title)}</h2>
      <p class="muted">${STATUS[st][0]} ${STATUS[st][1]} • ${c.grade ? esc(c.grade) : 'كل المراحل'} • ${c.question_count} سؤال</p>
      ${c.description ? `<p>${esc(c.description)}</p>` : ''}<p class="muted small">${fmtDT(c.starts_at)} ← ${fmtDT(c.ends_at)}${c.content?.school ? ` • إعداد: ${esc(c.content.school)}` : ''}</p>
      ${!staff && st === 'live' && !mine && forMe(c) ? '<button class="btn big" data-start>ابدئي المسابقة ⚔️</button><p class="muted small">⚠️ محاولة واحدة فقط — جاوبي بسرعة ودقة!</p>' : ''}
      ${mine ? `<div class="unlock">✅ شاركتِ: ${mine.score}/${mine.total} (${Math.round(mine.score / (mine.total || 1) * 100)}%)</div>` : ''}
      ${!canSee ? '<p class="muted">🔒 النتائج تظهر بعد مشاركتك أو بعد انتهاء المسابقة</p>' : ''}</div>
    ${canSee ? `<h3 class="sec-title">🏫 ترتيب المدارس</h3>
      ${schools.map((s, i) => `<div class="cup-row ${i === 0 ? 'first' : ''}"><span class="rk">${MEDALS[i] || i + 1}</span><span class="s-ic">${esc(s.icon || '🏫')}</span><div class="grow"><b>${esc(s.name)}</b><small>${s.n} مشاركة</small></div><b class="en">${s.avg}%</b></div>`).join('') || empty('🏫', 'لا مشاركات بعد')}
      <h3 class="sec-title">👑 أفضل الطالبات</h3>${resultsTable(res)}` : ''}
    ${isAdmin() ? `<div class="row wrap">${!c.finalized ? '<button class="btn" data-final>🎖️ اعتماد النتائج وتكريم الأوائل</button>' : '<span class="pill warn">🎖️ تم تكريم الأوائل</span>'}<button class="btn ghost danger-t" data-del>🗑️ حذف المسابقة</button></div>` : ''}`;
  const sb = $('[data-start]', v); if (sb) sb.onclick = () => playContest(v, c);
  const fb = $('[data-final]', v); if (fb) fb.onclick = async () => {
    const top = res.slice(0, 3); if (!top.length) return toast('لا توجد مشاركات', 'err');
    if (!await confirmBox(`تكريم ${top.length} من الأوائل وإضافتهن لقاعة التكريم؟`, 'تكريم')) return;
    try { for (const [i, r] of top.entries()) await db.addHonor({ student_id: r.student_id, kind: 'competition', competition_id: c.id, icon: MEDALS[i], title: `المركز ${['الأول', 'الثاني', 'الثالث'][i]} — ${c.title}`, reason: `${r.pct}% في مسابقة مدارس Englo` });
      await db.updateCompetition(c.id, { finalized: true }); confetti(); toast('تم التكريم 🎉', 'ok'); viewContest(v, { id }); } catch (e) { toast(e.message, 'err'); }
  };
  const db2 = $('[data-del]', v); if (db2) db2.onclick = async () => { if (!await confirmBox('حذف المسابقة ونتائجها؟', 'حذف')) return; await db.deleteCompetition(c.id); go('contests'); };
}

const resultsTable = (res) => res.length ? `<div class="table-wrap"><table class="tbl"><tr><th>#</th><th>الطالبة</th><th>المرحلة</th><th>المدرسة</th><th>النتيجة</th><th>الوقت</th></tr>
  ${res.slice(0, 30).map((r, i) => `<tr class="${r.student_id === state.me?.id ? 'me-row' : ''}"><td>${MEDALS[i] || i + 1}</td><td><b>${esc(r.full_name)}</b></td><td>${esc(r.grade || '')}</td><td>${esc(r.school_icon || '')} ${esc(r.school_name || '')}</td>
    <td><span class="score-pill ${r.pct >= 70 ? 'g' : r.pct >= 40 ? 'y' : 'r'}">${r.pct}%</span></td><td class="en">${r.duration_ms ? Math.round(r.duration_ms / 1000) + 's' : ''}</td></tr>`).join('')}</table></div>` : empty('👑', 'لا مشاركات بعد');

function playContest(v, c) {
  const qs = generateMixed(c.content?.words || [], c.types, c.question_count, c.content?.extras || {});
  if (!qs.length) return toast('محتوى المسابقة غير كافٍ', 'err');
  const t0 = Date.now(); v.classList.add('quiz-mode');
  runQuiz(v, qs, {
    onExit: () => { v.classList.remove('quiz-mode'); viewContest(v, { id: c.id }); },
    onFinish: async ({ score, total }) => {
      v.classList.remove('quiz-mode');
      try { await db.addEntry({ competition_id: c.id, score, total, duration_ms: Date.now() - t0 }); state.me = await db.getSession(); } catch (e) { toast(e.message, 'err'); }
      if (total && score / total >= 0.7) confetti(); viewContest(v, { id: c.id });
    },
  });
}

// ======== لوحات الشرف بين المدارس (تُعرض داخل صفحة الشرف) ========
export async function drawCup(box, period) {
  const rows = await db.schoolsCup({ since: period === 'week' ? weekStart() : null });
  box.innerHTML = `<p class="muted small center">الترتيب حسب <b>متوسط نقاط الطالبة</b> في كل مدرسة — حتى تتنافس المدارس بعدل مهما كان عددها 🏆</p>
    ${rows.map((r, i) => `<div class="cup-row ${i === 0 && r.avg_points ? 'first' : ''}"><span class="rk">${r.avg_points ? MEDALS[i] || i + 1 : '—'}</span><span class="s-ic">${esc(r.icon || '🏫')}</span>
      <div class="grow"><b>${esc(r.name)}</b><small>${r.students} طالبة • ${r.points} نقطة</small></div><div class="cup-avg"><b class="en">${r.avg_points ?? 0}</b><small>متوسط</small></div></div>`).join('') || empty('🏆', 'لا توجد بيانات بعد')}`;
}

export async function drawStars(box, period) {
  const grades = CONFIG.CURRICULUM || []; let grade = '';
  const draw = async () => {
    const rows = await db.globalLeaderboard({ since: period === 'week' ? weekStart() : null, grade: grade || null });
    $('.stars-list', box).innerHTML = `${period === 'week' && rows[0] ? `<div class="star-week">🌟 نجمة Englo للأسبوع: <b>${esc(rows[0].full_name)}</b><br><small>${esc(rows[0].grade || '')} • ${esc(rows[0].school_icon || '')} ${esc(rows[0].school_name || '')}</small></div>` : ''}
      ${rows.length ? `<div class="table-wrap"><table class="tbl"><tr><th>#</th><th>الطالبة</th><th>المرحلة</th><th>المدرسة</th><th>النقاط</th></tr>
      ${rows.map((r, i) => `<tr class="${r.student_id === state.me?.id ? 'me-row' : ''}"><td>${MEDALS[i] || i + 1}</td><td><b>${esc(r.full_name)}</b></td><td>${esc(r.grade || '')}${r.class_name ? ` <small class="muted">${esc(r.class_name)}</small>` : ''}</td>
        <td>${esc(r.school_icon || '')} ${esc(r.school_name || '')}</td><td class="en"><b>${r.points}</b></td></tr>`).join('')}</table></div>` : empty('🌱', 'لا توجد نقاط بعد')}`;
  };
  box.innerHTML = `<select class="input sm" data-gr><option value="">كل المراحل</option>${grades.map(g => `<option>${esc(g.grade)}</option>`).join('')}</select><div class="stars-list"></div>
    ${isAdmin() && period === 'week' ? '<button class="btn" data-honor>🎖️ تكريم نجمات الأسبوع (كل مدرسة + نجمة Englo)</button>' : ''}`;
  $('[data-gr]', box).onchange = e => { grade = e.target.value; draw(); };
  const hb = $('[data-honor]', box); if (hb) hb.onclick = () => honorWeek();
  draw();
}

async function honorWeek() {
  const since = weekStart(); const wk = new Date(since).toLocaleDateString('ar-SA-u-ca-gregory', { day: 'numeric', month: 'long' });
  const schools = await db.listSchools(); const picks = [];
  for (const sc of schools) { const r = (await db.leaderboard({ school_id: sc.id, since })).filter(x => x.points > 0)[0]; if (r) picks.push({ r, title: `نجمة الأسبوع — ${sc.name}`, icon: '⭐', kind: 'week_star' }); }
  const g = (await db.globalLeaderboard({ since }))[0]; if (g) picks.push({ r: g, title: 'نجمة Englo للأسبوع 🌟', icon: '🌟', kind: 'englo_star' });
  if (!picks.length) return toast('لا توجد نقاط هذا الأسبوع', 'err');
  if (!await confirmBox(`تكريم ${picks.map(p => p.r.full_name).join('، ')}؟`, 'تكريم')) return;
  try { for (const p of picks) await db.addHonor({ student_id: p.r.student_id, kind: p.kind, icon: p.icon, title: p.title, reason: `أسبوع ${wk} — ${p.r.points} نقطة` }); confetti(); toast('تم التكريم وإضافتهن لقاعة التكريم 🎉', 'ok'); }
  catch (e) { toast(e.message, 'err'); }
}

export async function drawHall(box) {
  const rows = await db.hallOfFame();
  box.innerHTML = rows.length ? `<div class="hall">${rows.map(h => `<div class="honor"><span class="h-ic">${esc(h.icon || '🎖️')}</span><div class="grow"><b>${esc(h.full_name)}</b>
      <small>${esc(h.grade || '')} • ${esc(h.school_icon || '')} ${esc(h.school_name || '')}</small><div class="h-title">${esc(h.title)}</div>${h.reason ? `<small class="muted">${esc(h.reason)}</small>` : ''}</div>
      <div class="col-btns">${h.student_id === state.me?.id || isStaff(state.me) ? `<button class="btn sm ghost" data-cert="${h.id}">🎓</button>` : ''}${isAdmin() ? `<button class="btn sm ghost danger-t" data-hdel="${h.id}">🗑️</button>` : ''}</div></div>`).join('')}</div>`
    : empty('🎖️', 'لم يُكرَّم أحد بعد — المكرَّمات يظهرن هنا');
  $$('[data-cert]', box).forEach(b => b.onclick = () => { const h = rows.find(x => x.id === b.dataset.cert); honorCertificate(h); });
  $$('[data-hdel]', box).forEach(b => b.onclick = async () => { if (!await confirmBox('حذف التكريم؟', 'حذف')) return; await db.deleteHonor(b.dataset.hdel); drawHall(box); });
}

export const honorCertificate = (h) => showCertificate({ name: h.full_name, title: h.title, line: `${h.grade || ''} — ${h.school_name || ''}${h.reason ? ' • ' + h.reason : ''}`, school: 'مدارس Englo', icon: h.icon || '🎖️' });
