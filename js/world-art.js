'use strict';
const THEMES = [
  { key:'dungeon', bg:[40,44,56], stone:[96,102,116], top:[146,152,166], mass:[22,25,32], mortar:[24,26,32], dark:0.66, light:[255,170,90], sky:['#060a18','#1a2444'] },
  { key:'palace',  bg:[84,62,42], stone:[178,144,100], top:[222,192,144], mass:[46,33,22], mortar:[70,52,34], dark:0.44, light:[255,200,120], sky:['#0c1232','#3c2a5a'] },
  { key:'crypt',   bg:[32,42,36], stone:[88,102,86], top:[124,142,114], mass:[16,22,18], mortar:[18,24,20], dark:0.70, light:[170,255,180], sky:['#050a08','#132018'] },
  { key:'tower',   bg:[60,46,74], stone:[142,124,162], top:[190,172,208], mass:[30,22,40], mortar:[34,26,44], dark:0.34, light:[255,175,130], sky:['#2a1c4c','#f2894a'] },
];

// ---------- 静态层（背景墙 + 实心石块 + 装饰），每关预渲染一次 ----------
function buildStatic(L) {
  const P = STATIC_PAD, cw = (L.w + 2 * P) * TS, cnv = document.createElement('canvas');
  cnv.width = Math.ceil(cw * RS); cnv.height = Math.ceil(VH * RS);
  const c = cnv.getContext('2d'); c.setTransform(RS, 0, 0, RS, P * TS * RS, 0); // 关卡 x=0 在图中偏移 P 格
  const th = THEMES[L.theme];
  const sol = (x, y) => (x < 0 || x >= L.w || y < 0) ? true : (y >= ROWS ? false : L.t[y * L.w + x] === 1);
  const grd = c.createLinearGradient(0, 0, 0, VH);
  grd.addColorStop(0, rgb(th.bg, -8)); grd.addColorStop(1, rgb(th.bg, -22));
  c.fillStyle = grd; c.fillRect(-P * TS, 0, cw, VH);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < L.w; x++) if (!sol(x, y)) bgTile(c, x, y, th);
  for (let x = 0; x < L.w; x++) for (let s = 1; s <= 4; s++) {
    const r1 = 3 * s - 2, r2 = 3 * s - 1;
    if (!sol(x, r1) && !sol(x, r2) && !L.objCol[x + ',' + s]) bandDeco(c, x, s, th, L);
  }
  // 环境光遮蔽
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < L.w; x++) {
    if (sol(x, y)) continue;
    const px = x * TS, py = y * TS;
    if (sol(x, y - 1)) { const g = c.createLinearGradient(0, py, 0, py + 26); g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(px, py, TS, 26); }
    if (sol(x, y + 1)) { const g = c.createLinearGradient(0, py + TS - 10, 0, py + TS); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.35)'); c.fillStyle = g; c.fillRect(px, py + TS - 10, TS, 10); }
    if (sol(x - 1, y)) { const g = c.createLinearGradient(px, 0, px + 18, 0); g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(px, py, 18, TS); }
    if (sol(x + 1, y)) { const g = c.createLinearGradient(px + TS, 0, px + TS - 18, 0); g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(px + TS - 18, py, 18, TS); }
  }
  for (let y = 0; y < ROWS; y++) for (let x = -P; x < L.w + P; x++) if (sol(x, y)) solidTile(c, x, y, th, sol);
  for (const t of L.torches) torchBracket(c, t.x, t.y, th);
  return cnv;
}

function bgTile(c, x, y, th) {
  const px = x * TS, py = y * TS;
  c.fillStyle = rgb(th.mortar, 4); c.fillRect(px, py, TS, TS);
  for (let r = 0; r < 4; r++) {
    const by = py + r * 10, off = ((y * 4 + r) % 2) ? 10 : 0;
    for (let bx = -off; bx < TS; bx += 20) {
      const x0 = Math.max(0, bx), x1 = Math.min(TS, bx + 20);
      const j = hash(x * 13 + bx, y * 7 + r) * 14 - 7;
      c.fillStyle = rgb(th.bg, j); c.fillRect(px + x0 + 0.5, by + 0.5, x1 - x0 - 1, 9);
      c.fillStyle = 'rgba(255,255,255,0.035)'; c.fillRect(px + x0 + 0.5, by + 0.5, x1 - x0 - 1, 1);
    }
  }
  if (hash(x, y * 3) < 0.12) { // 裂纹
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1; c.beginPath();
    let cx = px + hash(x, y) * TS, cy = py + 4; c.moveTo(cx, cy);
    for (let i = 0; i < 4; i++) { cx += hash(x + i, y) * 10 - 5; cy += 7; c.lineTo(cx, cy); }
    c.stroke();
  }
}

function solidTile(c, x, y, th, sol) {
  const px = x * TS, py = y * TS;
  const up = !sol(x, y - 1), dn = !sol(x, y + 1), lf = !sol(x - 1, y), rt = !sol(x + 1, y);
  const near = up || dn || lf || rt || !sol(x - 1, y - 1) || !sol(x + 1, y - 1) || !sol(x - 1, y + 1) || !sol(x + 1, y + 1);
  if (!near) {
    c.fillStyle = rgb(th.mass, hash(x, y) * 6 - 3); c.fillRect(px, py, TS, TS);
    if (hash(x * 3, y) < 0.3) { c.fillStyle = 'rgba(255,255,255,0.025)'; c.fillRect(px + 4, py + 6, 30, 1); }
    return;
  }
  c.fillStyle = rgb(th.mortar); c.fillRect(px, py, TS, TS);
  stoneBricks(c, px, py, x, y, th);
  if (up) floorLip(c, px, py, x, y, th);
  if (dn) {
    const g = c.createLinearGradient(0, py + TS - 9, 0, py + TS); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.6)');
    c.fillStyle = g; c.fillRect(px, py + TS - 9, TS, 9);
    if (th.key === 'crypt' && hash(x, y + 9) < 0.5) { c.fillStyle = 'rgba(80,120,70,0.7)'; for (let i = 0; i < 3; i++) { const vx = px + hash(x + i, y) * TS; c.fillRect(vx, py + TS, 1.5, 4 + hash(x, y + i) * 10); } }
  }
  if (lf) { const g = c.createLinearGradient(px, 0, px + 6, 0); g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(px, py, 6, TS); }
  if (rt) { const g = c.createLinearGradient(px + TS, 0, px + TS - 7, 0); g.addColorStop(0, 'rgba(0,0,0,0.4)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(px + TS - 7, py, 7, TS); }
}

function stoneBricks(c, px, py, x, y, th) {
  for (let r = 0; r < 2; r++) {
    const by = py + r * 20, off = ((y * 2 + r) % 2) ? 10 : 0;
    for (let bx = -off; bx < TS; bx += 20) {
      const x0 = Math.max(0, bx), x1 = Math.min(TS, bx + 20), w = x1 - x0 - 1.5;
      const j = hash(x * 7 + bx, y * 5 + r) * 26 - 13;
      c.fillStyle = rgb(th.stone, j); c.fillRect(px + x0 + 0.75, by + 0.75, w, 18.5);
      c.fillStyle = 'rgba(255,255,255,0.10)'; c.fillRect(px + x0 + 0.75, by + 0.75, w, 1.5);
      c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(px + x0 + 0.75, by + 17.5, w, 1.75);
      for (let k = 0; k < 3; k++) { c.fillStyle = hash(x + k, y * 9 + bx) < 0.5 ? 'rgba(0,0,0,0.15)' : 'rgba(255,255,255,0.07)'; c.fillRect(px + x0 + 2 + hash(x * 5 + k, y + bx) * (w - 4), by + 3 + hash(x + bx, y * 2 + k) * 13, 1.5, 1.5); }
    }
  }
}

function floorLip(c, px, py, x, y, th) {
  c.fillStyle = rgb(th.top, hash(x, y) * 10 - 5); c.fillRect(px, py, TS, 7);
  c.fillStyle = 'rgba(255,255,255,0.28)'; c.fillRect(px, py, TS, 1.2);
  c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(px, py + 7, TS, 2);
  c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(px + (hash(x, y + 1) * 30 | 0) + 5, py + 1, 1, 6);
  for (let i = 0; i < 2; i++) { c.fillStyle = rgb(th.top, -30); c.fillRect(px + hash(x + i, y * 2) * 36, py - 1.5, 2.5, 1.5); }
  if (th.key === 'crypt' && hash(x * 2, y) < 0.45) { c.fillStyle = 'rgba(90,140,70,0.85)'; for (let i = 0; i < 5; i++) c.fillRect(px + hash(x, y + i) * 38, py - 2 - hash(x + i, y) * 3, 2, 3); }
  if (th.key === 'palace') { c.fillStyle = 'rgba(230,180,80,0.35)'; c.fillRect(px, py + 4, TS, 1); }
}

function torchBracket(c, x, y, th) {
  c.fillStyle = '#2a2018'; c.fillRect(x - 7, y + 14, 14, 4);
  c.fillStyle = '#4a3a2a'; c.fillRect(x - 3, y + 4, 6, 16);
  c.fillStyle = '#6b5640'; c.beginPath(); c.moveTo(x - 7, y + 2); c.lineTo(x + 7, y + 2); c.lineTo(x + 4, y + 8); c.lineTo(x - 4, y + 8); c.closePath(); c.fill();
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(x - 6, y + 20, 12, 3);
}

function windowSky(c, wx, wy, w, h, th, x) {
  const g = c.createLinearGradient(0, wy, 0, wy + h);
  g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]);
  c.fillStyle = g; c.fillRect(wx, wy, w, h);
  for (let i = 0; i < 4; i++) { c.fillStyle = `rgba(255,255,240,${0.3 + hash(x, i) * 0.6})`; c.fillRect(wx + hash(x + i, 3) * w, wy + hash(x, i + 7) * h * 0.6, 1, 1); }
  if (th.key === 'tower' || th.key === 'palace') {
    c.fillStyle = th.key === 'tower' ? 'rgba(70,30,50,0.9)' : 'rgba(10,8,20,0.9)';
    c.beginPath(); c.moveTo(wx, wy + h);
    for (let i = 0; i <= 6; i++) c.lineTo(wx + w * i / 6, wy + h - 6 - Math.sin(x * 1.7 + i) * 4 - 3);
    c.lineTo(wx + w, wy + h); c.fill();
  }
}

function archPath(c, x, y, w, h) {
  c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y + w / 2);
  c.quadraticCurveTo(x, y, x + w / 2, y - 2); c.quadraticCurveTo(x + w, y, x + w, y + w / 2);
  c.lineTo(x + w, y + h); c.closePath();
}

function bandDeco(c, x, s, th, L) {
  const top = (3 * s - 2) * TS, bot = 3 * s * TS, cx = x * TS + 20, h = hash(x * 31, s * 17);
  if (th.key === 'dungeon') {
    if (x % 8 === 5) {
      c.fillStyle = rgb(th.bg, 10); c.fillRect(cx - 11, top, 22, bot - top);
      for (let yy = top; yy < bot; yy += 14) { c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(cx - 11, yy, 22, 1.5); }
      c.fillStyle = 'rgba(255,255,255,0.06)'; c.fillRect(cx - 11, top, 3, bot - top);
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(cx + 8, top, 3, bot - top);
    } else if (h < 0.14) {
      c.strokeStyle = '#3a3a40'; c.lineWidth = 1.6; const len = 3 + (h * 40 | 0) % 4;
      for (let i = 0; i < len; i++) { c.beginPath(); c.ellipse(cx, top + 4 + i * 7, i % 2 ? 1.5 : 3, 4, 0, 0, Math.PI * 2); c.stroke(); }
      c.strokeStyle = '#555'; c.beginPath(); c.arc(cx, top + 8 + len * 7, 5, 0, Math.PI); c.stroke();
    } else if (h < 0.24) {
      const wx = cx - 9, wy = top + 10; windowSky(c, wx, wy, 18, 16, th, x);
      c.fillStyle = '#1b1b20'; for (let i = 0; i < 4; i++) c.fillRect(wx + 2 + i * 5, wy, 1.6, 16);
      c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 2; c.strokeRect(wx, wy, 18, 16);
    } else if (h < 0.3) {
      bones(c, cx, bot - 2);
    }
  } else if (th.key === 'palace') {
    if (x % 6 === 2) {
      const g = c.createLinearGradient(cx - 9, 0, cx + 9, 0);
      g.addColorStop(0, rgb(th.stone, 20)); g.addColorStop(0.5, rgb(th.stone, 40)); g.addColorStop(1, rgb(th.stone, -25));
      c.fillStyle = g; c.fillRect(cx - 8, top + 8, 16, bot - top - 14);
      c.fillStyle = 'rgba(0,0,0,0.15)'; for (let i = -5; i <= 5; i += 3.3) c.fillRect(cx + i, top + 10, 1, bot - top - 18);
      c.fillStyle = '#c8973c'; c.fillRect(cx - 12, top + 2, 24, 7); c.fillRect(cx - 11, bot - 8, 22, 6);
      c.fillStyle = '#f0c868'; c.fillRect(cx - 12, top + 2, 24, 1.5);
    } else if (x % 12 === 8) {
      const wx = cx - 13, wy = top + 8; c.save(); archPath(c, wx, wy, 26, 52); c.clip(); windowSky(c, wx, wy - 4, 26, 58, th, x);
      if (x % 24 === 8) { c.fillStyle = '#f6e7b0'; c.beginPath(); c.arc(wx + 17, wy + 14, 5, 0, 7); c.fill(); c.fillStyle = th.sky[0]; c.beginPath(); c.arc(wx + 19, wy + 12.5, 4.5, 0, 7); c.fill(); }
      c.restore();
      c.strokeStyle = '#c8973c'; c.lineWidth = 2.5; archPath(c, wx, wy, 26, 52); c.stroke();
      c.strokeStyle = 'rgba(200,150,60,0.5)'; c.lineWidth = 1; c.beginPath(); c.moveTo(cx, wy); c.lineTo(cx, wy + 52); c.moveTo(wx, wy + 28); c.lineTo(wx + 26, wy + 28); c.stroke();
    } else if (x % 12 === 5) {
      c.fillStyle = '#7d1622'; c.beginPath(); c.moveTo(cx - 10, top + 2); c.lineTo(cx + 10, top + 2); c.lineTo(cx + 10, top + 44); c.lineTo(cx, top + 52); c.lineTo(cx - 10, top + 44); c.closePath(); c.fill();
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(cx + 4, top + 2, 6, 44);
      c.strokeStyle = '#e1ac4a'; c.lineWidth = 1.5; c.beginPath(); c.arc(cx, top + 22, 6, 0, 7); c.stroke();
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; c.beginPath(); c.moveTo(cx + Math.cos(a) * 7.5, top + 22 + Math.sin(a) * 7.5); c.lineTo(cx + Math.cos(a) * 10, top + 22 + Math.sin(a) * 10); c.stroke(); }
      c.fillStyle = '#e1ac4a'; c.fillRect(cx - 11, top, 22, 3);
    } else if (h < 0.1) {
      c.fillStyle = '#8a4b2a'; c.beginPath(); c.ellipse(cx, bot - 10, 8, 9, 0, 0, 7); c.fill(); c.fillRect(cx - 4, bot - 22, 8, 5);
      c.fillStyle = 'rgba(255,220,150,0.35)'; c.fillRect(cx - 6, bot - 14, 2, 6);
    }
  } else if (th.key === 'crypt') {
    if (x % 7 === 3) {
      c.fillStyle = 'rgba(0,0,0,0.5)'; archPath(c, cx - 13, top + 14, 26, 34); c.fill();
      c.strokeStyle = rgb(th.stone, -10); c.lineWidth = 3; archPath(c, cx - 13, top + 14, 26, 34); c.stroke();
      skull(c, cx, top + 40); bones(c, cx + 2, top + 47);
    } else if (h < 0.3) {
      c.strokeStyle = 'rgba(70,120,60,0.85)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(cx - 8, top);
      const ln = 20 + h * 90; c.bezierCurveTo(cx + 6, top + ln * 0.3, cx - 10, top + ln * 0.6, cx + 2, top + ln); c.stroke();
      c.fillStyle = 'rgba(90,150,70,0.9)'; for (let i = 1; i < 5; i++) { const yy = top + ln * i / 5; c.beginPath(); c.ellipse(cx - 2 + Math.sin(i * 2) * 5, yy, 3, 1.6, i, 0, 7); c.fill(); }
    } else if (h < 0.4) {
      c.strokeStyle = 'rgba(220,220,220,0.18)'; c.lineWidth = 0.7; const ox = x * TS, oy = top;
      for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox + 26 * Math.cos(i * 0.35), oy + 26 * Math.sin(i * 0.35)); c.stroke(); }
      for (let r = 8; r < 26; r += 6) { c.beginPath(); c.arc(ox, oy, r, 0, Math.PI / 2 - 0.2); c.stroke(); }
    }
  } else {
    if (x % 5 === 2) {
      const wx = cx - 11, wy = top + 6; c.save(); archPath(c, wx, wy, 22, 62); c.clip(); windowSky(c, wx, wy - 4, 22, 70, th, x); c.restore();
      c.strokeStyle = rgb(th.top, 10); c.lineWidth = 3; archPath(c, wx, wy, 22, 62); c.stroke();
      c.fillStyle = 'rgba(255,170,110,0.12)'; c.beginPath(); c.moveTo(wx, wy + 62); c.lineTo(wx + 22, wy + 62); c.lineTo(wx + 40, bot); c.lineTo(wx + 8, bot); c.closePath(); c.fill();
    } else if (x % 5 === 4) {
      c.fillStyle = rgb(th.stone, -10); c.fillRect(cx - 5, top, 10, bot - top);
      c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(cx - 5, top, 2, bot - top);
      c.fillStyle = rgb(th.top, 0); c.fillRect(cx - 8, top, 16, 4); c.fillRect(cx - 8, bot - 4, 16, 4);
    } else if (h < 0.18) {
      c.fillStyle = '#4a2a66'; c.fillRect(cx - 9, top + 4, 18, 36);
      c.strokeStyle = '#d9a94a'; c.lineWidth = 1; c.strokeRect(cx - 7, top + 6, 14, 32);
      c.beginPath(); c.moveTo(cx - 4, top + 14); c.lineTo(cx + 4, top + 14); c.lineTo(cx - 4, top + 30); c.lineTo(cx + 4, top + 30); c.closePath(); c.stroke();
    }
  }
}
function skull(c, x, y) {
  c.fillStyle = '#cfc6b0'; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); c.fillRect(x - 3, y + 2, 6, 4);
  c.fillStyle = '#1a1a14'; c.fillRect(x - 3, y - 1, 2, 2); c.fillRect(x + 1, y - 1, 2, 2);
}
function bones(c, x, y) {
  c.strokeStyle = '#bdb39c'; c.lineWidth = 2; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x - 9, y); c.lineTo(x + 7, y - 2); c.moveTo(x - 4, y - 3); c.lineTo(x + 9, y + 0.5); c.stroke();
}

// ---------- 动态物件 ----------
function drawTorchFlame(c, t, time) {
  const f = Math.sin(time * 13 + t.f) * 0.5 + Math.sin(time * 7.3 + t.f * 2) * 0.5;
  const x = t.x, y = t.y + 2, h = 16 + f * 3;
  c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(x, y - 4, 0, x, y - 4, 26); g.addColorStop(0, 'rgba(255,170,60,0.45)'); g.addColorStop(1, 'rgba(255,100,20,0)');
  c.fillStyle = g; c.fillRect(x - 26, y - 30, 52, 52);
  c.globalCompositeOperation = 'source-over';
  const layer = (w, hh, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x - w, y - hh * 0.5, x + f * 2, y - hh); c.quadraticCurveTo(x + w, y - hh * 0.5, x + w, y); c.quadraticCurveTo(x, y + 3, x - w, y); c.fill(); };
  layer(6, h, '#e2531c'); layer(4.2, h * 0.75, '#ffa233'); layer(2.4, h * 0.45, '#fff2b0');
}

function drawExit(c, e, time, th) {
  const x = e.tc * TS + 20, b = (e.tr + 1) * TS, top = b - 80, w = 50;
  c.fillStyle = rgb(th.stone, -40); archPath(c, x - w / 2 - 6, top - 6, w + 12, 86); c.fill();
  c.save(); archPath(c, x - w / 2, top, w, 80); c.clip();
  const g = c.createLinearGradient(0, top, 0, b); g.addColorStop(0, '#fff3c4'); g.addColorStop(1, '#f0a83a');
  c.fillStyle = g; c.fillRect(x - w / 2, top - 4, w, 90);
  for (let i = 0; i < 6; i++) { c.fillStyle = `rgba(255,255,255,${0.2 + 0.2 * Math.sin(time * 2 + i)})`; c.fillRect(x - w / 2 + i * 9 + 2, top, 2, 80); }
  const o = e.open, lw = (w / 2) * (1 - o);
  for (const d of [-1, 1]) {
    const lx = d < 0 ? x - w / 2 : x + w / 2 - lw;
    const dg = c.createLinearGradient(lx, 0, lx + lw, 0); dg.addColorStop(0, '#6b3a17'); dg.addColorStop(1, '#8c5223');
    c.fillStyle = dg; c.fillRect(lx, top - 4, lw, 86);
    if (lw > 4) {
      c.strokeStyle = '#d6a240'; c.lineWidth = 1.5; c.strokeRect(lx + 3, top + 12, lw - 6, 30); c.strokeRect(lx + 3, top + 48, lw - 6, 26);
      c.fillStyle = '#e8b850'; c.beginPath(); c.arc(d < 0 ? lx + lw - 5 : lx + 5, top + 44, 2, 0, 7); c.fill();
    }
  }
  c.restore();
  c.strokeStyle = '#d6a240'; c.lineWidth = 3; archPath(c, x - w / 2, top, w, 80); c.stroke();
  // 沙漏纹章
  const hy = top - 16;
  c.fillStyle = e.open > 0.5 ? '#ffd76a' : '#a07a30';
  c.beginPath(); c.moveTo(x - 6, hy - 7); c.lineTo(x + 6, hy - 7); c.lineTo(x, hy); c.lineTo(x + 6, hy + 7); c.lineTo(x - 6, hy + 7); c.lineTo(x, hy); c.closePath(); c.fill();
  c.fillRect(x - 8, hy - 9, 16, 2); c.fillRect(x - 8, hy + 7, 16, 2);
}

function drawGate(c, g) {
  const x = g.tc * TS + 20, top = (g.tr - 1) * TS, bot = top + 80 * (1 - g.open);
  c.fillStyle = '#1b1712'; c.fillRect(x - 17, top - 3, 34, 5);
  if (bot - top < 2) return;
  c.strokeStyle = '#2d2a28'; c.lineWidth = 3.4;
  for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(x + i * 6.5, top); c.lineTo(x + i * 6.5, bot); c.stroke(); }
  c.strokeStyle = '#6f6a63'; c.lineWidth = 1;
  for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(x + i * 6.5 - 1, top); c.lineTo(x + i * 6.5 - 1, bot); c.stroke(); }
  c.fillStyle = '#3a3532';
  for (let yy = bot - 8; yy > top; yy -= 22) c.fillRect(x - 15, yy - 2, 30, 4);
  c.fillStyle = '#7a746c';
  for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(x + i * 6.5 - 2, bot); c.lineTo(x + i * 6.5 + 2, bot); c.lineTo(x + i * 6.5, bot + 5); c.closePath(); c.fill(); }
}

function drawPlate(c, p, time) {
  const x = p.tc * TS, y = (p.tr + 1) * TS, h = p.down ? 1.5 : 4;
  c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(x + 4, y - 1, 32, 2);
  c.fillStyle = p.exit ? '#8a6a3a' : '#6d6a66'; c.fillRect(x + 5, y - h, 30, h);
  c.fillStyle = 'rgba(255,255,255,0.2)'; c.fillRect(x + 5, y - h, 30, 1);
  const glow = p.down || p.lit > 0;
  c.fillStyle = glow ? (p.exit ? '#ffd76a' : '#7fe3ff') : 'rgba(0,0,0,0.35)';
  c.fillRect(x + 17, y - h + 0.5, 6, 1.2);
}

function drawSpikes(c, s) {
  const x = s.tc * TS, y = (s.tr + 1) * TS, e = s.ext;
  // 收起时也要看得出来：铁格栅 + 一排露出的刺尖，隔几秒闪一下寒光
  c.fillStyle = 'rgba(110,14,10,0.55)'; c.beginPath(); c.ellipse(x + 20, y - 1, 27, 3.2, 0, 0, Math.PI * 2); c.fill(); // 干涸的血迹
  c.fillStyle = '#1a1714'; c.fillRect(x + 2, y - 5, 36, 5);
  c.fillStyle = '#6b6258'; c.fillRect(x + 2, y - 5, 36, 1.5);
  c.fillStyle = '#0a0908'; for (let i = 0; i < 5; i++) c.fillRect(x + 4.5 + i * 7, y - 3.5, 3, 2.5);
  const glint = Math.max(0, Math.sin(game.time * 2.2 + s.tc * 1.7)) ** 12;
  for (let i = 0; i < 5; i++) {
    const sx = x + 6 + i * 7, hh = Math.max(8, (24 + (i % 2) * 4) * e);
    const g = c.createLinearGradient(sx - 2.5, 0, sx + 2.5, 0); g.addColorStop(0, '#cfd6dd'); g.addColorStop(1, '#5d646c');
    c.fillStyle = g; c.beginPath(); c.moveTo(sx - 2.6, y - 2); c.lineTo(sx, y - 2 - hh); c.lineTo(sx + 2.6, y - 2); c.closePath(); c.fill();
    if (glint > 0.05 && e < 0.5) { c.fillStyle = 'rgba(255,240,220,' + glint + ')'; c.fillRect(sx - 1, y - 2 - hh, 2, 2); }
  }
}

// 落刃：藏在天花板槽里，周期性猛地落下再缓缓升起。只有正下方一窄条是危险区。
const BLADE_CYCLE = 2.0, BLADE_OPEN = 1.2, BLADE_SLAM = 0.12, BLADE_HOLD = 0.3;
function bladeInfo(pd, time) {
  const cyc = ((time + pd.ph) % BLADE_CYCLE + BLADE_CYCLE) % BLADE_CYCLE;
  let k;
  if (cyc < BLADE_OPEN) k = 0;
  else if (cyc < BLADE_OPEN + BLADE_SLAM) k = (cyc - BLADE_OPEN) / BLADE_SLAM;
  else if (cyc < BLADE_OPEN + BLADE_SLAM + BLADE_HOLD) k = 1;
  else k = 1 - (cyc - BLADE_OPEN - BLADE_SLAM - BLADE_HOLD) / (BLADE_CYCLE - BLADE_OPEN - BLADE_SLAM - BLADE_HOLD);
  const x = pd.tc * TS + 20, top = (pd.tr - 1) * TS;
  return { cyc, k, x, top, bottom: top + 4 + 74 * k, untilSlam: cyc < BLADE_OPEN ? BLADE_OPEN - cyc : BLADE_CYCLE - cyc + BLADE_OPEN };
}
function drawBlade(c, pd, time) {
  const B = bladeInfo(pd, time), x = B.x, top = B.top;
  // 侧轨与天花板槽
  c.fillStyle = '#1c1915'; c.fillRect(x - 15, top - 2, 30, 7);
  c.fillStyle = '#3a342d'; c.fillRect(x - 13, top, 3, 80); c.fillRect(x + 10, top, 3, 80);
  c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(x - 13, top, 1, 80); c.fillRect(x + 10, top, 1, 80);
  // 槽口里藏着的刀刃下沿：收起时也看得到一线寒光
  c.fillStyle = '#9aa3ab'; c.fillRect(x - 9, top + 3, 18, 2);
  // 预警：落下前 0.6 秒槽口和两侧轨道越来越红
  if (B.k === 0 && B.untilSlam < BLADE_WARN) {
    const w = 1 - B.untilSlam / BLADE_WARN;
    c.fillStyle = `rgba(255,110,50,${0.35 + 0.6 * w})`; c.fillRect(x - 14, top + 1, 28, 5);
    c.fillStyle = `rgba(255,90,40,${0.5 * w})`; c.fillRect(x - 13, top, 3, 80 * w); c.fillRect(x + 10, top, 3, 80 * w);
  }
  const bot = B.bottom, h = bot - top;
  if (h > 3) {
    const g = c.createLinearGradient(x - 10, 0, x + 10, 0); g.addColorStop(0, '#7d868f'); g.addColorStop(0.5, '#e9eef2'); g.addColorStop(1, '#6b737b');
    c.fillStyle = g; c.beginPath(); c.moveTo(x - 9, top); c.lineTo(x + 9, top); c.lineTo(x + 9, bot - 6); c.quadraticCurveTo(x, bot + 3, x - 9, bot - 6); c.closePath(); c.fill();
    c.fillStyle = '#4a443d'; c.fillRect(x - 9, top, 18, Math.min(h, 10));
    c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(x - 1, top + 10, 1, Math.max(0, h - 16));
  }
  if (B.k === 1 && B.cyc < BLADE_OPEN + BLADE_SLAM + 0.06) { c.fillStyle = 'rgba(255,230,180,0.5)'; c.fillRect(x - 14, bot - 2, 28, 2); }
}
const BLADE_WARN = 0.6;
// 落刃正下方的地面：刀痕 + 血迹，落下前一刻地面泛红（画在人物下层）
function drawBladeMark(c, pd, time) {
  const B = bladeInfo(pd, time), x = B.x, y = B.top + 80;
  c.fillStyle = 'rgba(110,14,10,0.5)'; c.beginPath(); c.ellipse(x, y - 1, 22, 3, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#0e0c0a'; c.fillRect(x - 10, y - 3, 20, 3);
  c.fillStyle = 'rgba(0,0,0,0.6)'; for (const o of [-14, 13]) c.fillRect(x + o, y - 2, 2, 2);
  if (B.k === 0 && B.untilSlam < BLADE_WARN) {
    const w = 1 - B.untilSlam / BLADE_WARN;
    c.fillStyle = `rgba(255,70,40,${0.45 * w})`; c.fillRect(x - 16, y - 4, 32, 4);
  }
}

function drawPotion(c, p, time) {
  if (p.taken) return;
  const x = p.tc * TS + 20, y = (p.tr + 1) * TS - 2 + Math.sin(time * 2 + p.tc) * 1.2;
  const col = p.type === 'M' ? ['#4dff9a', '#13804a'] : ['#ff5c5c', '#8a1020'];
  c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(x, y - 8, 0, x, y - 8, 18); g.addColorStop(0, p.type === 'M' ? 'rgba(80,255,150,0.35)' : 'rgba(255,80,80,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(x - 18, y - 26, 36, 36);
  c.globalCompositeOperation = 'source-over';
  const s = p.type === 'M' ? 1.25 : 1;
  c.fillStyle = 'rgba(200,220,230,0.5)'; c.beginPath(); c.arc(x, y - 6 * s, 6 * s, 0, 7); c.fill();
  c.fillRect(x - 2 * s, y - 16 * s, 4 * s, 6 * s);
  c.fillStyle = col[1]; c.beginPath(); c.arc(x, y - 6 * s, 5 * s, 0, Math.PI * 2); c.fill();
  c.fillStyle = col[0]; c.beginPath(); c.arc(x, y - 6 * s, 5 * s, Math.PI * 0.05, Math.PI * 0.95); c.fill();
  c.fillStyle = '#6b4a2a'; c.fillRect(x - 2.5 * s, y - 18 * s, 5 * s, 3 * s);
  c.fillStyle = 'rgba(255,255,255,0.7)'; c.fillRect(x - 3 * s, y - 9 * s, 1.5, 3);
}

function drawLooseTile(c, lo, th, time) {
  if (lo.state === 3) return;
  let x = lo.tc * TS, y = lo.y;
  if (lo.state === 1) { x += rand(-1.5, 1.5); y += rand(-1, 1.5); }
  // 没踩时也会隔几秒轻轻晃一下
  else if (lo.state === 0 && Math.sin(time * 1.3 + lo.tc * 2.1) > 0.97) { x += rand(-0.8, 0.8); y += rand(-0.3, 0.6); }
  c.fillStyle = rgb(th.mortar); c.fillRect(x, y, TS, TS);
  stoneBricks(c, x, y, lo.tc, lo.tr, th);
  floorLip(c, x, y, lo.tc, lo.tr, th);
  // 明显的裂纹（亮边 + 暗缝），两侧和上沿有黑色缝隙
  const crack = (dx, dy) => { c.beginPath(); c.moveTo(x + 6 + dx, y + 1 + dy); c.lineTo(x + 14 + dx, y + 11 + dy); c.lineTo(x + 10 + dx, y + 23 + dy); c.lineTo(x + 16 + dx, y + 34 + dy);
    c.moveTo(x + 14 + dx, y + 11 + dy); c.lineTo(x + 24 + dx, y + 14 + dy); c.moveTo(x + 30 + dx, y + 1 + dy); c.lineTo(x + 26 + dx, y + 14 + dy); c.lineTo(x + 31 + dx, y + 26 + dy); c.stroke(); };
  c.lineWidth = 1.2; c.strokeStyle = 'rgba(255,240,210,0.22)'; crack(0.8, 0.8);
  c.lineWidth = 1.6; c.strokeStyle = 'rgba(0,0,0,0.8)'; crack(0, 0);
  c.fillStyle = 'rgba(0,0,0,0.75)'; c.fillRect(x, y, 2, TS); c.fillRect(x + TS - 2, y, 2, TS); c.fillRect(x, y, TS, 1.5);
}
function drawRubble(c, r, th) {
  for (let i = 0; i < 7; i++) {
    c.fillStyle = rgb(th.stone, hash(r.x + i, 3) * 30 - 25);
    const w = 3 + hash(r.x, i) * 7;
    c.fillRect(r.x + 2 + hash(i, r.x) * 32, r.y - w * 0.6, w, w * 0.6);
  }
}
