// الحالة المشتركة + المستويات + الأوسمة + الشهادات + نافذة التسجيل
import { db } from './db.js';
import { $, esc, modal, toast } from './ui.js';
import { Recorder, speak } from './speech.js';
import { CONFIG } from './config.js';

export const state = { me: null, schoolId: null, school: null, schools: [], classes: [], cleanups: [] };
export const isStaff = p => !!p && (p.role === 'teacher' || p.role === 'admin');
export const isVisitor = () => state.me?.role === 'visitor';
// شعار Englo: فقاعة حوار فيها Aa (رمز اللغة الإنجليزية)
export const logo = (size = 32) => `<svg class="logo" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="lg${size}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2F4A9E"/><stop offset="1" stop-color="#16225A"/></linearGradient></defs>
  <rect x="2" y="2" width="60" height="60" rx="18" fill="url(#lg${size})"/><path d="M14 18h36a5 5 0 0 1 5 5v16a5 5 0 0 1-5 5H30l-9 8v-8h-7a5 5 0 0 1-5-5V23a5 5 0 0 1 5-5z" fill="#fff"/>
  <text x="32" y="38" text-anchor="middle" font-family="Nunito,Arial Rounded MT Bold,Arial" font-weight="900" font-size="19" fill="#16225A">Aa</text><circle cx="52" cy="12" r="5" fill="#4A90E2"/></svg>`;
export const go = h => { location.hash = '#/' + h; };
export const onLeave = fn => state.cleanups.push(fn);
export const className = id => { const c = state.classes.find(c => c.id === id); return c ? (c.grade ? `${c.name} — ${c.grade}` : c.name) : '—'; };

export const LEVELS = [
  { min: 0, name: 'مبتدئة', icon: '🌱' }, { min: 100, name: 'مستكشفة', icon: '🔍' }, { min: 300, name: 'نشيطة', icon: '⚡' },
  { min: 600, name: 'متميزة', icon: '🌟' }, { min: 1000, name: 'نجمة اللغة', icon: '⭐' }, { min: 1600, name: 'بطلة الإنجليزية', icon: '👑' },
];
export function level(points = 0) {
  let k = 0; LEVELS.forEach((l, i) => { if (points >= l.min) k = i; });
  const cur = LEVELS[k], nxt = LEVELS[k + 1];
  return { ...cur, n: k + 1, next: nxt, pct: nxt ? Math.round(((points - cur.min) / (nxt.min - cur.min)) * 100) : 100 };
}

// مستويات «المستوى المتقدم» — نقاط التحدي معزولة عن النقاط العادية
export const CH_LEVELS = [
  { min: 0, name: 'Starter', icon: '🌱' }, { min: 100, name: 'Thinker', icon: '💡' }, { min: 250, name: 'Reader', icon: '📖' },
  { min: 500, name: 'Speaker', icon: '🎤' }, { min: 900, name: 'Achiever', icon: '🚀' }, { min: 1500, name: 'Master', icon: '👑' },
];
export function chLevel(points = 0) {
  let k = 0; CH_LEVELS.forEach((l, i) => { if (points >= l.min) k = i; });
  const cur = CH_LEVELS[k], nxt = CH_LEVELS[k + 1];
  return { ...cur, n: k + 1, next: nxt, pct: nxt ? Math.round(((points - cur.min) / (nxt.min - cur.min)) * 100) : 100 };
}
// وقت نسبي: «قبل ساعتين» / «أمس 8:30 م»
export function seenText(ts) {
  if (!ts) return 'لا يوجد';
  const d = new Date(ts), s = (Date.now() - d) / 1000;
  if (s < 120) return 'الآن'; if (s < 3600) return `قبل ${Math.round(s / 60)} دقيقة`; if (s < 86400 && new Date().toDateString() === d.toDateString()) return `اليوم ${d.toLocaleTimeString('ar-SA', { hour: 'numeric', minute: '2-digit' })}`;
  const y = new Date(); y.setDate(y.getDate() - 1); if (y.toDateString() === d.toDateString()) return `أمس ${d.toLocaleTimeString('ar-SA', { hour: 'numeric', minute: '2-digit' })}`;
  return d.toLocaleDateString('ar-SA', { weekday: 'long', day: 'numeric', month: 'long' });
}

export const BADGES = [
  { id: 'first', icon: '🚀', name: 'الخطوة الأولى', desc: 'أكملي أول نشاط', test: s => s.attempts >= 1 },
  { id: 'p100', icon: '⭐', name: 'جامعة النقاط', desc: 'اجمعي 100 نقطة', test: s => s.points >= 100 },
  { id: 'p500', icon: '🌟', name: 'نجمة لامعة', desc: 'اجمعي 500 نقطة', test: s => s.points >= 500 },
  { id: 'p1000', icon: '👑', name: 'ملكة النقاط', desc: 'اجمعي 1000 نقطة', test: s => s.points >= 1000 },
  { id: 'perfect', icon: '💯', name: 'العلامة الكاملة', desc: 'الدرجة كاملة في نشاط', test: s => s.perfect >= 1 },
  { id: 'tests', icon: '📝', name: 'المجتهدة', desc: 'اجتازي 5 اختبارات أو مهام', test: s => s.passedActs >= 5 },
  { id: 'voice', icon: '🎙️', name: 'الصوت الذهبي', desc: 'أرسلي 10 تسجيلات صوتية', test: s => s.recordings >= 10 },
  { id: 'stars', icon: '🌠', name: 'نطق ممتاز', desc: '3 نجوم من المعلمة على تسجيل', test: s => s.threeStars >= 1 },
  { id: 'project', icon: '🎨', name: 'المبدعة', desc: 'انشري أول مشروع', test: s => s.projects >= 1 },
  { id: 'words', icon: '📒', name: 'جامعة الكلمات', desc: '20 كلمة في دفتر كلماتي', test: s => s.saved >= 20 },
  { id: 'streak', icon: '🔥', name: 'المثابرة', desc: 'تدرّبي في 5 أيام مختلفة', test: s => s.days >= 5 },
  { id: 'explorer', icon: '🧭', name: 'المستكشفة', desc: 'جرّبي 6 أنواع من الأنشطة', test: s => s.modes >= 6 },
];

export async function studentStats(p) {
  const own = p.id === state.me?.id;
  const [att, recs, projs, saved] = await Promise.all([
    db.listAttempts({ student_id: p.id }), db.listRecordings({ student_id: p.id }),
    db.listProjects({ school_id: p.school_id }), own ? db.listSaved() : Promise.resolve([]),
  ]);
  const pct = a => a.total ? a.score / a.total : 0;
  const modes = new Set(); att.forEach(a => (Array.isArray(a.details) ? a.details : []).forEach(d => modes.add(d.mode)));
  const s = {
    points: p.points || 0, attempts: att.length, perfect: att.filter(a => a.total && a.score === a.total).length,
    passedActs: att.filter(a => a.activity_id && pct(a) >= 0.7).length, recordings: recs.length,
    threeStars: recs.filter(r => r.stars === 3).length, projects: projs.filter(x => x.student_id === p.id).length,
    saved: saved.length, days: new Set(att.map(a => a.created_at.slice(0, 10))).size, modes: modes.size,
    avg: att.length ? Math.round(att.reduce((x, a) => x + pct(a), 0) / att.length * 100) : 0,
    att, recs,
  };
  s.badges = BADGES.filter(b => b.test(s)).map(b => b.id);
  return s;
}

// ======== الشهادة ========
export function drawCertificate({ name, title, line, school, date, icon = '🏅' }) {
  const W = 1600, H = 1130; const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, W, H); grad.addColorStop(0, '#EEF3FB'); grad.addColorStop(1, '#FFFFFF');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#1B2A6B'; g.lineWidth = 18; g.strokeRect(40, 40, W - 80, H - 80);
  g.strokeStyle = '#fdcb6e'; g.lineWidth = 6; g.strokeRect(78, 78, W - 156, H - 156);
  g.textAlign = 'center'; g.direction = 'rtl';
  const F = (s, w = 700) => `${w} ${s}px Tajawal, "Segoe UI", Tahoma, sans-serif`;
  g.fillStyle = '#1B2A6B'; g.font = F(46); g.fillText(school || '', W / 2, 170);
  g.font = F(130, 400); g.fillText(icon, W / 2, 330);
  g.fillStyle = '#2d3436'; g.font = F(86, 800); g.fillText('شهادة إنجاز', W / 2, 450);
  g.direction = 'ltr'; g.fillStyle = '#2F5FB3'; g.font = '800 44px Nunito, "Segoe UI", sans-serif'; g.fillText('Certificate of Achievement', W / 2, 515); g.direction = 'rtl';
  g.fillStyle = '#636e72'; g.font = F(42, 500); g.fillText('تُمنح هذه الشهادة للطالبة المتميزة', W / 2, 600);
  g.fillStyle = '#1B2A6B'; g.font = F(80, 800); g.fillText(name || '', W / 2, 700);
  g.fillStyle = '#2d3436'; g.font = F(46, 700); g.fillText(title || '', W / 2, 790);
  g.fillStyle = '#636e72'; g.font = F(36, 500); g.fillText(line || '', W / 2, 850);
  g.font = F(32, 500); g.fillText(date || new Date().toLocaleDateString('ar-SA-u-ca-gregory'), W / 2 - 450, 1000);
  g.fillText('معلمة اللغة الإنجليزية', W / 2 + 450, 1000);
  g.direction = 'ltr'; g.fillStyle = '#00b894'; g.font = '800 34px Nunito, sans-serif'; g.fillText(CONFIG.SLOGAN, W / 2, 1010);
  return c;
}
export async function showCertificate(opts) {
  await document.fonts?.ready;
  const c = drawCertificate(opts); const url = c.toDataURL('image/png');
  const m = modal(`<h3>🎓 الشهادة</h3><img class="cert-img" src="${url}" alt="شهادة"><div class="row center">
    <a class="btn" download="certificate.png" href="${url}">⬇️ تحميل</a><button class="btn ghost" data-print>🖨️ طباعة</button></div>
    <p class="muted small center">على الجوال: اضغطي مطولاً على الشهادة لحفظها في الصور</p>`, { wide: true });
  $('[data-print]', m.el).onclick = () => { const pa = $('#print-area'); pa.innerHTML = `<img src="${url}" style="width:100%">`; pa.className = 'landscape'; setTimeout(() => window.print(), 200); };
}

// ======== نافذة التسجيل الصوتي ========
export function recordModal({ title, word, onSend }) {
  const m = modal(`<h3>🎙️ ${esc(title)}</h3>
    ${word ? `<div class="rec-word en">${esc(word)}</div><div class="row center"><button class="btn ghost" data-listen>🔊 استمعي أولاً</button></div>` : ''}
    <div class="rec-box"><button class="rec-btn" data-rec><span>🎙️</span></button><div class="rec-status">اضغطي للتسجيل</div></div>
    <audio class="rec-play hidden" controls></audio>
    <div class="row center hidden" data-actions><button class="btn ghost" data-redo>إعادة</button><button class="btn" data-send>إرسال ✓</button></div>`);
  const r = new Recorder(); let blob = null, recording = false, timer;
  const btn = $('[data-rec]', m.el), st = $('.rec-status', m.el), au = $('.rec-play', m.el), acts = $('[data-actions]', m.el);
  if (word) $('[data-listen]', m.el).onclick = () => speak(word);
  btn.onclick = async () => {
    if (!recording) {
      try { await r.start(); } catch (e) { return toast(e.message, 'err'); }
      recording = true; btn.classList.add('on'); let s = 0; st.textContent = '⏺ جارٍ التسجيل… 0'; timer = setInterval(() => { st.textContent = '⏺ جارٍ التسجيل… ' + (++s); if (s >= 60) btn.click(); }, 1000);
    } else {
      clearInterval(timer); recording = false; btn.classList.remove('on'); blob = await r.stop();
      au.src = URL.createObjectURL(blob); au.classList.remove('hidden'); acts.classList.remove('hidden'); st.textContent = 'استمعي لتسجيلك ثم أرسليه'; btn.classList.add('hidden');
    }
  };
  $('[data-redo]', m.el).onclick = () => { blob = null; au.classList.add('hidden'); acts.classList.add('hidden'); btn.classList.remove('hidden'); st.textContent = 'اضغطي للتسجيل'; };
  $('[data-send]', m.el).onclick = async (e) => {
    if (!blob) return; e.target.disabled = true; e.target.textContent = '…';
    try { await onSend(blob); m.close(); } catch (err) { toast(err.message, 'err'); e.target.disabled = false; e.target.textContent = 'إرسال ✓'; }
  };
  return m;
}

// بطاقة / بانر المدرسة (الاسم + المنطقة + المنسّقة + المديرة)
export function schoolInfo(sc) {
  if (!sc) return '';
  return [sc.region && `📍 ${esc(sc.region)}`, sc.coordinator && `المنسّقة: ${esc(sc.coordinator)}`, sc.principal && `مديرة المدرسة: ${esc(sc.principal)}`,
    sc.teachers && `المعلمات: ${esc(sc.teachers)}`].filter(Boolean).map(x => `<small>${x}</small>`).join('');
}
export const schoolBanner = (sc) => sc ? `<div class="school-banner"><span class="s-ic">${esc(sc.icon || '🏫')}</span><div><b>${esc(sc.name)}</b>${schoolInfo(sc)}</div></div>` : '';
