// نقطة البداية: الموجّه + تسجيل الدخول + الإطار العام
import { initDB, db, enableVisitor } from './db.js';
import { CONFIG } from './config.js';
import { $, $$, esc, toast, spinner, empty, modal } from './ui.js';
import { state, isStaff, isVisitor, go, level, schoolInfo, logo } from './core.js';
import * as S from './student.js';
import * as T from './teacher.js';
import * as X from './social.js';
import * as C from './curriculum.js';
import * as K from './contests.js';
import * as E from './exams.js';
import * as A from './adv.js';

const routes = {
  'login': viewLogin, 'signup': viewSignup, 'help': viewHelp,
  'home': (v) => isStaff(state.me) ? T.viewTeacherHome(v) : S.viewStudentHome(v),
  'lists': S.viewLists, 'list/:id': S.viewList, 'play/:list/:mode': S.viewPlay, 'activity/:id': S.viewActivity,
  'games': S.viewGames, 'exams': E.viewExams, 'exam/:id': E.viewExam, 't/exam/:id': T.viewTExamEdit, 't/ai/:mode': T.viewTAI, 'mywords': S.viewMyWords, 'badges': S.viewBadges, 'progress': S.viewProgress, 'progress/:id': S.viewProgress,
  'rank': X.viewRank, 'rank/:tab': X.viewRank, 'contests': K.viewContests, 'contest/:id': K.viewContest, 't/library': T.viewTLibrary, 'messages': X.viewMessages, 'messages/:with': X.viewMessages, 'projects': X.viewProjects,
  't/class/:id': T.viewClass, 't/lists': T.viewTLists, 't/list/:id': T.viewTListEdit, 't/activities': T.viewTActivities,
  't/recordings': T.viewTRecordings, 't/ai': T.viewTAI, 't/announcements': T.viewTAnnouncements,
  'journey': C.viewJourney, 'unit/:no': C.viewUnit, 't/curriculum': C.viewCurriculum, 't/curriculum/:g': C.viewCurriculum, 't/unit/:g/:no': C.viewTUnit, 'admin': T.viewAdmin,
  'adv/:id': A.viewAdv, 'adv/:id/:part': A.viewAdv, 't/adv/:id': (v, p) => { const pre = state.listPreset; state.listPreset = null; return A.viewTAdvEdit(v, p, pre); },
};
const PUBLIC = ['login', 'signup', 'help'];
const VISITOR_OK = /^(home|journey|unit\/|adv\/|lists|list\/|play\/|games|exams|exam\/|help)/;
const STAFF_ONLY = /^(t\/|admin)/;

function match(path) {
  const parts = path.split('/');
  for (const [pat, fn] of Object.entries(routes)) {
    const pp = pat.split('/'); if (pp.length !== parts.length) continue; const params = {};
    if (pp.every((p, i) => p.startsWith(':') ? (params[p.slice(1)] = decodeURIComponent(parts[i]), true) : p === parts[i])) return { fn, params, pat };
  }
  return null;
}

async function render() {
  state.cleanups.splice(0).forEach(f => { try { f(); } catch { /* */ } });
  const path = location.hash.replace(/^#\/?/, '') || 'home';
  const v = $('#view'); v.className = '';
  if (!state.me && !PUBLIC.includes(path)) return go('login');
  if (state.me?.role === 'pending' && path !== 'help') { drawShell(); return viewPending(v); }
  if (state.me && path === 'login') return go('home');
  if (STAFF_ONLY.test(path) && !isStaff(state.me)) return go('home');
  if (isVisitor() && !VISITOR_OK.test(path)) return go('home');
  if (path === 'admin' && state.me?.role !== 'admin') return go('home');
  const m = match(path); drawShell(m?.pat || path);
  if (!m) { v.innerHTML = empty('🧭', 'الصفحة غير موجودة'); return; }
  v.innerHTML = spinner();
  try { await m.fn(v, m.params); } catch (e) { console.error(e); v.innerHTML = empty('⚠️', e.message || 'حدث خطأ'); }
}

function drawShell(active = '') {
  const me = state.me; const top = $('#topbar'), nav = $('#bottomnav');
  document.body.classList.toggle('logged', !!me);
  if (!me) { top.innerHTML = ''; nav.innerHTML = ''; return; }
  const lv = level(me.points);
  top.innerHTML = `<a class="brand" href="#/home">${logo(30)}<b>${esc(CONFIG.APP_NAME)}</b></a>
    <div class="top-mid muted small">${me.role === 'admin' && state.schools.length > 1
      ? `<select class="school-switch" data-switch title="التنقل بين المدارس">${state.schools.map(s => `<option value="${s.id}" ${s.id === state.schoolId ? 'selected' : ''}>${esc((s.icon || '🏫') + ' ' + s.name)}</option>`).join('')}</select>`
      : esc(state.school?.name || '')}${db.mode === 'demo' ? ' <span class="pill warn">تجريبي</span>' : ''}</div>
    <div class="row">${me.role === 'student' ? `<a class="pts-chip" href="#/progress">${lv.icon} ${me.points}</a>` : ''}${isVisitor() ? '<span class="pill warn">👀 زائرة</span>' : ''}
      ${me.role === 'admin' ? '<a class="btn-icon" href="#/admin" title="الإدارة">⚙️</a>' : ''}<button class="btn-icon" data-out title="خروج">🚪</button></div>`;
  const sw = $('[data-switch]', top); if (sw) sw.onchange = () => { localStorage.setItem('ew_admin_school', sw.value); location.hash = '#/home'; location.reload(); };
  $('[data-out]', top).onclick = async () => { await db.logout(); state.me = null; if (db.visitor) { location.hash = '#/login'; location.reload(); return; } go('login'); };
  if (me.role === 'pending') { nav.innerHTML = ''; return; }
  const items = isVisitor() ? [['home', '🏠', 'الرئيسية'], ['journey', '🗺️', 'الرحلة'], ['lists', '📚', 'الكلمات'], ['games', '🎮', 'الألعاب']]
    : isStaff(me)
    ? [['home', '🏫', 'فصولي'], ['t/curriculum', '📖', 'المنهج'], ['t/activities', '📝', 'المهام'], ['t/recordings', '🎙️', 'التسجيلات'], ['messages', '💬', 'الرسائل'], ['projects', '🖼️', 'المشاريع']]
    : [['home', '🏠', 'الرئيسية'], ['journey', '🗺️', 'الرحلة'], ['games', '🎮', 'الألعاب'], ['rank', '🏆', 'الشرف'], ['messages', '💬', 'الرسائل'], ['projects', '🖼️', 'المشاريع']];
  const base = active.split('/:')[0];
  nav.innerHTML = items.map(([h, i, t]) => `<a href="#/${h}" class="${base === h || (h === 'lists' && base === 'list') || (h === 't/curriculum' && /^t\/(unit|list|ai|curriculum)/.test(base)) || (h === 'journey' && base === 'unit') || (h === 'home' && base === 't/class') ? 'on' : ''}"><span>${i}</span>${t}</a>`).join('');
}

// ========== تسجيل الدخول ==========
async function viewLogin(v) {
  const qs = new URLSearchParams(location.search); const login = qs.get('login') || '';
  let schools = []; try { schools = await db.listSchools(); } catch { /* */ }
  let selId = localStorage.getItem('englo_school'); if (!schools.some(s => s.id === selId)) selId = null;
  v.innerHTML = `<div class="auth"><div class="auth-logo">${logo(104)}</div><h1 class="en">${esc(CONFIG.APP_NAME)}</h1><p class="slogan en">${esc(CONFIG.SLOGAN)}</p>
    <div class="portal"></div>
    <div class="seg" data-tab><button data-v="st" class="on">👧 طالبة</button><button data-v="tc">👩‍🏫 معلمة / إدارة</button></div>
    <form class="auth-form" data-st><label>رقم الدخول<input class="input big en" inputmode="numeric" autocomplete="username" name="login" value="${esc(login)}" required></label>
      <label>الرمز السري<input class="input big en" type="password" inputmode="numeric" autocomplete="current-password" name="code" required ${login ? 'autofocus' : ''}></label>
      <button class="btn big">دخول 🚀</button><p class="muted small">نسيتِ الرمز؟ اطلبيه من معلمتك</p>
      <button type="button" class="btn visitor" data-visitor>👀 تجربة المنصة كزائرة</button></form>
    <form class="auth-form hidden" data-tc><label>البريد الإلكتروني<input class="input en" type="email" name="email" autocomplete="email" required></label>
      <label>كلمة المرور<input class="input en" type="password" name="password" autocomplete="current-password" required></label>
      <button class="btn big">دخول</button><p class="small">معلمة جديدة؟ <a href="#/signup">أنشئي حساباً</a></p></form>
    ${db.mode === 'demo' ? `<div class="demo-box"><b>🧪 وضع تجريبي</b> (البيانات على هذا الجهاز فقط)<br>طالبة: <code>11111</code> / <code>1111</code><br>معلمة: <code>teacher@demo.com</code> / <code>123456</code><br>
      إدارة: <code>admin@demo.com</code> / <code>123456</code><br><button class="btn sm ghost" data-reset>إعادة ضبط البيانات التجريبية</button></div>` : ''}
    ${schools.length ? `<div class="sec-line">🏫 مدارس Englo</div><p class="muted small">اضغطي على مدرستك للدخول إلى بوابتها</p><div class="schools">${schools.map(sc => `<button type="button" class="school-card pick" data-sc="${sc.id}"><span class="s-ic">${esc(sc.icon || '🏫')}</span><div><b>${esc(sc.name)}</b>${schoolInfo(sc)}</div></button>`).join('')}</div>` : ''}
    <a class="small" href="#/help">❓ طريقة استخدام المنصة</a></div>`;
  $$('[data-tab] button', v).forEach(b => b.onclick = () => { $$('[data-tab] button', v).forEach(x => x.classList.toggle('on', x === b));
    $('[data-st]', v).classList.toggle('hidden', b.dataset.v !== 'st'); $('[data-tc]', v).classList.toggle('hidden', b.dataset.v !== 'tc'); });
  const submit = (form, fn) => form.onsubmit = async (e) => { e.preventDefault(); const btn = $('button.btn', form); btn.disabled = true;
    try { await fn(Object.fromEntries(new FormData(form))); await afterLogin(); } catch (er) { toast(er.message, 'err'); } btn.disabled = false; };
  submit($('[data-st]', v), d => db.loginStudent(d.login, d.code));
  submit($('[data-tc]', v), d => db.loginStaff(d.email, d.password));
  const drawPortal = () => {
    const sc = schools.find(x => x.id === selId); const box = $('.portal', v);
    $$('[data-sc]', v).forEach(b => b.classList.toggle('on', b.dataset.sc === selId));
    box.innerHTML = sc ? `<div class="school-card main portal-card"><span class="s-ic">${esc(sc.icon || '🏫')}</span><div class="grow"><small class="muted">بوابة</small><b>${esc(sc.name)}</b>${schoolInfo(sc)}</div>
      <button type="button" class="btn sm ghost" data-change>تغيير</button></div>` : '';
    const ch = $('[data-change]', box); if (ch) ch.onclick = () => $('.schools', v)?.scrollIntoView({ behavior: 'smooth' });
  };
  $$('[data-sc]', v).forEach(b => b.onclick = () => { selId = b.dataset.sc; localStorage.setItem('englo_school', selId); drawPortal();
    window.scrollTo({ top: 0, behavior: 'smooth' }); toast('أهلاً بكِ في بوابة ' + (schools.find(x => x.id === selId)?.name || ''), 'ok'); });
  drawPortal();
  $('[data-visitor]', v).onclick = () => visitorPicker(schools, selId);
  const r = $('[data-reset]', v); if (r) r.onclick = async () => { await db.reset(); toast('تمت إعادة الضبط', 'ok'); };
}

function visitorPicker(schools, selId = null) {
  if (!schools.length) return toast('لا توجد مدارس بعد', 'err');
  const grades = (CONFIG.CURRICULUM || []);
  const m = modal(`<h3>👀 تجربة المنصة كزائرة</h3><p class="muted small">تقدرين تستكشفين الوحدات والقواميس والألعاب. النقاط والتقدّم لا تُحفظ.</p>
    <label>المدرسة<select class="input" data-s>${schools.map(s => `<option value="${s.id}" ${s.id === selId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
    <label>المرحلة<select class="input" data-g>${grades.map(g => `<option>${esc(g.grade)}</option>`).join('')}</select></label>
    <button class="btn big" data-go>ابدئي الجولة 🚀</button>`);
  $('[data-go]', m.el).onclick = async () => {
    const v = { school_id: $('[data-s]', m.el).value, grade: $('[data-g]', m.el).value };
    localStorage.setItem('englo_visitor', JSON.stringify(v)); m.close(); await startVisitor(v); go('home');
  };
}
async function startVisitor(v) {
  const profile = { id: 'visitor', role: 'visitor', full_name: 'زائرة', school_id: v.school_id, class_id: null, points: 0 };
  enableVisitor(profile); state.me = profile; state.visitor = v;
  state.schools = await db.listSchools(); state.schoolId = v.school_id; state.school = state.schools.find(s => s.id === v.school_id) || null;
  state.classes = await db.listClasses(v.school_id);
}

async function viewSignup(v) {
  const schools = await db.listSchools();
  v.innerHTML = `<div class="auth"><div class="auth-logo">👩‍🏫</div><h2>${schools.length ? 'تسجيل معلمة جديدة' : 'إنشاء حساب المديرة العامة'}</h2><p class="muted small">بعد التسجيل تراجع المديرة العامة طلبك وتفعّل حسابك</p>
    <form class="auth-form"><label>الاسم<input class="input" name="full_name" required placeholder="أ. سمر"></label>
      ${schools.length ? `<label>المدرسة<select class="input" name="school_id" required>${schools.map(s => `<option value="${s.id}" ${s.id === localStorage.getItem('englo_school') ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>` : '<p class="box ai-note small">✨ أنتِ أول من يسجّل — سيصبح حسابك <b>المديرة العامة</b> وتضيفين المدارس بعدها.</p>'}
      <label>البريد الإلكتروني<input class="input en" type="email" name="email" required></label>
      <label>كلمة المرور (٦ أحرف على الأقل)<input class="input en" type="password" name="password" minlength="6" required></label>
      <button class="btn big">إنشاء الحساب</button><a class="small" href="#/login">← رجوع لتسجيل الدخول</a></form></div>`;
  $('form', v).onsubmit = async (e) => { e.preventDefault(); try { await db.signupTeacher(Object.fromEntries(new FormData(e.target))); await afterLogin(); } catch (er) { toast(er.message, 'err'); } };
}

function viewPending(v) {
  v.innerHTML = `<div class="auth"><div class="auth-logo">⏳</div><h2>طلبك قيد المراجعة</h2><p>أهلاً ${esc(state.me.full_name)}، ستفعّل المديرة العامة حسابك قريباً ثم يمكنك الدخول.</p>
    <button class="btn" onclick="location.reload()">تحديث</button></div>`;
}

function viewHelp(v) {
  const steps = [['📱', 'ادخلي المنصة', 'امسحي رمز QR في بطاقتك أو اكتبي رابط الموقع في المتصفح.'], ['🔑', 'سجّلي دخولك', 'اكتبي رقم الدخول والرمز السري من بطاقتك — يبقى الدخول محفوظاً على جهازك.'],
    ['📚', 'افتحي القاموس', 'استكشفي قوائم الكلمات، استمعي للنطق 🔊 وسجّلي صوتك 🎙️ لتقيّمك المعلمة.'], ['📝', 'أنجزي مهامك', 'اختبارات وأوراق عمل تفاعلية ترسلها معلمتك.'],
    ['🎮', 'العبي واجمعي النقاط', '8 أنواع ألعاب: معنى، استماع، ترجمة، جملة، توصيل، تصنيف، كلمة شاذة، ترتيب حروف.'], ['📒', 'احفظي كلماتك', 'اضغطي ☆ لتضيفي الكلمة لدفتر «كلماتي» وراجعيها.'],
    ['🏆', 'نافسي على لوحة الشرف', 'بطلة الأسبوع تظهر في أعلى اللوحة كل أسبوع.'], ['🏅', 'اجمعي الأوسمة والشهادات', 'كل وسام يعطيك شهادة إنجاز قابلة للتحميل والطباعة.'],
    ['🖼️', 'انشري مشاريعك', 'ارفعي صورة مشروعك في المعرض لتشاهده زميلاتك ومعلمتك.']];
  v.innerHTML = `<a class="back" href="#/${state.me ? 'home' : 'login'}">→ رجوع</a><h2 class="page-title">❓ طريقة استخدام المنصة</h2>
    <div class="help">${steps.map(([i, t, d], k) => `<div class="help-step"><span class="hn">${k + 1}</span><span class="hi">${i}</span><div><b>${t}</b><p>${d}</p></div></div>`).join('')}</div>
    <div class="box"><b>⭐ كيف أجمع النقاط؟</b><ul><li>كل إجابة صحيحة = 5 نقاط</li><li>نتيجة 70٪ أو أكثر = 20 نقطة إضافية</li><li>كل نشاط يعطي نقاطاً مرة واحدة في اليوم</li>
      <li>الإجابة الخاطئة ما تعطي نقاط</li><li>نقاط الأسبوع تبدأ من جديد كل أحد وتنضاف لمجموع الترم</li><li>تسجيل صوتي تقيّمه المعلمة = 5 نقاط لكل نجمة</li><li>نشر مشروع = 20 نقطة</li><li>مكافآت المعلمة على المشاركة</li></ul></div>`;
}

async function afterLogin(initial = false) {
  state.me = await db.getSession(); if (!state.me) return;
  if (!db.visitor) localStorage.removeItem('englo_visitor');
  if (!db.visitor && state.me.role === 'student') { try { state.prevSeen = await db.touchSeen(); } catch { /* */ } }
  state.schools = await db.listSchools();
  const adminPick = state.me.role === 'admin' && localStorage.getItem('ew_admin_school');
  state.schoolId = (adminPick && state.schools.some(s => s.id === adminPick)) ? adminPick : (state.me.school_id || state.schools[0]?.id || null);
  state.school = state.schools.find(s => s.id === state.schoolId) || null;
  state.classes = state.schoolId && state.me.role !== 'pending' ? await db.listClasses(state.schoolId) : [];
  if (location.search.includes('login=')) history.replaceState(null, '', location.pathname + '#/home');
  if (state.me.role === 'admin' && !state.schoolId) { if (location.hash === '#/admin') return render(); return go('admin'); }
  if (initial && location.hash && location.hash !== '#/login') return render();
  if (location.hash === '#/home') render(); else go('home');
}

(async function start() {
  $('#view').innerHTML = spinner();
  try { await initDB(); } catch (e) { $('#view').innerHTML = empty('⚠️', 'تعذّر الاتصال بقاعدة البيانات: ' + e.message); return; }
  try { await afterLogin(true); } catch (e) { console.error(e); }
  if (!state.me) { try { const vv = JSON.parse(localStorage.getItem('englo_visitor') || 'null'); if (vv) { await startVisitor(vv); render(); } } catch { /* */ } }
  window.addEventListener('hashchange', render);
  if (!state.me) { if (location.hash !== '#/login' && !PUBLIC.includes(location.hash.slice(2))) go('login'); else render(); }
  window.addEventListener('afterprint', () => { $('#print-area').innerHTML = ''; });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
