// المنهج: المراحل ← الكتب ← الوحدات + خريطة الرحلة + صفحة الوحدة
import { db } from './db.js';
import { CONFIG } from './config.js';
import { $, $$, esc, toast, empty, modal } from './ui.js';
import { state, isStaff, isVisitor, go } from './core.js';
import { MODES, availableModes } from './activities.js';
import { listCard, sortLists } from './student.js';

export const CUR = () => CONFIG.CURRICULUM || [];
export const curFor = (grade) => CUR().find(c => c.grade === grade) || null;
export const myGrade = () => isVisitor() ? state.visitor?.grade : (state.classes.find(c => c.id === state.me?.class_id)?.grade || null);
export const credit = () => { const c = state.school?.coordinator; if (!c) return ''; return `إعداد: ${/^(أ|د|م)[\.\s/]/.test(c) ? '' : 'أ. '}${c}`; };
export const unitKey = (cur, no) => `🏆 تحدي الوحدة ${no} — ${cur.book}`;
const DECOR = ['🌴', '⛰️', '🏝️', '🏰', '⛵', '🌋', '🎡', '🌵', '🦉', '🌷', '🎈', '🚀'];
const UNIT_ICONS = ['📘', '🌍', '🏠', '🍎', '⚽', '🎨', '✈️', '🐾', '🎉', '🛍️', '🏥', '💻', '🎵', '🌦️', '👨‍👩‍👧', '📅'];

// كل محتوى الوحدة: القوائم المدموجة (كلمات + ألغاز + أسئلة)
export async function unitData(grade, no) {
  const all = (await db.listWordLists({ school_id: state.schoolId, grade, class_id: isStaff(state.me) ? undefined : state.me.class_id })).filter(l => l.unit_no === no);
  const adv = all.find(l => l.extras?.advanced) || null;
  const lists = sortLists(all.filter(l => !l.extras?.exam && !l.extras?.advanced));
  const words = []; const seen = new Set(); const extras = { riddles: [], questions: [] };
  lists.forEach(l => { (l.words || []).forEach(w => { if (!seen.has(w.en)) { seen.add(w.en); words.push(w); } });
    extras.riddles.push(...(l.extras?.riddles || [])); extras.questions.push(...(l.extras?.questions || [])); });
  return { lists, words, extras, adv };
}

async function journeyState(grade) {
  const cur = curFor(grade); if (!cur) return null;
  const [lists, units, att] = await Promise.all([
    db.listWordLists({ school_id: state.schoolId, grade, class_id: isStaff(state.me) ? undefined : state.me.class_id }),
    db.listUnits({ school_id: state.schoolId, grade }), isStaff(state.me) || isVisitor() ? [] : db.listAttempts({ student_id: state.me.id })]);
  const stations = []; let prevOpen = true;
  for (let no = 1; no <= cur.units; no++) {
    const u = units.find(x => x.no === no) || {}; const has = lists.some(l => l.unit_no === no);
    const tries = att.filter(a => a.mode === 'unit' && a.title === unitKey(cur, no));
    const best = tries.reduce((m, a) => Math.max(m, a.total ? a.score / a.total : 0), 0);
    const passed = best >= (CONFIG.PASS_RATIO || 0.7);
    const locked = !isStaff(state.me) && !isVisitor() && !prevOpen;   // القفل على «تحدي الوحدة» فقط
    stations.push({ no, title: u.title || '', icon: u.icon || '', has, best, passed, locked });
    if (has) prevOpen = passed; // الوحدة الفارغة لا تقفل ما بعدها
  }
  const cur_i = stations.findIndex(s => s.has && !s.passed && !s.locked);
  return { cur, stations, current: cur_i >= 0 ? stations[cur_i].no : null, done: stations.filter(s => s.passed).length, total: stations.filter(s => s.has).length };
}

function mapSvg(stations, current, hrefFor) {
  const W = 400, gap = 135, H = stations.length * gap + 120; const xs = [290, 110, 250, 95];
  const pts = stations.map((s, i) => ({ x: xs[i % 4], y: 70 + i * gap }));
  let d = `M ${pts[0].x} ${pts[0].y}`; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; d += ` C ${a.x} ${a.y + 70}, ${b.x} ${b.y - 70}, ${b.x} ${b.y}`; }
  const flagY = pts[pts.length - 1].y + 80;
  return `<div class="map" style="aspect-ratio:${W}/${H}">
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${d} L ${W / 2} ${flagY}" fill="none" stroke="#fff" stroke-width="26" stroke-linecap="round"/>
      <path d="${d} L ${W / 2} ${flagY}" fill="none" stroke="var(--p2)" stroke-width="7" stroke-dasharray="1 16" stroke-linecap="round"/></svg>
    ${pts.map((p, i) => `<span class="decor" style="left:${(i % 2 ? 78 : 6)}%;top:${(p.y + 20) / H * 100}%">${DECOR[i % DECOR.length]}</span>`).join('')}
    <span class="decor flag" style="left:50%;top:${flagY / H * 100}%">🏁</span>
    ${stations.map((s, i) => { const st = s.passed ? 'done' : s.locked ? 'locked' : !s.has ? 'soon' : s.no === current ? 'current' : 'open';
      return `<a class="station ${st}" href="${s.has ? hrefFor(s) : 'javascript:void 0'}" style="left:${pts[i].x / W * 100}%;top:${pts[i].y / H * 100}%">
        <span class="bubble">${s.passed ? '✓' : (s.icon || s.no)}</span>${s.locked && s.has ? '<span class="lock-badge">🔒</span>' : ''}
        <span class="st-label"><b class="en">Unit ${s.no}</b>${s.title ? `<small><bdi>${esc(s.title)}</bdi></small>` : ''}${st === 'current' ? '<em>📍 أنتِ هنا</em>' : st === 'soon' ? '<em class="muted">⏳ قريباً</em>' : s.locked && s.has ? '<em class="muted">🔒 التحدي مقفل</em>' : s.passed ? '<em>🏆 اجتزتِها</em>' : ''}</span></a>`; }).join('')}
  </div>`;
}

// ======== الطالبة: خريطة الرحلة ========
export async function viewJourney(v) {
  const grade = myGrade() || (isStaff(state.me) ? CUR()[0]?.grade : null);
  const js = grade && await journeyState(grade);
  if (!js) return v.innerHTML = empty('🗺️', 'لم يُحدَّد صف فصلك بعد — راجعي معلمتك');
  const pct = js.total ? Math.round(js.done / js.total * 100) : 0;
  v.innerHTML = `<div class="journey-head"><div class="jh-ic">🗺️</div><div><h2>رحلتي في <span class="en">${esc(js.cur.book)}</span></h2>
      <div class="muted small">${esc(grade)} • ${js.cur.units} وحدات ${credit() ? '• ' + esc(credit()) : ''}</div></div></div>
    <div class="box"><div class="row between"><b>تقدّمك</b><span>${js.done} من ${js.total || js.cur.units} محطات ✅</span></div><div class="lv-bar dark"><div style="width:${pct}%"></div></div>
      <p class="muted small">كل الوحدات مفتوحة للتدريب والمراجعة 📖🎮 — أما <b>🏆 تحدي الوحدة</b> فيُفتح بالترتيب: اجتازي تحدي كل وحدة بـ ${Math.round((CONFIG.PASS_RATIO || 0.7) * 100)}٪ لتنتقلي للمحطة التالية.</p>
      ${js.current ? `<a class="btn" href="#/unit/${js.current}">🚀 كمّلي الرحلة: Unit ${js.current}</a>` : js.done && js.done === js.total ? '<b>🏆 أنهيتِ كل المحطات المتاحة!</b>' : ''}</div>
    ${mapSvg(js.stations, js.current, s => `#/unit/${s.no}`)}`;

}

// ======== صفحة الوحدة (للطالبة والمعلمة) ========
export async function viewUnit(v, { no, grade: gParam }) {
  no = +no; const grade = gParam ? decodeURIComponent(gParam) : (myGrade() || CUR()[0]?.grade); const cur = curFor(grade);
  if (!cur) return v.innerHTML = empty('🤷', 'المرحلة غير معروفة');
  const staff = isStaff(state.me);
  let chLocked = false;
  if (!staff) { const js = await journeyState(grade); chLocked = !!js.stations.find(s => s.no === no)?.locked; }
  const [{ lists, words, extras, adv }, units, acts] = await Promise.all([unitData(grade, no), db.listUnits({ school_id: state.schoolId, grade }), db.listActivities({ school_id: state.schoolId, class_id: staff ? undefined : state.me.class_id })]);
  const u = units.find(x => x.no === no) || {};
  const ids = new Set(lists.map(l => l.id)); const uActs = acts.filter(a => ids.has(a.list_id));
  const modes = availableModes(words, extras); const key = `u-${encodeURIComponent(grade)}-${no}`;
  v.innerHTML = `<a class="back" href="${staff ? '#/t/curriculum' : '#/journey'}">→ ${staff ? 'المنهج' : 'الخريطة'}</a>
    <div class="unit-head"><span class="u-ic">${esc(u.icon || '📘')}</span><div><div class="muted small en">${esc(cur.book)} • Unit ${no}</div><h2><bdi>${esc(u.title || 'Unit ' + no)}</bdi></h2>
      <div class="muted small">${esc(grade)} ${credit() ? '• ' + esc(credit()) : ''}</div></div></div>
    ${!lists.length ? empty('⏳', staff ? 'لا يوجد محتوى بعد — أضيفي قائمة أو ملفاً لهذه الوحدة' : 'محتوى هذه الوحدة قيد التجهيز') : `
    <div class="stats small">${[['📖', words.length, 'كلمة'], ['🧠', extras.riddles.length, 'لغز'], ['❓', extras.questions.length, 'سؤال'], ['📝', uActs.length, 'مهمة']].map(([i, n, t]) => `<div class="stat"><span>${i}</span><b>${n}</b><small>${t}</small></div>`).join('')}</div>
    ${chLocked ? `<div class="challenge-btn locked"><span>🔒</span><div><b>تحدي الوحدة مقفل</b><small>اجتازي تحدي الوحدة السابقة أولاً — وتقدرين الآن تتدرّبين على كل محتوى هذه الوحدة 💪</small></div></div>`
      : `<a class="challenge-btn" href="#/play/${key}/unit"><span>🏆</span><div><b>تحدي الوحدة</b><small>${isVisitor() ? '👀 تجربة — النتيجة لا تُحفظ' : `أسئلة منوّعة من كل الوحدة — اجتازيها بـ ${Math.round((CONFIG.PASS_RATIO || 0.7) * 100)}٪ لتفتحي المحطة التالية`}</small></div></a>`}
    ${adv ? `<a class="adv-card" href="#/adv/${adv.id}"><span class="adv-ic">🚀</span><div class="grow"><b class="en">Advanced Level — Unit ${no}</b><small class="en">English only • Higher-order • Reading • Speaking</small><small>نقاط تحدي مستقلة وسلّم خاص في لوحة الشرف</small></div><span class="go">←</span></a>` : ''}
    <h3 class="sec-title">🗂️ أقسام الوحدة</h3><div class="cards-grid">${lists.map((l, i) => listCard(l, i)).join('')}</div>
    <h3 class="sec-title">🎮 العبي بكلمات الوحدة</h3>
    <div class="modes">${modes.map(m => `<a class="mode" href="#/play/${key}/${m}"><span>${MODES[m].icon}</span>${MODES[m].title}</a>`).join('')}</div>
    ${uActs.length ? `<h3 class="sec-title">📝 مهام الوحدة</h3>${uActs.map(a => `<a class="act-card" href="#/activity/${a.id}"><div class="act-ic">${a.kind === 'test' ? '📝' : '✏️'}</div><div class="grow"><b>${esc(a.title)}</b><div class="muted small">${a.question_count} سؤال</div></div><span class="go">ابدئي ←</span></a>`).join('')}` : ''}`}
    ${staff ? `<div class="row wrap"><button class="btn ghost" data-new>＋ قائمة لهذه الوحدة</button><button class="btn ai-btn" data-ai>🤖 من ملف PDF لهذه الوحدة</button>${adv ? '' : '<button class="btn ghost" data-adv>🚀 مستوى متقدم لهذه الوحدة</button>'}</div>` : ''}`;
  if (staff) {
    $('[data-new]', v).onclick = () => { state.listPreset = { grade, unit_no: no }; go('t/list/new'); };
    $('[data-ai]', v).onclick = () => { state.listPreset = { grade, unit_no: no }; go('t/ai'); };
    const ab = $('[data-adv]', v); if (ab) ab.onclick = () => { state.listPreset = { grade, unit_no: no }; go('t/adv/new'); };
  }
}

// ======== المعلمة: إدارة المنهج ========
export async function viewCurriculum(v, { g } = {}) {
  const grades = CUR(); const gi = Math.min(+(g || 0), grades.length - 1); const cur = grades[gi];
  const [lists, units] = await Promise.all([db.listWordLists({ school_id: state.schoolId, grade: cur.grade }), db.listUnits({ school_id: state.schoolId, grade: cur.grade })]);
  v.innerHTML = `<div class="row between"><h2 class="page-title">📖 المنهج</h2><a class="btn ghost sm" href="#/t/lists">كل القوائم</a></div>
    <div class="seg">${grades.map((c, i) => `<a class="${i === gi ? 'on' : ''}" href="#/t/curriculum/${i}">${esc(c.grade)}</a>`).join('')}</div>
    <p class="muted"><b class="en">${esc(cur.book)}</b> • ${cur.units} وحدات ${credit() ? '• ' + esc(credit()) : ''}<br><small>اكتبي اسم كل وحدة، ثم أضيفي لها قوائم كلمات أو ملفات PDF. الطالبات يشاهدن الوحدات كمحطات على خريطة الرحلة.</small></p>
    <div class="units-grid">${Array.from({ length: cur.units }, (_, i) => i + 1).map(no => { const u = units.find(x => x.no === no) || {}; const ls = lists.filter(l => l.unit_no === no);
      const wc = ls.reduce((a, l) => a + (l.words?.length || 0), 0);
      return `<div class="unit-card ${ls.length ? '' : 'empty'}"><div class="uc-top"><span class="u-ic">${esc(u.icon || '📘')}</span><span class="en muted">Unit ${no}</span><button class="btn-icon sm" data-edit="${no}" title="تعديل الاسم">✏️</button></div>
        <b><bdi>${esc(u.title || 'بدون اسم')}</bdi></b><small class="muted">${ls.length ? `${ls.length} قائمة • ${wc} كلمة` : 'لا يوجد محتوى'}</small>
        <a class="btn sm" href="#/t/unit/${gi}/${no}">فتح الوحدة</a></div>`; }).join('')}</div>`;
  $$('[data-edit]', v).forEach(b => b.onclick = () => {
    const no = +b.dataset.edit; const u = units.find(x => x.no === no) || {};
    const m = modal(`<h3>✏️ Unit ${no} — <span class="en">${esc(cur.book)}</span></h3>
      <label>اسم الوحدة<input class="input en" dir="auto" data-t value="${esc(u.title || '')}" placeholder="What Day Is Today?"></label>
      <label>الأيقونة</label><div class="icons">${UNIT_ICONS.map(i => `<button type="button" class="ic-pick ${i === (u.icon || '📘') ? 'on' : ''}" data-i="${i}">${i}</button>`).join('')}</div>
      <button class="btn big" data-save>حفظ</button>`);
    let icon = u.icon || '📘';
    $$('[data-i]', m.el).forEach(x => x.onclick = () => { icon = x.dataset.i; $$('[data-i]', m.el).forEach(y => y.classList.toggle('on', y === x)); });
    $('[data-save]', m.el).onclick = async () => { try { await db.saveUnit({ school_id: state.schoolId, grade: cur.grade, no, title: $('[data-t]', m.el).value.trim() || null, icon }); m.close(); toast('تم الحفظ ✅', 'ok'); viewCurriculum(v, { g: gi }); } catch (e) { toast(e.message, 'err'); } };
  });
}

export function viewTUnit(v, { g, no }) { return viewUnit(v, { no, grade: encodeURIComponent(CUR()[+g]?.grade || '') }); }

// شريط الرحلة في الصفحة الرئيسية للطالبة
export async function journeyCard() {
  const grade = myGrade(); if (!grade) return '';
  const js = await journeyState(grade); if (!js) return '';
  const pct = js.total ? Math.round(js.done / js.total * 100) : 0;
  return `<a class="journey-card" href="#/journey"><div><b>🗺️ رحلتي في <span class="en">${esc(js.cur.book)}</span></b><small>${js.done} من ${js.total || js.cur.units} محطات • ${js.current ? 'التالية: Unit ' + js.current : 'ابدئي الرحلة'}</small>
    <div class="lv-bar"><div style="width:${pct}%"></div></div></div><span class="go">${js.current ? 'كمّلي 🚀' : 'افتحي 🗺️'}</span></a>`;
}

export async function challengeLocked(grade, no) {
  if (isStaff(state.me) || isVisitor()) return false;
  const js = await journeyState(grade); return !!js?.stations.find(s => s.no === no)?.locked;
}
