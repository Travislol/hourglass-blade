'use strict';
// VW 随屏幕宽高比变化（960~1400），手机横屏时画面铺满不留黑边；VH 固定
let VW = 960;
const VH = 560, TS = 40;
const HERO_NAME = '三6班 袁清', BOSS_NAME = '袁伟', MINION_NAME = '袁伟的分身';
// 关卡背景图左右各多画 STATIC_PAD 格实心墙；触屏模式下镜头可越过关卡两端 CAM_PAD 像素，
// 这样关卡开头 / 结尾的主角不会被方向盘或按键挡住
let VIEW_SCALE = 1; // 游戏像素 → 屏幕像素
const STATIC_PAD = 10, CAM_PAD = { l:0, r:0 };
const camLo = () => -CAM_PAD.l;
const camHi = L => L.w * TS - VW + CAM_PAD.r;
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
const light = document.createElement('canvas'), lightCtx = light.getContext('2d');
let S = 1, RS = 1;

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
function hash(x, y) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function rgb(c, d = 0, a = 1) {
  return `rgba(${clamp(Math.round(c[0] + d), 0, 255)},${clamp(Math.round(c[1] + d), 0, 255)},${clamp(Math.round(c[2] + d), 0, 255)},${a})`;
}
const CN_NUM = ['一','二','三','四','五','六','七','八','九','十','十一','十二'];
const FONT_SERIF = "'Noto Serif SC','Songti SC','SimSun',serif";
const FONT_LATIN = "'Cinzel','Times New Roman',serif";

// ---------------- 输入 ----------------
const keys = {}, pressed = {};
const KEYMAP = {
  ArrowLeft:'left', KeyA:'left', ArrowRight:'right', KeyD:'right', ArrowUp:'up', KeyW:'up',
  ArrowDown:'down', KeyS:'down', Space:'jump', KeyJ:'atk', KeyZ:'atk', KeyK:'blk', KeyX:'blk', KeyQ:'swap', Tab:'swap',
  ShiftLeft:'walk', ShiftRight:'walk', Enter:'enter', NumpadEnter:'enter', KeyP:'pause', Escape:'pause',
  KeyR:'restart', KeyM:'mute', F6:'qsave', F9:'qload', Delete:'del', Backspace:'del'
};
addEventListener('keydown', e => {
  const k = KEYMAP[e.code]; if (!k) return;
  e.preventDefault();
  if (!keys[k]) pressed[k] = true;
  keys[k] = true;
  SFX.init();
});
addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) keys[k] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

// ---------------- 音频（全部程序合成） ----------------
let muted = false;
try { muted = localStorage.getItem('hgb_mute') === '1'; } catch (e) {}
const SFX = {
  ctx: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { this.ctx = new AC(); } catch (e) { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = muted ? 0 : 0.6; this.master.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.85; this.sfx.connect(this.master);
    this.mus = c.createGain(); this.mus.gain.value = 0.2; this.mus.connect(this.master);
    const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.nb = b;
    this.startMusic();
  },
  setMute(m) { muted = m; try { localStorage.setItem('hgb_mute', m ? '1' : '0'); } catch (e) {} if (this.master) this.master.gain.value = m ? 0 : 0.6; },
  env(g, t, a, d, v) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); },
  osc(type, f, t, dur, v, f2, dest) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    this.env(g, t, 0.005, dur, v); o.connect(g); g.connect(dest || this.sfx);
    o.start(t); o.stop(t + dur + 0.05);
  },
  noise(t, dur, v, ff, type, q, f2, dest) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.nb;
    const f = c.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.setValueAtTime(ff, t);
    if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur);
    f.Q.value = q || 1;
    const g = c.createGain(); this.env(g, t, 0.004, dur, v);
    s.connect(f); f.connect(g); g.connect(dest || this.sfx);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  },
  play(n) {
    if (!this.ctx || muted) return;
    const t = this.ctx.currentTime;
    switch (n) {
      case 'step': this.noise(t, 0.05, 0.06, 500); break;
      case 'jump': this.noise(t, 0.14, 0.1, 700, 'bandpass', 1, 1600); break;
      case 'land': this.noise(t, 0.14, 0.25, 280); this.osc('sine', 95, t, 0.12, 0.2, 50); break;
      case 'swing': this.noise(t, 0.2, 0.14, 900, 'bandpass', 2, 3800); break;
      case 'clang': [1250, 1873, 2650, 3410].forEach((f, i) => this.osc('triangle', f, t, 0.45 - i * 0.07, 0.07)); this.noise(t, 0.08, 0.18, 4000, 'highpass'); break;
      case 'hit': this.noise(t, 0.12, 0.32, 700); this.osc('sawtooth', 170, t, 0.12, 0.08, 60); break;
      case 'hurt': this.osc('sawtooth', 320, t, 0.25, 0.1, 120); this.noise(t, 0.15, 0.2, 900); break;
      case 'die': this.osc('sawtooth', 220, t, 0.9, 0.12, 50); this.osc('sine', 110, t, 1.3, 0.16, 38); break;
      case 'enemyDie': this.osc('sawtooth', 180, t, 0.6, 0.1, 45); this.noise(t, 0.3, 0.2, 400); break;
      case 'gate': this.noise(t, 0.18, 0.1, 220); this.osc('square', 60, t, 0.12, 0.03, 50); break;
      case 'plate': this.osc('sine', 180, t, 0.18, 0.18, 110); this.noise(t, 0.06, 0.2, 500); break;
      case 'crumble': this.noise(t, 0.45, 0.22, 380, 'lowpass', 1, 140); break;
      case 'shatter': this.noise(t, 0.4, 0.42, 1500, 'lowpass', 1, 200); this.osc('sine', 70, t, 0.3, 0.3, 35); break;
      case 'potion': [0, 4, 7, 12].forEach((s, i) => this.osc('sine', 523 * Math.pow(2, s / 12), t + i * 0.07, 0.35, 0.1)); break;
      case 'spike': this.osc('square', 900, t, 0.06, 0.06, 500); this.noise(t, 0.08, 0.15, 3000, 'highpass'); break;
      case 'swish': this.noise(t, 0.3, 0.09, 500, 'bandpass', 3, 1500); break;
      case 'door': [196, 294, 392, 587].forEach((f, i) => this.osc('sine', f, t + i * 0.12, 1.4, 0.08)); break;
      case 'win': [0, 3, 7, 10, 12, 15, 19].forEach((s, i) => this.osc('triangle', 294 * Math.pow(2, s / 12), t + i * 0.13, 0.9, 0.09)); break;
      case 'select': this.osc('triangle', 660, t, 0.12, 0.08); break;
      case 'locked': this.osc('square', 120, t, 0.15, 0.05, 90); break;
    }
  },
  // 背景音乐：希贾兹音阶拨弦 + 低音持续音 + 轻鼓
  startMusic() {
    const c = this.ctx;
    const drone = (f, v) => {
      const o = c.createOscillator(), fl = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = 260;
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 120;
      lfo.connect(lg); lg.connect(fl.frequency); lfo.start();
      g.gain.value = v; o.connect(fl); fl.connect(g); g.connect(this.mus); o.start();
    };
    drone(73.42, 0.09); drone(110, 0.05);
    const scale = [0, 1, 4, 5, 7, 8, 10, 12, 13, 16];
    let deg = 4, step = 0, next = c.currentTime + 0.2;
    const pluck = (f, t, v) => {
      const o = c.createOscillator(), o2 = c.createOscillator(), fl = c.createBiquadFilter(), g = c.createGain();
      o.type = 'triangle'; o2.type = 'sawtooth'; o.frequency.value = f; o2.frequency.value = f * 1.003;
      fl.type = 'lowpass'; fl.frequency.setValueAtTime(2400, t); fl.frequency.exponentialRampToValueAtTime(400, t + 0.6);
      const g2 = c.createGain(); g2.gain.value = 0.25;
      o.connect(fl); o2.connect(g2); g2.connect(fl); fl.connect(g); g.connect(this.mus);
      this.env(g, t, 0.004, 0.9, v); o.start(t); o2.start(t); o.stop(t + 1); o2.stop(t + 1);
    };
    const pattern = [1, 0, 2, 2, 1, 0, 2, 0];
    setInterval(() => {
      while (next < c.currentTime + 0.4) {
        const p = pattern[step % 8];
        if (p === 1) { this.osc('sine', 82, next, 0.25, 0.22, 50, this.mus); }
        else if (p === 2) this.noise(next, 0.05, 0.08, 3000, 'highpass', 1, 0, this.mus);
        if (step % 2 === 0 && Math.random() < 0.6) {
          deg = clamp(deg + Math.floor(rand(-2, 3)), 0, scale.length - 1);
          pluck(146.83 * Math.pow(2, scale[deg] / 12), next, 0.13);
          if (Math.random() < 0.15) pluck(146.83 * Math.pow(2, scale[clamp(deg - 2, 0, 9)] / 12), next + 0.105, 0.08);
        }
        step++; next += 0.21;
      }
    }, 100);
  }
};

// ---------------- 粒子 ----------------
const particles = [];
function addP(o) { if (particles.length < 600) particles.push(Object.assign({ vx: 0, vy: 0, g: 0, life: 1, max: 1, size: 2, color: '#fff', add: false, drag: 0 }, o)); }
function sparks(x, y, n, col) {
  for (let i = 0; i < n; i++) { const a = rand(0, Math.PI * 2), s = rand(80, 320); addP({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, g: 600, life: rand(0.2, 0.5), size: rand(1, 2.5), color: col || '#ffd27a', add: true, drag: 2 }); }
}
function dust(x, y, n, col) {
  for (let i = 0; i < n; i++) addP({ x: x + rand(-12, 12), y: y - rand(0, 4), vx: rand(-60, 60), vy: rand(-50, -10), g: 40, life: rand(0.4, 0.9), size: rand(2, 5), color: col || 'rgba(200,180,150,0.35)', drag: 3, puff: true });
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt; if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.vy += p.g * dt; const dr = Math.max(0, 1 - p.drag * dt); p.vx *= dr; p.vy *= dr;
    p.x += p.vx * dt; p.y += p.vy * dt;
  }
}
function drawParticles(c) {
  for (const p of particles) {
    const k = clamp(p.life / p.max, 0, 1);
    c.globalCompositeOperation = p.add ? 'lighter' : 'source-over';
    c.globalAlpha = p.puff ? k : Math.min(1, k * 1.5);
    c.fillStyle = p.color;
    const s = p.puff ? p.size * (2 - k) : p.size;
    if (p.puff) { c.beginPath(); c.arc(p.x, p.y, s, 0, Math.PI * 2); c.fill(); }
    else c.fillRect(p.x - s / 2, p.y - s / 2, s, s);
  }
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
}
