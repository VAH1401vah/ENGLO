// طبقة البيانات: نفس الدوال تعمل مع Supabase (أونلاين) أو التخزين المحلي (تجريبي)
import { CONFIG } from './config.js';

// ===== التاريخ بتوقيت الرياض (UTC+3 بدون توقيت صيفي) — الأسبوع يبدأ الأحد =====
export const ksaDay = (d = new Date()) => new Date(new Date(d).getTime() + 3 * 3600e3).toISOString().slice(0, 10);
export const ksaWeekStart = (d = new Date()) => { const x = new Date(ksaDay(d) + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - x.getUTCDay()); return x.toISOString().slice(0, 10); };
export const ksaTs = day => new Date(new Date(day + 'T00:00:00Z').getTime() - 3 * 3600e3).toISOString();
const addDays = (day, n) => { const x = new Date(day + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

export const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
  : 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36));
const now = () => new Date().toISOString();
const dayStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.toISOString(); };
const rand4 = () => String(Math.floor(1000 + Math.random() * 9000));
const rand5 = () => String(Math.floor(10000 + Math.random() * 90000));
const byDate = (a, b) => (b.created_at || '').localeCompare(a.created_at || '');
export const studentEmail = (login) => `s${login}@${CONFIG.STUDENT_EMAIL_DOMAIN}`;
export const studentPassword = (login, code) => `EW-${code}-${login}`;

export const POINTS = { perCorrect: 5, passBonus: 20, passRatio: 0.7, project: 20, star: 5 };
export function calcAttemptPoints(score, total) {
  total = Math.max(0, Math.min(total, 50)); score = Math.max(0, Math.min(score, total));
  return score * POINTS.perCorrect + (total > 0 && score >= POINTS.passRatio * total ? POINTS.passBonus : 0);
}

export let db = null;
export async function initDB() {
  db = (CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY) ? await createSupabaseDB() : createLocalDB();
  return db;
}

function blobToDataURL(blob) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
}
function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('تعذّر تحميل ' + src)); document.head.appendChild(s); });
}

// =============================================================
//  الوضع التجريبي (localStorage)
// =============================================================
function seed() {
  const school = { id: uuid(), name: 'مدرسة تجريبية', region: 'تجربة', coordinator: 'منسّقة تجريبية', principal: 'مديرة تجريبية', icon: '🌟', created_at: now() };
  const c1 = { id: uuid(), school_id: school.id, name: '١/١', grade: 'الأول المتوسط', created_at: now() };
  const c2 = { id: uuid(), school_id: school.id, name: '٢/١', grade: 'الثاني المتوسط', created_at: now() };
  const admin = { id: uuid(), role: 'admin', full_name: 'المديرة العامة', school_id: school.id, class_id: null, points: 0, created_at: now() };
  const teacher = { id: uuid(), role: 'teacher', full_name: 'معلمة تجريبية', school_id: school.id, class_id: null, points: 0, created_at: now() };
  const studs = [
    ['طالبة تجريبية ١', '11111', '1111', c1, 120], ['طالبة تجريبية ٢', '22222', '2222', c1, 85],
    ['طالبة تجريبية ٣', '33333', '3333', c1, 40], ['طالبة تجريبية ٤', '44444', '4444', c2, 60],
  ].map(([n, l, c, cl, pts]) => ({ p: { id: uuid(), role: 'student', full_name: n, school_id: school.id, class_id: cl.id, login_no: l, points: pts, created_at: now() }, l, c }));
  const L = (title, unit, lines) => ({
    id: uuid(), school_id: school.id, class_id: null, title, unit, created_by: teacher.id, created_at: now(),
    words: lines.map(s => { const [en, ar, sentence, category] = s.split('|').map(x => x.trim()); return { en, ar, sentence, category }; }),
  });
  const jobs = L('Jobs — المهن', 'Jobs', [
    'doctor|طبيبة|The doctor works in a hospital.|Health', 'nurse|ممرضة|The nurse helps sick people.|Health',
    'dentist|طبيبة أسنان|I visit the dentist twice a year.|Health', 'teacher|معلمة|My teacher is very kind.|School',
    'student|طالبة|She is a good student.|School', 'librarian|أمينة مكتبة|The librarian gives me books.|School',
    'pilot|طيار|The pilot flies the plane.|Transport', 'driver|سائق|The bus driver drives carefully.|Transport',
    'captain|قبطان|The captain sails the ship.|Transport', 'engineer|مهندسة|The engineer builds bridges.|',
  ]);
  const food = L('Food — الطعام', 'Food', [
    'apple|تفاحة|I eat an apple every day.|Fruits', 'banana|موزة|The monkey likes the banana.|Fruits',
    'orange|برتقالة|This orange is sweet.|Fruits', 'carrot|جزرة|A carrot is good for your eyes.|Vegetables',
    'tomato|طماطم|I put a tomato in the salad.|Vegetables', 'potato|بطاطس|My mother cooks a potato soup.|Vegetables',
    'milk|حليب|I drink milk in the morning.|Drinks', 'juice|عصير|Mango juice is my favorite.|Drinks',
    'water|ماء|Drink water every day.|Drinks',
  ]);
  Object.assign(jobs, { grade: 'الأول المتوسط', unit_no: 1 }); Object.assign(food, { grade: 'الأول المتوسط', unit_no: 2 });
  const act = { id: uuid(), school_id: school.id, class_id: c1.id, list_id: jobs.id, kind: 'test', title: 'اختبار المهن القصير', types: ['meaning', 'sentence', 'match', 'odd'], question_count: 10, due_date: null, created_by: teacher.id, created_at: now() };
  return {
    session: null, schools: [school], classes: [c1, c2],
    profiles: [admin, teacher, ...studs.map(s => s.p)],
    creds: [{ email: 'admin@demo.com', password: '123456', user_id: admin.id }, { email: 'teacher@demo.com', password: '123456', user_id: teacher.id },
      ...studs.map(s => ({ login: s.l, code: s.c, user_id: s.p.id }))],
    word_lists: [jobs, food], activities: [act], attempts: [],
    points_log: studs.map(s => ({ id: uuid(), student_id: s.p.id, school_id: school.id, points: s.p.points, reason: 'نقاط البداية', source: 'bonus', created_at: now() })),
    recordings: [], projects: [], likes: [], saved: [], units: [], competitions: [], entries: [], honors: [],
    announcements: [{ id: uuid(), school_id: school.id, class_id: null, title: 'مرحباً بكن في Englo ✨', body: 'هذا إعلان تجريبي — المعلمة تكتب الإعلانات من صفحتها.', icon: '📢', created_at: now() }],
    messages: [{ id: uuid(), school_id: school.id, from_id: teacher.id, to_id: null, class_id: c1.id, body: 'أهلاً بكن في Englo ✨ هذه رسالة تجريبية', created_at: now() }],
  };
}

function createLocalDB() {
  const KEY = 'englo_demo_v2';
  let S; try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; }
  if (!S) S = seed();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { throw new Error('مساحة الوضع التجريبي ممتلئة'); } };
  save();
  const me = () => S.profiles.find(p => p.id === S.session) || null;
  const need = () => { const m = me(); if (!m) throw new Error('سجّلي الدخول أولاً'); return m; };
  const addPoints = (student_id, points, reason, source) => {
    if (!points) return; const p = S.profiles.find(x => x.id === student_id); if (!p) return;
    S.points_log.push({ id: uuid(), student_id, school_id: p.school_id, points, reason, source, created_at: now() });
    p.points = (p.points || 0) + points;
  };
  const putMedia = async (blob) => {
    const id = 'm_' + uuid(); const url = await blobToDataURL(blob);
    try { localStorage.setItem('ew_media_' + id, url); } catch { throw new Error('الملف كبير على الوضع التجريبي'); }
    return id;
  };
  const upsert = (arr, obj) => { const i = arr.findIndex(x => x.id === obj.id); if (i >= 0) arr[i] = { ...arr[i], ...obj }; else arr.push({ id: uuid(), created_at: now(), ...obj }); return obj.id ? arr.find(x => x.id === obj.id) : arr[arr.length - 1]; };

  return {
    mode: 'demo',
    async reset() { localStorage.removeItem(KEY); S = seed(); save(); },
    async getSession() { return me(); },
    async loginStudent(login, code) {
      const c = S.creds.find(c => c.login === String(login).trim() && c.code === String(code).trim());
      if (!c || !S.profiles.some(p => p.id === c.user_id)) throw new Error('رقم الدخول أو الرمز السري غير صحيح');
      S.session = c.user_id; save(); return me();
    },
    async loginStaff(email, password) {
      const c = S.creds.find(c => c.email === email.trim().toLowerCase() && c.password === password);
      if (!c) throw new Error('البريد أو كلمة المرور غير صحيحة');
      S.session = c.user_id; save(); return me();
    },
    async signupTeacher({ email, password, full_name, school_id }) {
      email = email.trim().toLowerCase();
      if (S.creds.some(c => c.email === email)) throw new Error('البريد مسجّل مسبقاً');
      const id = uuid(); S.profiles.push({ id, role: 'pending', full_name, school_id, class_id: null, points: 0, created_at: now() });
      S.creds.push({ email, password, user_id: id }); S.session = id; save(); return me();
    },
    async logout() { S.session = null; save(); },

    async listSchools() { return [...S.schools]; },
    async addSchool(o) { if (typeof o === 'string') o = { name: o }; const s = { id: uuid(), icon: '🏫', ...o, created_at: now() }; S.schools.push(s); save(); return s; },
    async updateSchool(id, patch) { const s = S.schools.find(x => x.id === id); Object.assign(s, patch); save(); return s; },
    async deleteSchool(id) { S.schools = S.schools.filter(s => s.id !== id); S.classes = S.classes.filter(c => c.school_id !== id); save(); },
    async listClasses(school_id) { return S.classes.filter(c => !school_id || c.school_id === school_id).sort((a, b) => a.name.localeCompare(b.name, 'ar')); },
    async addClass(o) { const c = { id: uuid(), ...o, created_at: now() }; S.classes.push(c); save(); return c; },
    async deleteClass(id) { S.classes = S.classes.filter(c => c.id !== id); S.profiles.forEach(p => { if (p.class_id === id) p.class_id = null; }); save(); },

    async listProfiles({ school_id, class_id, role } = {}) {
      return S.profiles.filter(p => (!school_id || p.school_id === school_id) && (!class_id || p.class_id === class_id)
        && (!role || (Array.isArray(role) ? role.includes(p.role) : p.role === role)))
        .sort((a, b) => a.full_name.localeCompare(b.full_name, 'ar'));
    },
    async addStudent({ full_name, class_id, school_id }) {
      let login; do { login = rand5(); } while (S.creds.some(c => c.login === login));
      const code = rand4(); const id = uuid();
      const p = { id, role: 'student', full_name, school_id, class_id, login_no: login, points: 0, created_at: now() };
      S.profiles.push(p); S.creds.push({ login, code, user_id: id }); save();
      return { profile: p, login_no: login, code };
    },
    async getCodes(ids) { const m = {}; S.creds.forEach(c => { if (c.code && ids.includes(c.user_id)) m[c.user_id] = c.code; }); return m; },
    async updateProfile(id, patch) { const p = S.profiles.find(x => x.id === id); Object.assign(p, patch); save(); return p; },
    async deleteProfile(id) { S.profiles = S.profiles.filter(p => p.id !== id); S.creds = S.creds.filter(c => c.user_id !== id); save(); },

    async listWordLists({ school_id, class_id, grade } = {}) {
      return S.word_lists.filter(l => (!school_id || l.school_id === school_id) && (!class_id || !l.class_id || l.class_id === class_id) && (!grade || l.grade === grade)).sort(byDate);
    },
    async listUnits({ school_id, grade } = {}) { S.units ||= []; return S.units.filter(u => u.school_id === school_id && (!grade || u.grade === grade)); },
    async saveUnit(u) { S.units ||= []; const i = S.units.findIndex(x => x.school_id === u.school_id && x.grade === u.grade && x.no === u.no);
      if (i >= 0) S.units[i] = { ...S.units[i], ...u }; else S.units.push({ id: uuid(), ...u }); save(); },
    async getWordList(id) { return S.word_lists.find(l => l.id === id) || null; },
    async saveWordList(l) { const r = upsert(S.word_lists, l); save(); return r; },
    async deleteWordList(id) { S.word_lists = S.word_lists.filter(l => l.id !== id); S.activities = S.activities.filter(a => a.list_id !== id); save(); },

    async listActivities({ school_id, class_id } = {}) {
      return S.activities.filter(a => (!school_id || a.school_id === school_id) && (!class_id || !a.class_id || a.class_id === class_id)).sort(byDate);
    },
    async getActivity(id) { return S.activities.find(a => a.id === id) || null; },
    async saveActivity(a) { const r = upsert(S.activities, a); save(); return r; },
    async deleteActivity(id) { S.activities = S.activities.filter(a => a.id !== id); save(); },

    async addAttempt(a) {
      const m = need(); const since = dayStart();
      const already = S.attempts.some(x => x.student_id === m.id && x.mode === a.mode && (x.list_id || null) === (a.list_id || null)
        && (x.activity_id || null) === (a.activity_id || null) && (x.title || null) === (a.title || null) && x.created_at >= ksaTs(ksaDay()));
      const total = Math.min(a.total, 50); const score = Math.min(a.score, total);
      const points = already || !score ? 0 : calcAttemptPoints(score, total);
      const row = { id: uuid(), ...a, score, total, student_id: m.id, school_id: m.school_id, class_id: m.class_id, points, created_at: now() };
      S.attempts.push(row);
      if (String(a.mode).startsWith('adv')) { if (points) { (S.challenge_log ||= []).push({ id: uuid(), student_id: m.id, school_id: m.school_id, points, reason: a.title || a.mode, created_at: now() }); m.challenge_points = (m.challenge_points || 0) + points; } }
      else addPoints(m.id, points, a.title || a.mode, 'attempt');
      save(); return row;
    },
    async listAttempts({ student_id, class_id, activity_id, school_id } = {}) {
      return S.attempts.filter(x => (!student_id || x.student_id === student_id) && (!class_id || x.class_id === class_id)
        && (!activity_id || x.activity_id === activity_id) && (!school_id || x.school_id === school_id)).sort(byDate);
    },
    async listPointsLog({ student_id }) { return S.points_log.filter(l => l.student_id === student_id).sort(byDate); },
    async touchSeen() { const m = need(); const last = m.last_seen_at; const ret = (!last || Date.now() - new Date(last) > 1800e3) ? last : m.prev_seen_at;
      if (!last || Date.now() - new Date(last) > 1800e3) m.prev_seen_at = last; m.last_seen_at = now(); save(); return ret || null; },
    async pointsSummary(student_id) {
      const me = S.profiles.find(p => p.id === (student_id || need().id)); const d0 = ksaDay(), w0 = ksaWeekStart();
      const sum = (id, from, to) => S.points_log.filter(l => l.student_id === id && l.created_at >= ksaTs(from) && (!to || l.created_at < ksaTs(to))).reduce((a, l) => a + l.points, 0);
      const st = S.profiles.filter(p => p.role === 'student' && p.school_id === me.school_id).map(p => ({ id: p.id, class_id: p.class_id, term: p.points, week: sum(p.id, w0) }));
      const mine = st.find(x => x.id === me.id) || { week: 0, term: me.points };
      return { today: sum(me.id, d0), week: mine.week, term: me.points, challenge: me.challenge_points || 0, prev_week: sum(me.id, addDays(w0, -7), w0),
        days: [0, 1, 2, 3, 4, 5, 6].map(i => sum(me.id, addDays(w0, i), addDays(w0, i + 1))), week_start: w0,
        rank_class_week: 1 + st.filter(x => x.class_id === me.class_id && x.week > mine.week).length, rank_school_week: 1 + st.filter(x => x.week > mine.week).length,
        rank_class_term: 1 + st.filter(x => x.class_id === me.class_id && x.term > me.points).length, rank_school_term: 1 + st.filter(x => x.term > me.points).length,
        class_count: st.filter(x => x.class_id === me.class_id).length, school_count: st.length, last_seen: me.last_seen_at, prev_seen: me.prev_seen_at };
    },
    async weeklyStars({ school_id, week }) { const w = week || addDays(ksaWeekStart(), -7); const best = {};
      S.profiles.filter(p => p.role === 'student' && p.school_id === school_id && p.class_id).forEach(p => {
        const pts = S.points_log.filter(l => l.student_id === p.id && l.created_at >= ksaTs(w) && l.created_at < ksaTs(addDays(w, 7))).reduce((a, l) => a + l.points, 0);
        if (pts > 0 && (!best[p.class_id] || pts > best[p.class_id].points)) best[p.class_id] = { class_id: p.class_id, student_id: p.id, full_name: p.full_name, points: pts }; });
      return Object.values(best).sort((a, b) => b.points - a.points); },
    async challengeLeaderboard({ school_id, class_id }) { return S.profiles.filter(p => p.role === 'student' && p.school_id === school_id && (p.challenge_points || 0) > 0 && (!class_id || p.class_id === class_id))
      .map(p => ({ student_id: p.id, full_name: p.full_name, class_id: p.class_id, points: p.challenge_points })).sort((a, b) => b.points - a.points); },
    async awardPoints({ student_id, points, reason }) { addPoints(student_id, +points, reason, 'bonus'); save(); },
    async leaderboard({ school_id, class_id, since }) {
      return S.profiles.filter(p => p.role === 'student' && p.school_id === school_id && (!class_id || p.class_id === class_id))
        .map(p => ({ student_id: p.id, full_name: p.full_name, class_id: p.class_id,
          points: since ? S.points_log.filter(l => l.student_id === p.id && l.created_at >= since).reduce((a, b) => a + b.points, 0) : p.points }))
        .sort((a, b) => b.points - a.points);
    },

    async addRecording({ blob, word, list_id }) {
      const m = need(); const audio_path = await putMedia(blob);
      const r = { id: uuid(), student_id: m.id, class_id: m.class_id, school_id: m.school_id, list_id, word, audio_path, stars: null, feedback: null, created_at: now() };
      S.recordings.push(r); save(); return r;
    },
    async listRecordings({ student_id, school_id, class_id } = {}) {
      return S.recordings.filter(r => (!student_id || r.student_id === student_id) && (!school_id || r.school_id === school_id) && (!class_id || r.class_id === class_id)).sort(byDate);
    },
    async reviewRecording(id, { stars, feedback }) {
      const r = S.recordings.find(x => x.id === id); const first = r.stars == null && stars;
      Object.assign(r, { stars, feedback, reviewed_at: now() });
      if (first) addPoints(r.student_id, stars * POINTS.star, 'تسجيل صوتي: ' + r.word, 'recording'); save();
    },
    async deleteRecording(id) { S.recordings = S.recordings.filter(r => r.id !== id); save(); },
    async mediaUrl(path) { return localStorage.getItem('ew_media_' + path) || ''; },

    async listMessages() {
      const m = need(); const staff = m.role === 'teacher' || m.role === 'admin';
      return S.messages.filter(x => x.from_id === m.id || x.to_id === m.id
        || (!x.to_id && (x.class_id === m.class_id || (staff && x.school_id === m.school_id)))).sort((a, b) => a.created_at.localeCompare(b.created_at));
    },
    async sendMessage({ to_id = null, class_id = null, body = '', blob = null, as_parent = false }) {
      const m = need(); const audio_path = blob ? await putMedia(blob) : null;
      const r = { id: uuid(), school_id: m.school_id, from_id: m.id, to_id, class_id, body, audio_path, as_parent, created_at: now() };
      S.messages.push(r); save(); return r;
    },

    async listProjects({ school_id }) {
      const m = need();
      return S.projects.filter(p => p.school_id === school_id).map(p => ({ kind: 'image', ...p, comments: (S.pcomments || []).filter(c => c.project_id === p.id).length,
        likes: S.likes.filter(l => l.project_id === p.id).length, liked: S.likes.some(l => l.project_id === p.id && l.user_id === m.id) })).sort(byDate);
    },
    async listComments(project_id) { return (S.pcomments || []).filter(c => c.project_id === project_id).sort((a, b) => a.created_at.localeCompare(b.created_at)); },
    async addComment(project_id, body) {
      const m = need(); const p = S.projects.find(x => x.id === project_id); if (!p) throw new Error('المشروع غير موجود');
      if (m.role === 'student') { if (S.schools.find(s => s.id === p.school_id)?.comments_on === false) throw new Error('التعليقات مقفلة حالياً');
        if (m.can_comment === false) throw new Error('التعليق غير متاح لحسابك حالياً'); }
      const c = { id: uuid(), project_id, user_id: m.id, school_id: p.school_id, body: String(body).trim().slice(0, 300), created_at: now() };
      (S.pcomments ||= []).push(c); save(); return c;
    },
    async deleteComment(id) { S.pcomments = (S.pcomments || []).filter(c => c.id !== id); save(); },
    async setSchoolComments(school_id, on) { const s = S.schools.find(x => x.id === school_id); if (s) s.comments_on = on; save(); },
    async addProject({ title, description, blob, kind = 'image', link_url = null }) {
      const m = need(); const image_path = blob ? await putMedia(blob) : null;
      const p = { id: uuid(), student_id: m.id, school_id: m.school_id, class_id: m.class_id, title, description, image_path, kind, link_url, teacher_comment: null, created_at: now() };
      S.projects.push(p); if (m.role === 'student') addPoints(m.id, POINTS.project, 'مشروع: ' + title, 'project'); save(); return p;
    },
    async toggleLike(project_id) {
      const m = need(); const i = S.likes.findIndex(l => l.project_id === project_id && l.user_id === m.id);
      if (i >= 0) S.likes.splice(i, 1); else S.likes.push({ project_id, user_id: m.id }); save();
    },
    async commentProject(id, teacher_comment) { S.projects.find(p => p.id === id).teacher_comment = teacher_comment; save(); },
    async deleteProject(id) { S.projects = S.projects.filter(p => p.id !== id); save(); },

    async listSaved() { const m = need(); return S.saved.filter(s => s.student_id === m.id).sort(byDate); },
    async saveWord({ en, ar }) { const m = need(); if (!S.saved.some(s => s.student_id === m.id && s.en === en)) S.saved.push({ student_id: m.id, en, ar, created_at: now() }); save(); },
    async removeSaved(en) { const m = need(); S.saved = S.saved.filter(s => !(s.student_id === m.id && s.en === en)); save(); },
    async aiGenerate() { throw new Error('الذكاء الاصطناعي يعمل بعد ربط قاعدة البيانات (Supabase)'); },
    async aiStatus() { return false; },
    async aiSpeak() { throw new Error('AI works after connecting the database.'); },
    // ===== التفاعل بين المدارس (تجريبي) =====
    async schoolsCup({ since } = {}) {
      return S.schools.map(sc => { const st = S.profiles.filter(p => p.role === 'student' && p.school_id === sc.id);
        const pts = st.reduce((a, p) => a + (since ? S.points_log.filter(l => l.student_id === p.id && l.created_at >= since).reduce((x, l) => x + l.points, 0) : p.points), 0);
        return { school_id: sc.id, name: sc.name, icon: sc.icon, students: st.length, points: pts, avg_points: st.length ? Math.round(pts / st.length * 10) / 10 : null }; })
        .sort((a, b) => (b.avg_points ?? -1) - (a.avg_points ?? -1));
    },
    async globalLeaderboard({ since, grade } = {}) {
      return S.profiles.filter(p => p.role === 'student').map(p => { const c = S.classes.find(x => x.id === p.class_id); const sc = S.schools.find(x => x.id === p.school_id);
        return { student_id: p.id, full_name: p.full_name, school_name: sc?.name, school_icon: sc?.icon, grade: c?.grade, class_name: c?.name,
          points: since ? S.points_log.filter(l => l.student_id === p.id && l.created_at >= since).reduce((a, l) => a + l.points, 0) : p.points }; })
        .filter(r => r.points > 0 && (!grade || r.grade === grade)).sort((a, b) => b.points - a.points).slice(0, 50);
    },
    async listCompetitions() { return [...(S.competitions || [])].sort((a, b) => b.starts_at.localeCompare(a.starts_at)); },
    async saveCompetition(o) { S.competitions ||= []; const r = upsert(S.competitions, o); save(); return r; },
    async deleteCompetition(id) { S.competitions = S.competitions.filter(c => c.id !== id); save(); },
    async updateCompetition(id, patch) { Object.assign(S.competitions.find(c => c.id === id), patch); save(); },
    async myEntries() { const m = need(); return (S.entries || []).filter(e => e.student_id === m.id); },
    async addEntry({ competition_id, score, total, duration_ms }) {
      const m = need(); const c = S.competitions.find(x => x.id === competition_id); const t = now();
      if (!c || t < c.starts_at || t > c.ends_at) throw new Error('المسابقة غير متاحة الآن');
      if (S.entries.some(e => e.competition_id === competition_id && e.student_id === m.id)) throw new Error('شاركتِ في هذه المسابقة من قبل');
      const cl = S.classes.find(x => x.id === m.class_id); total = Math.min(total, 50); score = Math.min(score, total);
      const e = { id: uuid(), competition_id, student_id: m.id, school_id: m.school_id, grade: cl?.grade, score, total, duration_ms, created_at: t };
      S.entries.push(e); addPoints(m.id, score * 5, 'مسابقة: ' + c.title, 'competition'); save(); return e;
    },
    async competitionResults(id) {
      return (S.entries || []).filter(e => e.competition_id === id).map(e => { const p = S.profiles.find(x => x.id === e.student_id) || {}; const sc = S.schools.find(x => x.id === e.school_id) || {};
        return { student_id: e.student_id, full_name: p.full_name, school_name: sc.name, school_icon: sc.icon, grade: e.grade, score: e.score, total: e.total, pct: e.total ? Math.round(e.score / e.total * 100) : 0, duration_ms: e.duration_ms }; })
        .sort((a, b) => b.pct - a.pct || (a.duration_ms || 0) - (b.duration_ms || 0));
    },
    async hallOfFame() {
      return [...(S.honors || [])].sort((a, b) => b.created_at.localeCompare(a.created_at)).map(h => { const p = S.profiles.find(x => x.id === h.student_id) || {};
        const sc = S.schools.find(x => x.id === p.school_id) || {}; const c = S.classes.find(x => x.id === p.class_id) || {};
        return { ...h, full_name: p.full_name, school_name: sc.name, school_icon: sc.icon, grade: c.grade }; });
    },
    async addHonor(o) { S.honors ||= []; const p = S.profiles.find(x => x.id === o.student_id); S.honors.push({ id: uuid(), icon: '🎖️', kind: 'manual', ...o, school_id: p?.school_id, created_at: now() }); save(); },
    async deleteHonor(id) { S.honors = S.honors.filter(h => h.id !== id); save(); },
    async listSharedLists({ exclude } = {}) { return S.word_lists.filter(l => l.shared && l.school_id !== exclude).sort(byDate); },

    async listAnnouncements({ school_id, class_id } = {}) { S.announcements ||= []; const m = me();
      return S.announcements.filter(a => a.school_id === school_id && (!a.class_id || !class_id || a.class_id === class_id)).sort(byDate); },
    async addAnnouncement(o) { S.announcements ||= []; const a = { id: uuid(), icon: '📢', ...o, created_at: now() }; S.announcements.push(a); save(); return a; },
    async deleteAnnouncement(id) { S.announcements = (S.announcements || []).filter(a => a.id !== id); save(); },
  };
}

// =============================================================
//  Supabase (أونلاين)
// =============================================================
const ERR = [
  [/Invalid login credentials/i, 'بيانات الدخول غير صحيحة'],
  [/already registered|already exists/i, 'الحساب مسجّل مسبقاً'],
  [/Password should be/i, 'كلمة المرور قصيرة (٦ أحرف على الأقل)'],
  [/rate limit/i, 'محاولات كثيرة، انتظري دقيقة ثم أعيدي المحاولة'],
  [/row-level security|permission denied|not allowed|غير مسموح/i, 'ليس لديك صلاحية لهذه العملية'],
  [/Email not confirmed/i, 'البريد غير مؤكد — عطّلي "Confirm email" في إعدادات Supabase'],
  [/Failed to fetch|NetworkError/i, 'تحقّقي من اتصال الإنترنت'],
];
const tr = (m) => { for (const [re, t] of ERR) if (re.test(m)) return t; return m; };

async function createSupabaseDB() {
  await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js');
  const { createClient } = window.supabase;
  const sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
  const ok = ({ data, error }) => { if (error) throw new Error(tr(error.message)); return data; };
  let me = null;
  const need = () => { if (!me) throw new Error('سجّلي الدخول أولاً'); return me; };
  const urlCache = new Map();
  const upload = async (blob) => {
    const m = need();
    const t = blob.type || '';
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm',
      'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/webm': 'webm', 'audio/mpeg': 'mp3' }[t.split(';')[0]] || (t.includes('mp4') ? 'm4a' : t.includes('webm') ? 'webm' : 'bin');
    const path = `${m.school_id}/${m.id}/${uuid()}.${ext}`;
    ok(await sb.storage.from('media').upload(path, blob, { contentType: t || undefined, upsert: false }));
    return path;
  };
  const sel = (t) => sb.from(t).select('*');

  return {
    mode: 'live',
    async getSession() {
      const { data: { session } } = await sb.auth.getSession();
      if (!session) return (me = null);
      me = ok(await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle());
      return me;
    },
    async loginStudent(login, code) {
      login = String(login).trim(); code = String(code).trim();
      const { error } = await sb.auth.signInWithPassword({ email: studentEmail(login), password: studentPassword(login, code) });
      if (error) throw new Error(/fetch/i.test(error.message) ? tr(error.message) : 'رقم الدخول أو الرمز السري غير صحيح');
      const p = await this.getSession(); if (!p) { await sb.auth.signOut(); throw new Error('الحساب غير موجود — راجعي معلمتك'); } return p;
    },
    async loginStaff(email, password) {
      ok(await sb.auth.signInWithPassword({ email: email.trim(), password }));
      return this.getSession();
    },
    async signupTeacher({ email, password, full_name, school_id }) {
      ok(await sb.auth.signUp({ email: email.trim(), password, options: { data: { role: 'teacher', full_name, school_id } } }));
      return this.getSession();
    },
    async logout() { await sb.auth.signOut(); me = null; },

    async listSchools() { return ok(await sel('schools').order('created_at')); },
    async addSchool(o) { if (typeof o === 'string') o = { name: o }; return ok(await sb.from('schools').insert(o).select().single()); },
    async updateSchool(id, patch) { return ok(await sb.from('schools').update(patch).eq('id', id).select().single()); },
    async deleteSchool(id) { ok(await sb.from('schools').delete().eq('id', id)); },
    async listClasses(school_id) { let q = sel('classes').order('name'); if (school_id) q = q.eq('school_id', school_id); return ok(await q); },
    async addClass(o) { return ok(await sb.from('classes').insert(o).select().single()); },
    async deleteClass(id) { ok(await sb.from('classes').delete().eq('id', id)); },

    async listProfiles({ school_id, class_id, role } = {}) {
      let q = sel('profiles').order('full_name');
      if (school_id) q = q.eq('school_id', school_id); if (class_id) q = q.eq('class_id', class_id);
      if (role) q = Array.isArray(role) ? q.in('role', role) : q.eq('role', role);
      return ok(await q);
    },
    async addStudent({ full_name, class_id, school_id }) {
      const tmp = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY,
        { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'ew-tmp-' + uuid() } });
      for (let tries = 0; tries < 6; tries++) {
        const login = rand5(), code = rand4();
        const { data, error } = await tmp.auth.signUp({ email: studentEmail(login), password: studentPassword(login, code),
          options: { data: { role: 'student', full_name, school_id, class_id, login_no: login } } });
        if (error) { if (/registered|exists|Database error/i.test(error.message)) continue; throw new Error(tr(error.message)); }
        const id = data.user.id;
        ok(await sb.from('student_codes').upsert({ student_id: id, code }));
        const profile = ok(await sb.from('profiles').select('*').eq('id', id).single());
        return { profile, login_no: login, code };
      }
      throw new Error('تعذّر إنشاء رقم دخول، أعيدي المحاولة');
    },
    async getCodes(ids) {
      if (!ids.length) return {}; const rows = ok(await sb.from('student_codes').select('*').in('student_id', ids));
      return Object.fromEntries(rows.map(r => [r.student_id, r.code]));
    },
    async updateProfile(id, patch) { return ok(await sb.from('profiles').update(patch).eq('id', id).select().single()); },
    async deleteProfile(id) { ok(await sb.from('profiles').delete().eq('id', id)); },

    async listWordLists({ school_id, class_id, grade } = {}) {
      let q = sel('word_lists').order('created_at', { ascending: false });
      if (school_id) q = q.eq('school_id', school_id); if (class_id) q = q.or(`class_id.is.null,class_id.eq.${class_id}`); if (grade) q = q.eq('grade', grade);
      return ok(await q);
    },
    async listUnits({ school_id, grade } = {}) { let q = sel('units').eq('school_id', school_id); if (grade) q = q.eq('grade', grade); return ok(await q); },
    async saveUnit(u) { ok(await sb.from('units').upsert(u, { onConflict: 'school_id,grade,no' })); },
    async getWordList(id) { return ok(await sel('word_lists').eq('id', id).maybeSingle()); },
    async saveWordList(l) { return ok(await sb.from('word_lists').upsert(l).select().single()); },
    async deleteWordList(id) { ok(await sb.from('word_lists').delete().eq('id', id)); },

    async listActivities({ school_id, class_id } = {}) {
      let q = sel('activities').order('created_at', { ascending: false });
      if (school_id) q = q.eq('school_id', school_id); if (class_id) q = q.or(`class_id.is.null,class_id.eq.${class_id}`);
      return ok(await q);
    },
    async getActivity(id) { return ok(await sel('activities').eq('id', id).maybeSingle()); },
    async saveActivity(a) { return ok(await sb.from('activities').upsert(a).select().single()); },
    async deleteActivity(id) { ok(await sb.from('activities').delete().eq('id', id)); },

    async addAttempt(a) {
      const row = ok(await sb.from('attempts').insert({ list_id: a.list_id || null, activity_id: a.activity_id || null, mode: a.mode, title: a.title,
        score: a.score, total: a.total, details: a.details || null, student_id: need().id }).select().single());
      await this.getSession(); return row;
    },
    async listAttempts({ student_id, class_id, activity_id, school_id } = {}) {
      let q = sel('attempts').order('created_at', { ascending: false }).limit(2000);
      if (student_id) q = q.eq('student_id', student_id); if (class_id) q = q.eq('class_id', class_id);
      if (activity_id) q = q.eq('activity_id', activity_id); if (school_id) q = q.eq('school_id', school_id);
      return ok(await q);
    },
    async listPointsLog({ student_id }) { return ok(await sel('points_log').eq('student_id', student_id).order('created_at', { ascending: false }).limit(300)); },
    async touchSeen() { const r = await sb.rpc('touch_seen'); return r.error ? null : r.data; },
    async pointsSummary(student_id) { return ok(await sb.rpc('points_summary', { p_student: student_id || null })); },
    async weeklyStars({ school_id, week }) { const r = await sb.rpc('weekly_stars', { p_school: school_id, p_week: week || null }); return r.error ? [] : r.data; },
    async challengeLeaderboard({ school_id, class_id }) { return ok(await sb.rpc('challenge_leaderboard', { p_school: school_id, p_class: class_id || null })); },
    async awardPoints({ student_id, points, reason }) { ok(await sb.from('points_log').insert({ student_id, points: +points, reason, source: 'bonus' })); },
    async leaderboard({ school_id, class_id, since }) {
      return ok(await sb.rpc('leaderboard', { p_school: school_id, p_class: class_id || null, p_since: since || null }));
    },

    async addRecording({ blob, word, list_id }) {
      const audio_path = await upload(blob);
      return ok(await sb.from('recordings').insert({ word, list_id: list_id || null, audio_path, student_id: need().id }).select().single());
    },
    async listRecordings({ student_id, school_id, class_id } = {}) {
      let q = sel('recordings').order('created_at', { ascending: false }).limit(500);
      if (student_id) q = q.eq('student_id', student_id); if (school_id) q = q.eq('school_id', school_id); if (class_id) q = q.eq('class_id', class_id);
      return ok(await q);
    },
    async reviewRecording(id, { stars, feedback }) { ok(await sb.from('recordings').update({ stars, feedback, reviewed_at: now() }).eq('id', id)); },
    async deleteRecording(id) { ok(await sb.from('recordings').delete().eq('id', id)); },
    async mediaUrl(path) {
      if (!path) return ''; const c = urlCache.get(path); if (c && c.exp > Date.now()) return c.url;
      const { data, error } = await sb.storage.from('media').createSignedUrl(path, 3600);
      if (error) return ''; urlCache.set(path, { url: data.signedUrl, exp: Date.now() + 3500e3 }); return data.signedUrl;
    },

    async listMessages() { return ok(await sel('messages').order('created_at').limit(1000)); },
    async sendMessage({ to_id = null, class_id = null, body = '', blob = null, as_parent = false }) {
      const audio_path = blob ? await upload(blob) : null;
      return ok(await sb.from('messages').insert({ to_id, class_id, body, audio_path, as_parent, from_id: need().id }).select().single());
    },
    // ===== التفاعل بين المدارس =====
    async schoolsCup({ since } = {}) { return ok(await sb.rpc('schools_cup', { p_since: since || null })); },
    async globalLeaderboard({ since, grade } = {}) { return ok(await sb.rpc('global_leaderboard', { p_since: since || null, p_grade: grade || null })); },
    async listCompetitions() { return ok(await sel('competitions').order('starts_at', { ascending: false }).limit(100)); },
    async saveCompetition(o) { return ok(await sb.from('competitions').upsert(o).select().single()); },
    async deleteCompetition(id) { ok(await sb.from('competitions').delete().eq('id', id)); },
    async updateCompetition(id, patch) { ok(await sb.from('competitions').update(patch).eq('id', id)); },
    async myEntries() { return ok(await sel('competition_entries').eq('student_id', need().id)); },
    async addEntry({ competition_id, score, total, duration_ms }) {
      const r = ok(await sb.from('competition_entries').insert({ competition_id, score, total, duration_ms, student_id: need().id }).select().single()); await this.getSession(); return r;
    },
    async competitionResults(id) { return ok(await sb.rpc('competition_results', { p_comp: id })); },
    async hallOfFame() { return ok(await sb.rpc('hall_of_fame', { p_limit: 80 })); },
    async addHonor(o) { ok(await sb.from('honors').insert(o)); },
    async deleteHonor(id) { ok(await sb.from('honors').delete().eq('id', id)); },
    async listSharedLists({ exclude } = {}) { let q = sel('word_lists').eq('shared', true).order('created_at', { ascending: false }).limit(200); if (exclude) q = q.neq('school_id', exclude); return ok(await q); },
    async listAnnouncements({ school_id, class_id } = {}) {
      let q = sel('announcements').eq('school_id', school_id).order('created_at', { ascending: false }).limit(30);
      if (class_id) q = q.or(`class_id.is.null,class_id.eq.${class_id}`); return ok(await q);
    },
    async addAnnouncement(o) { return ok(await sb.from('announcements').insert(o).select().single()); },
    async deleteAnnouncement(id) { ok(await sb.from('announcements').delete().eq('id', id)); },

    async listProjects({ school_id }) {
      const m = need();
      const ps = ok(await sel('projects').eq('school_id', school_id).order('created_at', { ascending: false }).limit(300));
      if (!ps.length) return ps;
      const ids = ps.map(p => p.id);
      const [likes, cms] = await Promise.all([sb.from('project_likes').select('*').in('project_id', ids).then(ok), sb.from('project_comments').select('project_id').in('project_id', ids).then(r => r.error ? [] : r.data)]);
      return ps.map(p => ({ ...p, comments: cms.filter(c => c.project_id === p.id).length, likes: likes.filter(l => l.project_id === p.id).length, liked: likes.some(l => l.project_id === p.id && l.user_id === m.id) }));
    },
    async listComments(project_id) { return ok(await sel('project_comments').eq('project_id', project_id).order('created_at')); },
    async addComment(project_id, body) { return ok(await sb.from('project_comments').insert({ project_id, body: String(body).trim().slice(0, 300) }).select().single()); },
    async deleteComment(id) { ok(await sb.from('project_comments').delete().eq('id', id)); },
    async setSchoolComments(school_id, on) { ok(await sb.rpc('set_school_comments', { p_school: school_id, p_on: on })); },
    async addProject({ title, description, blob, kind = 'image', link_url = null }) {
      const image_path = blob ? await upload(blob) : null;
      const p = ok(await sb.from('projects').insert({ title, description, image_path, kind, link_url, student_id: need().id }).select().single());
      await this.getSession(); return p;
    },
    async toggleLike(project_id) {
      const m = need();
      const { count } = await sb.from('project_likes').delete({ count: 'exact' }).eq('project_id', project_id).eq('user_id', m.id);
      if (!count) ok(await sb.from('project_likes').insert({ project_id, user_id: m.id }));
    },
    async commentProject(id, teacher_comment) { ok(await sb.from('projects').update({ teacher_comment }).eq('id', id)); },
    async deleteProject(id) { ok(await sb.from('projects').delete().eq('id', id)); },

    async listSaved() { return ok(await sel('saved_words').eq('student_id', need().id).order('created_at', { ascending: false })); },
    async saveWord({ en, ar }) { ok(await sb.from('saved_words').upsert({ en, ar, student_id: need().id })); },
    async removeSaved(en) { ok(await sb.from('saved_words').delete().eq('student_id', need().id).eq('en', en)); },

    // هل الذكاء مفعّل في Netlify؟
    async aiStatus() {
      if (this._ai != null) return this._ai;
      try { const r = await fetch('/api/ai', { cache: 'no-store' }); this._ai = r.ok && !!(await r.json()).enabled; } catch { this._ai = false; }
      return this._ai;
    },
    // تقييم التحدث بالذكاء الاصطناعي
    async aiSpeak(speak) {
      const { data: { session } } = await sb.auth.getSession(); if (!session) throw new Error('Please log in again.');
      const res = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ mode: 'speak', speak }) });
      let j = {}; try { j = await res.json(); } catch { /* */ }
      if (!res.ok || j.error) throw new Error(j.error || 'AI is not available right now.');
      return j;
    },
    // الذكاء الاصطناعي: يرسل الملف لدالة Netlify (/api/ai) ويستقبل الرد تدريجياً
    async aiGenerate({ file = null, text = '', level = '', wants = [], mode = 'unit' }, onProgress = () => {}) {
      const { data: { session } } = await sb.auth.getSession(); if (!session) throw new Error('سجّلي الدخول أولاً');
      let payload = { text, level, wants, mode };
      if (file) payload.file = { type: file.type, data: (await blobToDataURL(file)).split(',')[1] };
      const res = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify(payload) });
      if (!res.ok) { let m = 'تعذّر الاتصال بالذكاء الاصطناعي'; try { m = (await res.json()).error || m; } catch { /* */ } throw new Error(m); }
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '', out = '';
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true }); const lines = buf.split('\n'); buf = lines.pop();
        for (const ln of lines) {
          if (!ln.startsWith('data:')) continue;
          let ev; try { ev = JSON.parse(ln.slice(5)); } catch { continue; }
          if (ev.type === 'content_block_delta' && ev.delta?.text) { out += ev.delta.text; onProgress(out.length); }
          if (ev.type === 'error') throw new Error(ev.error?.message || 'خطأ من الذكاء الاصطناعي');
        }
      }
      const j = out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1);
      try { return JSON.parse(j); } catch { throw new Error('لم أفهم رد الذكاء الاصطناعي، أعيدي المحاولة'); }
    },
  };
}

// ===== وضع الزائرة: قراءة فقط، لا شيء يُحفظ =====
export function enableVisitor(profile) {
  const noop = async () => {}; const none = async () => [];
  Object.assign(db, {
    visitor: true, getSession: async () => profile, logout: async () => { localStorage.removeItem('englo_visitor'); },
    listAttempts: none, listSaved: none, listRecordings: none, listMessages: none, listProjects: none, listPointsLog: none, listAnnouncements: none,
    listActivities: none, listProfiles: none, getCodes: async () => ({}), myEntries: none, listCompetitions: none,
    addAttempt: async () => ({ points: 0 }), saveWord: noop, removeSaved: noop, listComments: none, addComment: noop, deleteComment: noop, touchSeen: async () => null, pointsSummary: async () => null, aiStatus: async () => false,
    leaderboard: none,
  });
}
