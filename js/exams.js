// الاستعداد للاختبارات: نماذج اختبارات نهائية تُحل كورقة عمل تفاعلية (قراءة + قواعد + مفردات + إملاء + تعبير)
import { db } from './db.js';
import { $, $$, esc, shuffle, toast, empty, confirmBox } from './ui.js';
import { state, isStaff, isVisitor } from './core.js';
import { speak, confetti, beep } from './speech.js';
import { myGrade } from './curriculum.js';
import { printExam } from './print.js';

const SKILLS = {
  reading:    { icon: '📖', t: 'Reading Comprehension', ar: 'الفهم القرائي' },
  grammar:    { icon: '✏️', t: 'Grammar', ar: 'القواعد' },
  vocabulary: { icon: '📚', t: 'Vocabulary', ar: 'المفردات' },
  spelling:   { icon: '🔤', t: 'Orthography', ar: 'الإملاء' },
};
const isEn = s => /^[\x00-\x7F’'"“”–—…Ø ()]*$/.test(s);
const tip = { reading: 'اقرئي القطعة مرة ثانية ببطء وحدّدي الكلمات المفتاحية في السؤال',
  grammar: 'راجعي verb to be (am/is/are)، الضمائر الملكية (my/his/her)، حروف الجر (in/on/at)، وأدوات السؤال',
  vocabulary: 'العبي «اختاري المعنى» و«الكلمة الشاذة» في وحدات المنهج',
  spelling: 'العبي «رتّبي الحروف» و«ترجمة وكتابة» عشان تثبت الحروف' };

const exams = async () => {
  const grade = isStaff(state.me) ? undefined : myGrade();
  const ls = await db.listWordLists({ school_id: state.schoolId, grade, class_id: isStaff(state.me) || isVisitor() ? undefined : state.me.class_id });
  return ls.filter(l => l.extras?.exam).sort((a, b) => (parseInt(a.title.match(/\d+/)?.[0]) || 0) - (parseInt(b.title.match(/\d+/)?.[0]) || 0));
};
// «نموذج 1 — Jana's Friend»: الجزء الإنجليزي داخل bdi عشان ما تنقلب العلامات
const nice = t => { const [a, ...b] = t.replace(/^🎯\s*/, '').split(' — '); return esc(a) + (b.length ? ` — <bdi class="en">${esc(b.join(' — '))}</bdi>` : ''); };
const countQ = l => (l.extras?.questions?.length || 0) + (l.extras?.reading || []).reduce((t, r) => t + r.questions.length, 0);

export async function viewExams(v) {
  const [ls, att] = await Promise.all([exams(), state.me.role === 'student' ? db.listAttempts({ student_id: state.me.id }) : []]);
  const best = id => att.filter(a => a.list_id === id && a.mode === 'exam').reduce((m, a) => Math.max(m, a.total ? Math.round(a.score / a.total * 100) : 0), -1);
  const staff = isStaff(state.me);
  v.innerHTML = `<div class="row between"><h2 class="page-title">🎯 الاستعداد للاختبارات</h2>${staff ? '<div class="row"><a class="btn ai-btn" href="#/t/ai/exam">🤖 نموذج من ملف</a><a class="btn ghost" href="#/t/exam/new">＋ يدوي</a></div>' : ''}</div>
    <div class="box exam-intro"><b>نماذج اختبارات نهائية حقيقية</b> — حلّيها كاملة مثل ورقة الاختبار: قطعة قراءة، قواعد، مفردات، وإملاء.
      بعد التسليم يطلع لك تقرير يوضح مستواك في كل مهارة، ونصائح للتحسين. 💪</div>
    <div class="cards-grid">${ls.map(l => { const b = best(l.id);
      return `<div class="ex-wrap"><a class="card exam-card" href="#/exam/${l.id}"><div class="ex-ic">🎯</div><b>${nice(l.title)}</b>
        <div class="muted small">${countQ(l)} سؤال${l.extras.reading?.length ? ' • قطعة قراءة' : ''}${l.extras.writing?.length ? ' • تعبير' : ''}</div>
        ${staff ? `<span class="pill">${esc(l.grade || '')}</span>` : b >= 0 ? `<span class="score-pill ${b >= 70 ? 'g' : b >= 40 ? 'y' : 'r'}">أفضل نتيجة ${b}%</span>` : '<span class="pill">لم تبدئي بعد</span>'}</a>${staff ? `<a class="btn sm ghost ex-edit" href="#/t/exam/${l.id}">✏️ تعديل</a>` : ''}</div>`; }).join('')
      || empty('📭', 'لا توجد نماذج اختبارات لمرحلتك بعد')}</div>`;
}

export async function viewExam(v, { id }) {
  const list = await db.getWordList(id);
  if (!list?.extras?.exam) return v.innerHTML = empty('🤷', 'النموذج غير موجود');
  const ex = list.extras; let n = 0;
  const qs = [];
  const qHtml = (q, skill) => { const i = qs.length; qs.push({ ...q, skill }); n++;
    const opts = shuffle([...new Set(q.options)]);
    return `<div class="exq" data-i="${i}"><div class="exq-q ${isEn(q.q) ? 'en' : ''}" ${isEn(q.q) ? 'dir="ltr"' : ''}><span class="exq-n">${n}</span> ${esc(q.q)}</div>
      <div class="exq-opts">${opts.map(o => `<button class="exq-o ${isEn(o) ? 'en' : ''}" ${isEn(o) ? 'dir="ltr"' : ''} data-o="${esc(o)}">${esc(o)}</button>`).join('')}</div></div>`; };
  const bySkill = s => (ex.questions || []).filter(q => q.skill === s);
  const sec = (k, body) => body ? `<section class="exam-sec"><h3 class="sec-title">${SKILLS[k].icon} ${SKILLS[k].ar} <small class="en muted">${SKILLS[k].t}</small></h3>${body}</section>` : '';
  const reading = (ex.reading || []).map(r => `<div class="passage en" dir="ltr"><button class="btn sm ghost" data-say title="استمعي للقطعة">🔊</button>${esc(r.passage)}</div>${r.questions.map(q => qHtml(q, 'reading')).join('')}`).join('');
  const parts = [sec('reading', reading), ...['grammar', 'vocabulary', 'spelling'].map(k => sec(k, bySkill(k).map(q => qHtml(q, k)).join('')))].join('');
  const writing = (ex.writing || []).length ? `<section class="exam-sec"><h3 class="sec-title">📝 التعبير <small class="en muted">Guided Composition</small></h3>
    ${ex.writing.map(w => `<p class="en" dir="ltr">${esc(w)}</p>`).join('')}<textarea class="input en" dir="ltr" rows="6" data-write placeholder="Write your paragraph here..."></textarea>
    <div class="muted small" data-wc>0 كلمة — التعبير للتدريب ولا يدخل في الدرجة، اكتبي 6 جمل على الأقل ✍️</div></section>` : '';
  const total = qs.length; const ans = {}; const t0 = Date.now();
  v.innerHTML = `<a class="back" href="#/exams">→ النماذج</a>
    <div class="exam-head"><h2 class="page-title">🎯 ${nice(list.title)}</h2>
      <div class="exam-bar"><div class="mini-bar"><div data-prog style="width:0%"></div></div><span class="small" data-cnt>0 / ${total}</span>
        <span class="small muted" data-time>⏱️ 0:00</span><button class="btn sm ghost" data-print>🖨️ طباعة</button></div></div>
    ${parts}${writing}
    <div class="exam-submit"><button class="btn big" data-submit>✅ تسليم الاختبار</button></div><div data-result></div>`;

  const tick = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); const el = $('[data-time]', v); if (!el) return clearInterval(tick); el.textContent = `⏱️ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 1000);
  state.cleanups.push(() => clearInterval(tick));
  const upd = () => { const c = Object.keys(ans).length; $('[data-prog]', v).style.width = `${c / total * 100}%`; $('[data-cnt]', v).textContent = `${c} / ${total}`; };
  let done = false;
  $$('.exq', v).forEach(el => $$('.exq-o', el).forEach(b => b.onclick = () => { if (done) return;
    $$('.exq-o', el).forEach(x => x.classList.toggle('sel', x === b)); ans[el.dataset.i] = b.dataset.o; upd(); }));
  $$('[data-say]', v).forEach(b => b.onclick = () => speak(b.parentElement.textContent.replace('🔊', '').trim(), 0.9));
  $('[data-print]', v).onclick = () => printExam(list, { school: state.school?.name || '', answers: isStaff(state.me) });
  const wt = $('[data-write]', v); if (wt) wt.oninput = () => { $('[data-wc]', v).firstChild.textContent = `${(wt.value.match(/[A-Za-z']+/g) || []).length} كلمة — التعبير للتدريب ولا يدخل في الدرجة، اكتبي 6 جمل على الأقل ✍️`; };

  $('[data-submit]', v).onclick = async () => {
    const left = total - Object.keys(ans).length;
    if (left && !await confirmBox(`باقي ${left} سؤال بدون إجابة. تسلّمين الحين؟`, 'تسليم')) return;
    done = true; clearInterval(tick);
    const stat = {}; let score = 0;
    qs.forEach((q, i) => { const ok = ans[i] === q.answer; if (ok) score++; (stat[q.skill] ||= { s: 0, t: 0 }).t++; if (ok) stat[q.skill].s++;
      const el = $(`.exq[data-i="${i}"]`, v); el.classList.add(ok ? 'ok' : 'bad');
      $$('.exq-o', el).forEach(b => { if (b.dataset.o === q.answer) b.classList.add('right'); else if (b.classList.contains('sel')) b.classList.add('wrong'); }); });
    const pct = total ? Math.round(score / total * 100) : 0; pct >= 70 ? (confetti(), beep(true)) : beep(false);
    let pts = 0;
    if (state.me.role === 'student') { try { const r = await db.addAttempt({ list_id: list.id, mode: 'exam', title: list.title, score, total, details: { bySkill: stat, seconds: Math.round((Date.now() - t0) / 1000) } }); pts = r?.points || 0; state.me = await db.getSession(); } catch (e) { toast(e.message, 'err'); } }
    const weak = Object.entries(stat).filter(([, x]) => x.t && x.s / x.t < 0.7).map(([k]) => k);
    const mins = Math.round((Date.now() - t0) / 60000);
    $('[data-result]', v).innerHTML = `<div class="result exam-result"><h2>${pct >= 90 ? 'ممتاز! 🏆' : pct >= 70 ? 'أحسنتِ! 🎉' : pct >= 50 ? 'جيد، قرّبتِ 💪' : 'نحتاج مراجعة 🌱'}</h2>
      <div class="r-score en">${score} / ${total}</div><div class="r-pct">${pct}%</div><div class="muted small">الوقت: ${mins} دقيقة</div>
      <div class="skill-bars">${Object.entries(stat).map(([k, x]) => { const p = Math.round(x.s / x.t * 100);
        return `<div class="skill-row"><span>${SKILLS[k].icon} ${SKILLS[k].ar}</span><div class="mini-bar"><div class="${p >= 70 ? 'g' : p >= 50 ? 'y' : 'r'}" style="width:${p}%"></div></div><b class="en">${x.s}/${x.t}</b></div>`; }).join('')}</div>
      ${weak.length ? `<div class="box tips"><b>💡 نصائح للتحسين:</b><ul>${weak.map(k => `<li><b>${SKILLS[k].ar}:</b> ${tip[k]}</li>`).join('')}</ul></div>` : '<p>مستواك ممتاز في كل المهارات 👏</p>'}
      ${isStaff(state.me) || isVisitor() ? '<p class="muted small">(معاينة — لا تُحفظ النتيجة)</p>' : pts ? `<div class="r-points">+${pts} نقطة ✨</div>` : ''}
      <p class="muted small">الإجابات الصحيحة ظاهرة بالأخضر فوق ⬆️</p>
      <div class="row center"><button class="btn ghost" data-again>🔁 حلّيه من جديد</button><a class="btn ghost" href="#/play/${list.id}/quiz">🎮 تدرّبي على الأسئلة</a><a class="btn" href="#/exams">نموذج آخر</a></div></div>`;
    $('[data-again]', v).onclick = () => viewExam(v, { id });
    $('[data-result]', v).scrollIntoView({ behavior: 'smooth' });
  };
}
