// لوحة الشرف + الرسائل + معرض المشاريع (مشتركة بين الطالبات والمعلمات)
import { db } from './db.js';
import { $, $$, esc, toast, empty, fmtDate, modal, confirmBox, hydrateMedia, compressImage, weekStart } from './ui.js';
import { state, isStaff, className, onLeave, recordModal, CH_LEVELS, chLevel } from './core.js';

export async function viewRank(v, { tab: tab0 } = {}) {
  const staff = isStaff(state.me);
  let scope = staff ? (state.classes[0]?.id || '') : state.me.class_id, period = 'week', tab = tab0 || 'school', useSchool = false;
  v.innerHTML = `<h2 class="page-title">🏆 لوحة الشرف</h2>
    <div class="tabs4" data-tabs>${[['school', '🏫', 'مدرستي'], ['challenge', '🚀', 'سلّم التحدي'], ['cup', '🏆', 'كأس المدارس'], ['stars', '🌍', 'نجمات Englo'], ['hall', '🎖️', 'قاعة التكريم']]
      .map(([k, i, t]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}"><span>${i}</span>${t}</button>`).join('')}</div>
    <div class="seg" data-period><button data-v="week" class="on">هذا الأسبوع</button><button data-v="all">مجموع الترم</button></div>
    <div class="rank-school"><div class="seg" data-scope><button data-v="class" class="on">${staff ? 'الفصل' : 'فصلي'}</button><button data-v="school">المدرسة</button></div>
    ${staff ? `<select class="input" data-cls>${state.classes.map(c => `<option value="${c.id}">${esc(className(c.id))}</option>`).join('')}</select>` : ''}</div>
    <div class="board"></div>`;
  const drawSchool = async () => {
    const b = $('.board', v); b.innerHTML = '<div class="loading"><div class="spin"></div></div>';
    const rows = (await db.leaderboard({ school_id: state.schoolId, class_id: useSchool ? null : scope, since: period === 'week' ? weekStart() : null })).filter(r => r.points > 0 || period === 'all');
    if (!rows.length) return b.innerHTML = empty('🌱', 'لا توجد نقاط بعد — كوني الأولى!');
    const top = rows.slice(0, 3); const order = [top[1], top[0], top[2]];
    b.innerHTML = `${period === 'week' && rows[0]?.points ? `<div class="star-week">👑 بطلة الأسبوع: <b>${esc(rows[0].full_name)}</b></div>` : ''}
      <div class="podium">${order.map((r, i) => r ? `<div class="pod p${[2, 1, 3][i]} ${r.student_id === state.me.id ? 'me' : ''}"><div class="medal">${['🥈', '🥇', '🥉'][i]}</div><b>${esc(r.full_name)}</b><span>${r.points}</span><div class="stand"></div></div>` : '<div class="pod empty"></div>').join('')}</div>
      <ol class="rank-list" start="4">${rows.slice(3).map(r => `<li class="${r.student_id === state.me.id ? 'me' : ''}"><span>${esc(r.full_name)} ${useSchool ? `<small class="muted">${esc(className(r.class_id))}</small>` : ''}</span><b>${r.points}</b></li>`).join('')}</ol>`;
  };
  // سلّم التحدي: نقاط المستوى المتقدم (منفصلة عن النقاط العادية) ومستوياتها
  const drawChallenge = async () => {
    const b = $('.board', v);
    const rows = await db.challengeLeaderboard({ school_id: state.schoolId, class_id: useSchool ? null : scope });
    b.innerHTML = `<div class="box ch-intro">🚀 <b>Challenge Ladder</b> — نقاط «المستوى المتقدم» (أسئلة المهارات العليا، تحدي القراءة، تحدي التحدث). منفصلة عن نقاطك العادية.
      <div class="ch-levels">${CH_LEVELS.map(l => `<span>${l.icon} <span class="en">${l.name}</span> <small>${l.min}+</small></span>`).join('')}</div></div>
      ${rows.length ? `<ol class="rank-list ch-list">${rows.map((r, i) => { const L = chLevel(r.points); return `<li class="${r.student_id === state.me.id ? 'me' : ''}"><span>${['🥇', '🥈', '🥉'][i] || ''} ${esc(r.full_name)} ${useSchool ? `<small class="muted">${esc(className(r.class_id))}</small>` : ''} <small class="ch-lv">${L.icon} <span class="en">${L.name}</span></small></span><b>${r.points}</b></li>`; }).join('')}</ol>`
      : empty('🚀', 'لا أحد في سلّم التحدي بعد — ادخلي «المستوى المتقدم» في أي وحدة وكوني الأولى!')}`;
  };
  const C = await import('./contests.js');
  const draw = () => {
    $('.rank-school', v).classList.toggle('hidden', tab !== 'school' && tab !== 'challenge'); $('[data-period]', v).classList.toggle('hidden', tab === 'hall' || tab === 'challenge');
    const b = $('.board', v); b.innerHTML = '<div class="loading"><div class="spin"></div></div>';
    if (tab === 'school') return drawSchool();
    if (tab === 'challenge') return drawChallenge();
    if (tab === 'cup') return C.drawCup(b, period);
    if (tab === 'stars') return C.drawStars(b, period);
    return C.drawHall(b);
  };
  $$('[data-tabs] button', v).forEach(b => b.onclick = () => { $$('[data-tabs] button', v).forEach(x => x.classList.toggle('on', x === b)); tab = b.dataset.t; draw(); });
  $$('[data-period] button', v).forEach(b => b.onclick = () => { $$('[data-period] button', v).forEach(x => x.classList.toggle('on', x === b)); period = b.dataset.v; draw(); });
  $$('[data-scope] button', v).forEach(b => b.onclick = () => { $$('[data-scope] button', v).forEach(x => x.classList.toggle('on', x === b)); useSchool = b.dataset.v === 'school'; draw(); });
  const sel = $('[data-cls]', v); if (sel) sel.onchange = () => { scope = sel.value; draw(); };
  draw();
}

// ===================== الرسائل =====================
export async function viewMessages(v, { with: withId } = {}) {
  const me = state.me; const staff = isStaff(me);
  const people = await db.listProfiles({ school_id: state.schoolId });
  const byId = Object.fromEntries(people.map(p => [p.id, p]));
  const teachers = people.filter(p => p.role === 'teacher' || p.role === 'admin').sort((a, b) => (a.role === 'admin') - (b.role === 'admin'));
  const contacts = staff
    ? [...state.classes.map(c => ({ key: 'class:' + c.id, name: '📢 إعلان لفصل ' + c.name, class_id: c.id })),
       ...people.filter(p => p.role === 'student').map(p => ({ key: p.id, name: p.full_name, sub: className(p.class_id) })),
       ...teachers.filter(t => t.id !== me.id).map(t => ({ key: t.id, name: '👩‍🏫 ' + t.full_name }))]
    : [{ key: 'class:' + me.class_id, name: '📢 إعلانات الفصل', class_id: me.class_id, readonly: true }, ...teachers.map(t => ({ key: t.id, name: '👩‍🏫 ' + t.full_name }))];
  let msgs = [];
  const threadOf = m => m.to_id ? (m.from_id === me.id ? m.to_id : m.from_id) : 'class:' + m.class_id;
  let parentMode = withId === 'parent'; let current = parentMode ? null : (withId || null);
  if (parentMode && !staff) current = teachers[0]?.id || null;

  v.innerHTML = `<h2 class="page-title">💬 الرسائل</h2><div class="chat-layout"><aside class="contacts"><input class="input" placeholder="🔍 بحث" data-q><div class="c-list"></div></aside><section class="thread"></section></div>`;
  const drawContacts = () => {
    const q = $('[data-q]', v).value.trim(); const last = {}; msgs.forEach(m => { last[threadOf(m)] = m; });
    const list = contacts.filter(c => !q || c.name.includes(q)).sort((a, b) => (last[b.key]?.created_at || '').localeCompare(last[a.key]?.created_at || ''));
    $('.c-list', v).innerHTML = list.map(c => `<button class="contact ${c.key === current ? 'on' : ''}" data-k="${c.key}"><b>${esc(c.name)}</b>
      <small>${last[c.key] ? (last[c.key].as_parent ? '👨‍👩‍👧 ' : '') + esc((last[c.key].body || '🎙️ رسالة صوتية').slice(0, 40)) : esc(c.sub || '')}</small></button>`).join('');
    $$('.contact', v).forEach(b => b.onclick = () => { current = b.dataset.k; v.querySelector('.chat-layout').classList.add('open'); drawContacts(); drawThread(); });
  };
  const drawThread = () => {
    const t = $('.thread', v); const c = contacts.find(x => x.key === current);
    if (!c) return t.innerHTML = empty('💬', 'اختاري محادثة');
    const list = msgs.filter(m => threadOf(m) === current);
    t.innerHTML = `<div class="t-head"><button class="btn-icon back-btn" data-back>→</button><b>${esc(c.name)}</b></div><div class="t-body">${list.map(m => `
      <div class="bubble ${m.from_id === me.id ? 'mine' : ''}">${m.as_parent ? `<small class="who parent">👨‍👩‍👧 ولي أمر ${esc(byId[m.from_id]?.full_name || '')}</small>` : m.from_id !== me.id && !m.to_id ? `<small class="who">${esc(byId[m.from_id]?.full_name || '')}</small>` : ''}
      ${m.body ? `<div>${esc(m.body)}</div>` : ''}${m.audio_path ? `<audio controls preload="none" data-path="${esc(m.audio_path)}"></audio>` : ''}<time>${fmtDate(m.created_at, true)}</time></div>`).join('') || '<p class="muted center">ابدئي المحادثة 👋</p>'}</div>
      ${c.readonly && !staff ? '' : `${!staff ? `<label class="parent-toggle"><input type="checkbox" data-parent ${parentMode ? 'checked' : ''}> 👨‍👩‍👧 أكتب بصفتي ولي الأمر</label>` : ''}<div class="t-input"><button class="btn-icon" data-mic title="رسالة صوتية">🎙️</button><input class="input" placeholder="${parentMode ? 'رسالة ولي الأمر للمعلمة…' : 'اكتبي رسالة…'}" data-msg><button class="btn" data-send>إرسال</button></div>`}`;
    const body = $('.t-body', t); body.scrollTop = body.scrollHeight; hydrateMedia(t);
    $('[data-back]', t).onclick = () => v.querySelector('.chat-layout').classList.remove('open');
    const target = c.class_id ? { class_id: c.class_id, to_id: null } : { to_id: c.key, class_id: null };
    const inp = $('[data-msg]', t); if (!inp) return;
    const pt = $('[data-parent]', t); if (pt) pt.onchange = () => { parentMode = pt.checked; inp.placeholder = parentMode ? 'رسالة ولي الأمر للمعلمة…' : 'اكتبي رسالة…'; };
    const send = async () => { const body = inp.value.trim(); if (!body) return; inp.value = ''; try { msgs.push(await db.sendMessage({ ...target, body, as_parent: !staff && parentMode })); drawThread(); drawContacts(); } catch (e) { toast(e.message, 'err'); } };
    $('[data-send]', t).onclick = send; inp.onkeydown = e => { if (e.key === 'Enter') send(); };
    $('[data-mic]', t).onclick = () => recordModal({ title: 'رسالة صوتية', onSend: async blob => { msgs.push(await db.sendMessage({ ...target, blob, as_parent: !staff && parentMode })); drawThread(); } });
  };
  // تقرير الأسبوع لولي الأمر (أعلى صفحة تواصل ولي الأمر)
  if (parentMode && !staff) { try { const sum = await db.pointsSummary(); if (sum) { const { pointsCard } = await import('./student.js');
    v.querySelector('.page-title').insertAdjacentHTML('afterend', `<details class="box parent-report" open><summary><b>📊 تقرير ابنتك هذا الأسبوع</b></summary>${pointsCard(sum, null, { parent: true })}</details>`); } } catch { /* */ } }
  $('[data-q]', v).oninput = drawContacts;
  const load = async () => { const n = await db.listMessages(); const changed = n.length !== msgs.length; msgs = n; if (changed) { drawContacts(); if (current && !$('.t-input input', v)?.value) drawThread(); } };
  await load(); if (current) v.querySelector('.chat-layout').classList.add('open'); drawThread();
  const h = setInterval(load, 8000); onLeave(() => clearInterval(h));
}

// ===================== المشاريع (معرض صور) =====================
const KINDS = { image: { ic: '📷', t: 'صورة' }, pdf: { ic: '📄', t: 'PDF' }, video: { ic: '🎬', t: 'فيديو' }, link: { ic: '🔗', t: 'رابط' } };
const MAXMB = { pdf: 10, video: 50 };
const ytId = u => (String(u).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([\w-]{11})/) || [])[1];
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

export async function viewProjects(v) {
  const me = state.me; const staff = isStaff(me);
  const [projects, people] = await Promise.all([db.listProjects({ school_id: state.schoolId }), db.listProfiles({ school_id: state.schoolId })]);
  const name = id => people.find(p => p.id === id)?.full_name || '';
  const commentsOn = () => state.school?.comments_on !== false;
  let filter = 'all';
  v.innerHTML = `<div class="row between"><h2 class="page-title">🖼️ معرض المشاريع</h2>${staff ? '<button class="btn ghost sm" data-cmt></button>' : '<button class="btn" data-add>＋ مشروع جديد</button>'}</div>
    <div class="seg" data-f><button data-v="all" class="on">الكل</button><button data-v="mine">${staff ? 'تحتاج تعليق' : 'مشاريعي'}</button></div><div class="gallery"></div>`;
  const cmtBtn = $('[data-cmt]', v);
  const drawCmt = () => { if (cmtBtn) cmtBtn.textContent = commentsOn() ? '💬 تعليقات الطالبات: مفتوحة — اقفليها' : '🔒 تعليقات الطالبات: مقفلة — افتحيها'; };
  if (cmtBtn) { drawCmt(); cmtBtn.onclick = async () => { try { const on = !commentsOn(); await db.setSchoolComments(state.schoolId, on); if (state.school) state.school.comments_on = on; drawCmt(); toast(on ? 'فُتحت التعليقات للطالبات' : 'قُفلت التعليقات على كل الطالبات', 'ok'); } catch (e) { toast(e.message, 'err'); } }; }
  const thumb = p => { const k = p.kind || 'image';
    if (k === 'image') return `<img data-path="${esc(p.image_path)}" alt="${esc(p.title)}" loading="lazy">`;
    if (k === 'video') return `<video data-path="${esc(p.image_path)}" muted playsinline preload="metadata"></video><span class="g-kind">🎬</span>`;
    if (k === 'link' && ytId(p.link_url)) return `<img src="https://img.youtube.com/vi/${ytId(p.link_url)}/hqdefault.jpg" alt="" loading="lazy"><span class="g-kind">▶️</span>`;
    return `<div class="g-file"><span>${KINDS[k].ic}</span><small class="en">${k === 'link' ? esc(host(p.link_url)) : 'PDF'}</small></div>`; };
  const draw = () => {
    const list = projects.filter(p => filter === 'all' || (staff ? !p.teacher_comment : p.student_id === me.id));
    $('.gallery', v).innerHTML = list.map(p => `<button class="g-item" data-id="${p.id}">${thumb(p)}
      <div class="g-cap"><b>${esc(p.title)}</b><small>${esc(name(p.student_id))}</small><span>❤️ ${p.likes}${p.comments ? ` • 💬 ${p.comments}` : ''}${p.teacher_comment ? ' • 👩‍🏫' : ''}</span></div></button>`).join('')
      || empty('🎨', staff ? 'لا توجد مشاريع' : 'انشري أول مشروع لك واحصلي على 20 نقطة!');
    hydrateMedia(v);
    $$('.g-item', v).forEach(b => b.onclick = () => open(projects.find(p => p.id === b.dataset.id)));
  };
  const media = p => { const k = p.kind || 'image';
    if (k === 'image') return `<img class="p-img" data-path="${esc(p.image_path)}">`;
    if (k === 'video') return `<video class="p-img" data-path="${esc(p.image_path)}" controls playsinline preload="metadata"></video>`;
    if (k === 'pdf') return `<div class="p-file">📄 <a class="btn" data-open-pdf="${esc(p.image_path)}" target="_blank" rel="noopener">فتح ملف الـ PDF</a></div>`;
    const y = ytId(p.link_url);
    return `${y ? `<div class="p-yt"><iframe src="https://www.youtube-nocookie.com/embed/${y}" allowfullscreen loading="lazy"></iframe></div>` : ''}<div class="p-file">🔗 <a class="btn ghost" href="${esc(p.link_url)}" target="_blank" rel="noopener noreferrer">فتح الرابط <small class="en">${esc(host(p.link_url))}</small></a></div>`; };
  const open = async (p) => {
    const can = staff || p.student_id === me.id;
    const m = modal(`${media(p)}<h3>${esc(p.title)}</h3><p class="muted">${esc(name(p.student_id))} • ${esc(className(p.class_id))} • ${fmtDate(p.created_at)}</p>
      ${p.description ? `<p>${esc(p.description)}</p>` : ''}
      <div class="row"><button class="btn ghost like ${p.liked ? 'on' : ''}" data-like>${p.liked ? '❤️' : '🤍'} ${p.likes}</button>${can ? '<button class="btn ghost danger-t" data-del>🗑️ حذف</button>' : ''}</div>
      ${p.teacher_comment ? `<div class="t-comment">👩‍🏫 ${esc(p.teacher_comment)}</div>` : ''}
      ${staff ? `<textarea class="input" rows="2" placeholder="تعليق المعلمة…" data-c>${esc(p.teacher_comment || '')}</textarea><button class="btn" data-save>حفظ تعليق المعلمة</button>` : ''}
      <h4 class="sec-title">💬 تعليقات الزميلات</h4><div class="p-comments" data-list><div class="spin"></div></div><div data-form></div>`, { wide: true });
    hydrateMedia(m.el);
    const pdf = $('[data-open-pdf]', m.el); if (pdf) db.mediaUrl(pdf.dataset.openPdf).then(u => { if (u) pdf.href = u; });
    $('[data-like]', m.el).onclick = async (e) => { await db.toggleLike(p.id); p.liked = !p.liked; p.likes += p.liked ? 1 : -1; e.currentTarget.innerHTML = `${p.liked ? '❤️' : '🤍'} ${p.likes}`; draw(); };
    const del = $('[data-del]', m.el); if (del) del.onclick = async () => { if (!await confirmBox('حذف المشروع؟', 'حذف')) return; await db.deleteProject(p.id); projects.splice(projects.indexOf(p), 1); m.close(); draw(); };
    const sv = $('[data-save]', m.el); if (sv) sv.onclick = async () => { p.teacher_comment = $('[data-c]', m.el).value.trim(); await db.commentProject(p.id, p.teacher_comment); toast('تم الحفظ', 'ok'); m.close(); draw(); };
    // تعليقات الطالبات
    const canWrite = staff || (commentsOn() && me.can_comment !== false);
    const drawComments = async () => {
      const cs = await db.listComments(p.id); p.comments = cs.length;
      $('[data-list]', m.el).innerHTML = cs.map(c => `<div class="p-cmt"><b>${esc(name(c.user_id) || '—')}</b> <small class="muted">${fmtDate(c.created_at)}</small>
        ${staff || c.user_id === me.id ? `<button class="x-btn" data-dc="${c.id}" title="حذف">✕</button>` : ''}<div dir="auto">${esc(c.body)}</div></div>`).join('') || '<p class="muted small">لا توجد تعليقات بعد — كوني أول من يشجّع زميلتها 🌟</p>';
      $$('[data-dc]', m.el).forEach(b => b.onclick = async () => { await db.deleteComment(b.dataset.dc); drawComments(); draw(); });
    };
    $('[data-form]', m.el).innerHTML = canWrite ? `<div class="row"><input class="input grow" data-cb maxlength="300" placeholder="اكتبي تعليقاً لطيفاً… ✨"><button class="btn" data-send>إرسال</button></div>`
      : `<p class="muted small">🔒 ${!commentsOn() ? 'التعليقات مقفلة حالياً' : 'التعليق غير متاح لحسابك حالياً'}</p>`;
    const send = $('[data-send]', m.el);
    if (send) send.onclick = async () => { const inp = $('[data-cb]', m.el); const b = inp.value.trim(); if (!b) return;
      send.disabled = true; try { await db.addComment(p.id, b); inp.value = ''; await drawComments(); draw(); } catch (e) { toast(e.message, 'err'); } send.disabled = false; };
    drawComments();
  };
  $$('[data-f] button', v).forEach(b => b.onclick = () => { $$('[data-f] button', v).forEach(x => x.classList.toggle('on', x === b)); filter = b.dataset.v; draw(); });
  const add = $('[data-add]', v);
  if (add) add.onclick = () => {
    let kind = 'image', blob = null;
    const m = modal(`<h3>🎨 مشروع جديد</h3><div class="seg" data-k>${Object.entries(KINDS).map(([k, x]) => `<button data-v="${k}" class="${k === 'image' ? 'on' : ''}">${x.ic} ${x.t}</button>`).join('')}</div>
      <label class="drop" data-drop><input type="file" hidden data-file><img class="preview hidden"><span data-dl></span></label>
      <input class="input en hidden" dir="ltr" data-link placeholder="https://youtu.be/... أو رابط درايف">
      <input class="input" placeholder="عنوان المشروع" data-t maxlength="80"><textarea class="input" rows="3" placeholder="وصف قصير (اختياري) — يمكن بالإنجليزية!" data-d maxlength="500"></textarea>
      <button class="btn big" data-up>نشر المشروع 🚀</button>`);
    const fi = $('[data-file]', m.el), pv = $('.preview', m.el), dl = $('[data-dl]', m.el);
    const setKind = k => { kind = k; blob = null; fi.value = ''; pv.classList.add('hidden');
      $$('[data-k] button', m.el).forEach(b => b.classList.toggle('on', b.dataset.v === k));
      $('[data-drop]', m.el).classList.toggle('hidden', k === 'link'); $('[data-link]', m.el).classList.toggle('hidden', k !== 'link');
      fi.accept = { image: 'image/*', pdf: 'application/pdf', video: 'video/mp4,video/quicktime,video/webm' }[k] || '';
      dl.textContent = { image: '📷 اختاري صورة المشروع', pdf: '📄 اختاري ملف PDF (حتى 10 ميجا)', video: '🎬 اختاري فيديو قصير (حتى 50 ميجا ≈ دقيقة إلى دقيقتين)' }[k] || ''; };
    $$('[data-k] button', m.el).forEach(b => b.onclick = () => setKind(b.dataset.v)); setKind('image');
    fi.onchange = async (e) => { const f = e.target.files[0]; if (!f) return;
      try {
        if (kind === 'image') { blob = await compressImage(f); pv.src = URL.createObjectURL(blob); pv.classList.remove('hidden'); dl.textContent = 'تغيير الصورة'; return; }
        if (f.size > MAXMB[kind] * 1024 * 1024) { blob = null; fi.value = ''; return toast(`الملف أكبر من ${MAXMB[kind]} ميجا${kind === 'video' ? ' — قصّري الفيديو أو ارفعيه يوتيوب وحطّي الرابط' : ''}`, 'err'); }
        blob = f; dl.textContent = `✅ ${f.name} (${(f.size / 1048576).toFixed(1)} ميجا)`;
      } catch (er) { toast(er.message, 'err'); } };
    $('[data-up]', m.el).onclick = async (e) => {
      const title = $('[data-t]', m.el).value.trim(); const link = $('[data-link]', m.el).value.trim();
      if (kind === 'link') { if (!/^https:\/\/\S+\.\S+/i.test(link)) return toast('اكتبي رابطاً صحيحاً يبدأ بـ https://', 'err'); }
      else if (!blob) return toast('اختاري الملف', 'err');
      if (!title) return toast('اكتبي عنواناً', 'err');
      e.target.disabled = true; e.target.textContent = kind === 'video' ? 'جارٍ رفع الفيديو… لا تقفلي الصفحة' : 'جارٍ الرفع…';
      try { const p = await db.addProject({ title, description: $('[data-d]', m.el).value.trim(), blob: kind === 'link' ? null : blob, kind, link_url: kind === 'link' ? link : null });
        projects.unshift({ kind, ...p, likes: 0, liked: false, comments: 0 }); state.me = await db.getSession(); m.close(); draw(); toast('تم النشر! +20 نقطة 🎉', 'ok'); }
      catch (er) { toast(er.message, 'err'); e.target.disabled = false; e.target.textContent = 'نشر المشروع 🚀'; }
    };
  };
  draw();
}
