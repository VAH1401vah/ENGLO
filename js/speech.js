// النطق (Text-to-Speech) والتسجيل الصوتي والمؤثرات
// نختار أوضح صوت إنجليزي متوفر في الجهاز: الأصوات الطبيعية/المحسّنة أولاً، ونستبعد الأصوات الكرتونية
let voice = null;
const NOVELTY = /Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Deranged|Good News|Hysterical|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Ralph|Kathy|Grandma|Grandpa|Eddy|Flo|Reed|Rocko|Sandy|Shelley/i;
const GOOD = /Ava|Samantha|Allison|Zoe|Susan|Nicky|Evan|Tom|Aria|Jenny|Michelle|Emma|Google US English|Google UK English Female/i;
function score(v) {
  let s = 0;
  if (/^en[-_]US/i.test(v.lang)) s += 30; else if (/^en[-_](GB|AU|CA|IE)/i.test(v.lang)) s += 20; else if (/^en/i.test(v.lang)) s += 10; else return -1;
  if (/premium|enhanced|natural|neural|online/i.test(v.name)) s += 40;   // أصوات عالية الجودة
  if (GOOD.test(v.name)) s += 20;
  if (/Google/i.test(v.name)) s += 10;
  if (!v.localService) s += 5;                                            // أصوات السحابة أوضح غالباً
  if (NOVELTY.test(v.name)) s -= 100;
  return s;
}
function pickVoice() {
  if (!('speechSynthesis' in window)) return null;
  const vs = speechSynthesis.getVoices().filter(v => score(v) > 0).sort((a, b) => score(b) - score(a));
  voice = vs[0] || null;
  return voice;
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.addEventListener?.('voiceschanged', pickVoice); }

export function speak(text, rate) {
  if (!('speechSynthesis' in window) || !text) return;
  const t = String(text).trim();
  // كلمة مفردة: أبطأ قليلاً عشان تتضح الحروف، والجمل: سرعة طبيعية مريحة
  const r = rate ?? (t.split(/\s+/).length <= 2 ? 0.75 : 0.9);
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t);
  u.lang = (voice || pickVoice())?.lang || 'en-US'; u.rate = r; u.pitch = 1; u.volume = 1;
  if (voice) u.voice = voice;
  // سفاري أحياناً يتجاهل النطق مباشرة بعد cancel
  setTimeout(() => speechSynthesis.speak(u), 60);
}

export class Recorder {
  async start() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('المتصفح لا يدعم التسجيل الصوتي');
    try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { throw new Error('اسمحي للموقع باستخدام الميكروفون'); }
    const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported?.(t)) || '';
    this.rec = new MediaRecorder(this.stream, type ? { mimeType: type } : undefined);
    this.chunks = []; this.rec.ondataavailable = e => e.data.size && this.chunks.push(e.data);
    this.rec.start(); this.started = Date.now();
  }
  stop() {
    return new Promise(res => {
      if (!this.rec) return res(null);
      this.rec.onstop = () => {
        this.stream.getTracks().forEach(t => t.stop());
        res(new Blob(this.chunks, { type: this.rec.mimeType || 'audio/webm' }));
      };
      this.rec.stop();
    });
  }
}

let ac = null;
export function beep(ok = true) {
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)();
    const notes = ok ? [660, 880] : [300, 220];
    notes.forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain(); o.type = ok ? 'sine' : 'triangle'; o.frequency.value = f;
      const t = ac.currentTime + i * 0.12; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.2);
    });
  } catch { /* بدون صوت */ }
}

export function confetti() {
  const c = document.createElement('canvas'); c.className = 'confetti'; document.body.appendChild(c);
  const ctx = c.getContext('2d'); c.width = innerWidth; c.height = innerHeight;
  const colors = ['#E0457B', '#fdcb6e', '#00b894', '#e84393', '#E8577A'];
  const ps = Array.from({ length: 120 }, () => ({ x: Math.random() * c.width, y: -20 - Math.random() * c.height * 0.5,
    r: 4 + Math.random() * 5, vy: 2 + Math.random() * 3, vx: -1 + Math.random() * 2, col: colors[Math.floor(Math.random() * colors.length)], a: Math.random() * 6 }));
  let f = 0;
  (function tick() {
    ctx.clearRect(0, 0, c.width, c.height);
    ps.forEach(p => { p.y += p.vy; p.x += p.vx; p.a += 0.1; ctx.fillStyle = p.col; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); ctx.restore(); });
    if (++f < 160) requestAnimationFrame(tick); else c.remove();
  })();
}
