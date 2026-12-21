'use strict';
const PAL_HERO = { skin:'#c98d5f', skinD:'#a5704a', hair:'#20140e', tunic:'#ece3cc', tunicD:'#c3b897', pants:'#3f6f78', pantsD:'#2c5058', sash:'#d9a640', boots:'#5b3b24', bootsD:'#43291a', scarf:'#21b0a8' };
const PAL_GUARD = { skin:'#b97a4f', skinD:'#94603d', hair:'#1a100a', tunic:'#9b2230', tunicD:'#6a1520', pants:'#3d3046', pantsD:'#2b2133', sash:'#d6a640', boots:'#2c1e14', bootsD:'#1f150e', helm:'#a9b2bc', beard:'#2b1a10', plume:'#d23a3a' };
const PAL_BOSS = { skin:'#a86d45', skinD:'#87553a', hair:'#111', tunic:'#2b2338', tunicD:'#1a1524', pants:'#3a2f4d', pantsD:'#271f35', sash:'#e0b04a', boots:'#18120c', bootsD:'#100c08', helm:'#d9ab45', beard:'#e8e2d0', plume:'#9a5cf0', cape:'#5b1f7a', blade:'#f2d78a' };

const POSE = {
  stand:  { l1:.06, k1:.04, l2:-.08, k2:.06, a1:.12, e1:.25, a2:-.12, e2:.2, lean:.02, bob:0, sw:0, hx:0 },
  guard:  { l1:.4, k1:.55, l2:-.42, k2:.35, a1:1.25, e1:.35, a2:-.4, e2:1.4, lean:.06, bob:0, sw:.45, hx:0 },
  crouch: { l1:1.5, k1:2.5, l2:1.1, k2:2.4, a1:.6, e1:.6, a2:.3, e2:.8, lean:.5, bob:0, sw:0, hx:0 },
  leap:   { l1:.95, k1:.6, l2:-.75, k2:1.0, a1:1.0, e1:.3, a2:-.8, e2:.4, lean:.3, bob:0, sw:0, hx:0 },
  hop:    { l1:.5, k1:1.1, l2:.2, k2:1.2, a1:2.2, e1:.3, a2:2.0, e2:.3, lean:.05, bob:0, sw:0, hx:0 },
  fall:   { l1:.35, k1:.7, l2:-.25, k2:.9, a1:2.5, e1:.4, a2:2.2, e2:.5, lean:-.05, bob:0, sw:0, hx:0 },
  hang:   { l1:.08, k1:.12, l2:-.05, k2:.2, a1:3.0, e1:.05, a2:2.94, e2:.08, lean:-.04, bob:0, sw:0, hx:0 },
  pull:   { l1:1.3, k1:1.9, l2:.9, k2:2.0, a1:1.5, e1:1.6, a2:1.35, e2:1.7, lean:.35, bob:0, sw:0, hx:0 },
  hurt:   { l1:-.2, k1:.3, l2:-.5, k2:.4, a1:.6, e1:.8, a2:-.9, e2:.6, lean:-.35, bob:0, sw:.3, hx:0 },
  block:  { l1:.3, k1:.5, l2:-.45, k2:.3, a1:2.0, e1:.7, a2:-.4, e2:1.4, lean:-.05, bob:0, sw:.4, hx:0 },
  windup: { l1:.25, k1:.4, l2:-.5, k2:.3, a1:2.6, e1:.5, a2:-.6, e2:1.2, lean:-.12, bob:0, sw:.9, hx:0 },
  thrust: { l1:.85, k1:.9, l2:-.65, k2:.15, a1:1.55, e1:.02, a2:-.9, e2:.4, lean:.32, bob:0, sw:0, hx:0 },
  dead:   { l1:.1, k1:.05, l2:-.15, k2:.15, a1:2.4, e1:.3, a2:1.9, e2:.4, lean:0, bob:0, sw:0, hx:0 },
};
function mixPose(A, B, t) { t = clamp(t, 0, 1); const o = {}; for (const k in A) o[k] = lerp(A[k], B[k] != null ? B[k] : A[k], t); return o; }
function runPose(ph, amp, lean) {
  const s1 = Math.sin(ph), s2 = Math.sin(ph + Math.PI);
  return { l1:amp * s1, k1:.2 + 1.0 * Math.max(0, Math.cos(ph)), l2:amp * s2, k2:.2 + 1.0 * Math.max(0, Math.cos(ph + Math.PI)),
    a1:-amp * .9 * s1, e1:.9, a2:-amp * .9 * s2, e2:.9, lean, bob:-Math.abs(Math.cos(ph)) * 2 * amp, sw:0, hx:0 };
}
function fightStep(ph) {
  const P = Object.assign({}, POSE.guard); const s = Math.sin(ph);
  P.l1 += s * .22; P.l2 -= s * .22; P.k1 += Math.max(0, s) * .3; P.k2 += Math.max(0, -s) * .3; P.bob = -Math.abs(s) * 1.2;
  return P;
}

function shadeHex(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16 & 255) * f | 0},${(n >> 8 & 255) * f | 0},${(n & 255) * f | 0})`;
}

// 绘制人物；返回头部世界坐标（给围巾用）
function drawFigure(c, x, y, face, P, pal, o) {
  o = o || {}; const sc = o.scale || 1;
  c.save(); c.translate(x, y); c.scale(face * sc, sc); if (o.rot) c.rotate(o.rot);
  if (o.alpha != null) c.globalAlpha = o.alpha;
  const T = 15, A = 11;
  const legP = (a, k) => { const kx = Math.sin(a) * T, ky = Math.cos(a) * T, s = a - k; return { kx, ky, fx:kx + Math.sin(s) * T, fy:ky + Math.cos(s) * T, s }; };
  const g1 = legP(P.l1, P.k1), g2 = legP(P.l2, P.k2);
  let hy = o.air ? -31 : -Math.max(g1.fy, g2.fy);
  hy += P.bob || 0;
  const hx = P.hx || 0, ln = P.lean || 0;
  const dX = Math.sin(ln), dY = -Math.cos(ln), pX = -dY, pY = dX;
  const nx = hx + dX * 19, ny = hy + dY * 19;
  const hdx = nx + dX * 8, hdy = ny + dY * 8;
  const sx = nx - dX * 2, sy = ny - dY * 2;
  const armP = (a, e) => { const ex = sx + Math.sin(a) * A, ey = sy + Math.cos(a) * A, f = a + e; return { ex, ey, hx:ex + Math.sin(f) * A, hy:ey + Math.cos(f) * A, f }; };
  const r1 = armP(P.a1, P.e1), r2 = armP(P.a2, P.e2);
  c.lineCap = 'round'; c.lineJoin = 'round';
  const seg = (x1, y1, x2, y2, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };

  // 披风（首领）
  if (pal.cape) {
    const sway = Math.sin((o.time || 0) * 3) * 3;
    c.fillStyle = pal.cape; c.beginPath(); c.moveTo(nx - pX * 3, ny - pY * 3); c.lineTo(nx - pX * 7, ny + 2);
    c.quadraticCurveTo(hx - pX * 16 + sway, hy + 8, hx - pX * 14 + sway, hy + 26); c.lineTo(hx - pX * 4, hy + 24); c.closePath(); c.fill();
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(hx - pX * 12 + sway, hy + 20, 6, 5);
  }
  // 刀鞘
  if (!o.sword) {
    seg(hx - pX * 3, hy + 3, hx - pX * 20, hy + 13, 3.5, '#4a2c18');
    seg(hx - pX * 18, hy + 12, hx - pX * 21, hy + 14, 3.5, '#d4a23c');
  }
  const drawArm = (r, dark) => {
    seg(sx, sy, r.ex, r.ey, 5.2, dark ? pal.tunicD : pal.tunic);
    seg(r.ex, r.ey, r.hx, r.hy, 4, dark ? pal.skinD : pal.skin);
    c.fillStyle = dark ? pal.skinD : pal.skin; c.beginPath(); c.arc(r.hx, r.hy, 2.4, 0, 7); c.fill();
  };
  const drawLeg = (g, dark) => {
    const kx = hx + g.kx, ky = hy + g.ky, fx = hx + g.fx, fy = hy + g.fy;
    const pc = dark ? pal.pantsD : pal.pants, bc = dark ? pal.bootsD : pal.boots;
    seg(hx, hy, kx, ky, 7.5, pc);
    const bx = kx + (fx - kx) * .5, by = ky + (fy - ky) * .5;
    seg(kx, ky, bx, by, 6.5, pc);
    seg(bx, by, fx, fy, 5.4, bc);
    seg(fx, fy, fx + Math.cos(g.s) * 6, fy - Math.sin(g.s) * 6, 4.4, bc);
  };
  drawArm(r2, true);
  drawLeg(g2, true);
  drawLeg(g1, false);
  // 躯干
  c.fillStyle = pal.tunic; c.beginPath();
  c.moveTo(nx + pX * 5, ny + pY * 5); c.lineTo(hx + pX * 6, hy + pY * 6);
  c.lineTo(hx + pX * 8 - dX * 10, hy + pY * 8 - dY * 10); c.lineTo(hx - pX * 8 - dX * 10, hy - pY * 8 - dY * 10);
  c.lineTo(hx - pX * 6, hy - pY * 6); c.lineTo(nx - pX * 5, ny - pY * 5); c.closePath(); c.fill();
  c.fillStyle = pal.tunicD; c.beginPath();
  c.moveTo(nx - pX * 5, ny - pY * 5); c.lineTo(hx - pX * 6, hy - pY * 6); c.lineTo(hx - pX * 8 - dX * 10, hy - pY * 8 - dY * 10);
  c.lineTo(hx - pX * 4 - dX * 10, hy - pY * 4 - dY * 10); c.lineTo(hx - pX * 2, hy - pY * 2); c.lineTo(nx - pX * 2, ny - pY * 2); c.closePath(); c.fill();
  if (pal.helm) { // 守卫胸甲
    c.fillStyle = shadeHex(pal.helm, .85); c.beginPath(); c.moveTo(nx + pX * 5, ny + pY * 5 - dY * -3); c.lineTo(hx + pX * 6 + dX * 5, hy + pY * 6 + dY * 5);
    c.lineTo(hx - pX * 5 + dX * 5, hy - pY * 5 + dY * 5); c.lineTo(nx - pX * 4, ny - pY * 4); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(nx + pX * 2 - 1, ny + 3, 2, 8);
  }
  seg(hx + pX * 6.5, hy + pY * 6.5, hx - pX * 6.5, hy - pY * 6.5, 4, pal.sash);
  // 头部
  seg(nx, ny, hdx, hdy, 4, pal.skin);
  c.fillStyle = pal.skin; c.beginPath(); c.arc(hdx, hdy, 6.3, 0, Math.PI * 2); c.fill();
  if (pal.helm) {
    c.fillStyle = pal.beard; c.beginPath(); c.arc(hdx + 1.5, hdy + 2.5, 4.6, 0.1, Math.PI - 0.3); c.fill();
    c.fillStyle = pal.helm; c.beginPath(); c.arc(hdx, hdy - 1, 7.3, Math.PI, 0); c.fill();
    c.fillRect(hdx - 8, hdy - 1.5, 16, 2.4); c.fillRect(hdx - 7.5, hdy - 1, 3, 7);
    c.beginPath(); c.moveTo(hdx - 2, hdy - 7.5); c.lineTo(hdx, hdy - 13); c.lineTo(hdx + 2, hdy - 7.5); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.arc(hdx + 2, hdy - 4, 2.5, Math.PI, Math.PI * 1.7); c.fill();
    c.fillStyle = pal.plume; c.beginPath(); c.moveTo(hdx, hdy - 12); c.quadraticCurveTo(hdx - 10, hdy - 15, hdx - 13, hdy - 6); c.quadraticCurveTo(hdx - 8, hdy - 10, hdx, hdy - 10); c.fill();
  } else {
    c.fillStyle = pal.hair; c.beginPath(); c.arc(hdx - 1, hdy - 1.2, 6.8, Math.PI * 0.82, Math.PI * 1.95); c.fill();
    c.beginPath(); c.arc(hdx - 6.5, hdy + 0.5, 2.6, 0, 7); c.fill();
    seg(hdx - 6.2, hdy - 3, hdx + 5.6, hdy - 4.2, 2.4, pal.scarf);
  }
  c.fillStyle = '#1a0f0a'; c.fillRect(hdx + 3, hdy - 1.6, 1.7, 1.7);
  // 前臂 + 武器
  const drawSword = (r) => {
    const a = r.f + (P.sw || 0), ux = Math.sin(a), uy = Math.cos(a), qx = -uy, qy = ux;
    seg(r.hx - ux * 5, r.hy - uy * 5, r.hx + ux * 2, r.hy + uy * 2, 3, '#3b2414');
    c.fillStyle = '#e0b04a'; c.beginPath(); c.arc(r.hx - ux * 5.5, r.hy - uy * 5.5, 1.8, 0, 7); c.fill();
    seg(r.hx + ux * 2 + qx * 4.5, r.hy + uy * 2 + qy * 4.5, r.hx + ux * 2 - qx * 4.5, r.hy + uy * 2 - qy * 4.5, 2.4, '#d9a93c');
    const shape = o.wshape || 'sword', bx = r.hx + ux * 3, by = r.hy + uy * 3;
    const Lb = shape === 'spear' ? 46 : shape === 'hammer' ? 30 : o.wbig ? 37 : 31;
    let tx = bx + ux * Lb + qx * 2.5, ty = by + uy * Lb + qy * 2.5;
    if (o.wglow) { c.save(); c.shadowColor = o.wglow; c.shadowBlur = 9; }
    if (shape === 'sword') {
      c.fillStyle = pal.blade || '#e3e9ef'; c.beginPath(); c.moveTo(bx + qx * 1.7, by + qy * 1.7);
      c.quadraticCurveTo(bx + ux * Lb * .62 + qx * 5.5, by + uy * Lb * .62 + qy * 5.5, tx, ty);
      c.quadraticCurveTo(bx + ux * Lb * .55 + qx * .4, by + uy * Lb * .55 + qy * .4, bx - qx * 1.4, by - qy * 1.4); c.closePath(); c.fill();
      if (o.wglow) c.restore();
      c.strokeStyle = 'rgba(80,90,100,0.8)'; c.lineWidth = 0.8; c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(bx + qx * 2, by + qy * 2); c.quadraticCurveTo(bx + ux * Lb * .6 + qx * 4.5, by + uy * Lb * .6 + qy * 4.5, tx, ty); c.stroke();
    } else {
      tx = bx + ux * Lb; ty = by + uy * Lb;
      seg(bx, by, tx, ty, shape === 'hammer' ? 3 : 2.2, '#6a4422'); // 长柄
      c.fillStyle = pal.blade;
      if (shape === 'spear') { // 矛头
        c.beginPath(); c.moveTo(tx + ux * 11, ty + uy * 11); c.lineTo(tx + qx * 3.5, ty + qy * 3.5); c.lineTo(tx - qx * 3.5, ty - qy * 3.5); c.closePath(); c.fill();
        tx += ux * 11; ty += uy * 11;
      } else if (shape === 'scythe') { // 镰刃
        c.beginPath(); c.moveTo(tx - qx * 1.5, ty - qy * 1.5);
        c.quadraticCurveTo(tx + qx * 12 + ux * 4, ty + qy * 12 + uy * 4, tx + qx * 17 - ux * 10, ty + qy * 17 - uy * 10);
        c.quadraticCurveTo(tx + qx * 9 - ux * 1, ty + qy * 9 - uy * 1, tx - ux * 4, ty - uy * 4); c.closePath(); c.fill();
        tx += qx * 14 - ux * 6; ty += qy * 14 - uy * 6;
      } else { // 锤头
        c.beginPath(); for (const [a, b] of [[-5, -8], [7, -8], [7, 8], [-5, 8]]) c.lineTo(tx + ux * a + qx * b, ty + uy * a + qy * b); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(40,30,20,0.8)'; c.lineWidth = 1; c.stroke();
      }
      if (o.wglow) c.restore();
    }
    if (o.trail) {
      c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(255,240,200,0.35)'; c.lineWidth = 5;
      c.beginPath(); c.arc(sx, sy, 38, -Math.PI * 0.5, Math.PI * 0.1); c.stroke(); c.globalCompositeOperation = 'source-over';
    }
    if (o.glint) {
      c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgba(255,255,220,${o.glint})`;
      c.beginPath(); c.moveTo(tx - 7, ty); c.lineTo(tx, ty - 1.2); c.lineTo(tx + 7, ty); c.lineTo(tx, ty + 1.2); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(tx, ty - 7); c.lineTo(tx + 1.2, ty); c.lineTo(tx, ty + 7); c.lineTo(tx - 1.2, ty); c.closePath(); c.fill();
      c.globalCompositeOperation = 'source-over';
    }
  };
  if (o.sword) drawSword(r1);
  drawArm(r1, false);
  c.restore();
  return { x: x + face * sc * hdx, y: y + sc * hdy };
}

// 飘动的围巾（Verlet 绳）
function makeScarf() { return { pts: [] }; }
function updateScarf(sf, anchor, face, vx, dt, time) {
  if (!anchor) return;
  const n = 8, ax = anchor.x - face * 5, ay = anchor.y - 2;
  if (!sf.pts.length) for (let i = 0; i < n; i++) sf.pts.push({ x: ax - face * i * 5, y: ay, px: ax - face * i * 5, py: ay });
  const P = sf.pts; P[0].x = ax; P[0].y = ay; P[0].px = ax; P[0].py = ay;
  const d2 = dt * dt;
  for (let i = 1; i < n; i++) {
    const p = P[i], vx2 = (p.x - p.px) * .92, vy2 = (p.y - p.py) * .92;
    p.px = p.x; p.py = p.y;
    p.x += vx2 + (-vx * 3 - face * 160 + Math.sin(time * 8 + i * .9) * 140) * d2;
    p.y += vy2 + (420 + Math.cos(time * 6 + i) * 120) * d2;
  }
  for (let it = 0; it < 3; it++) for (let i = 1; i < n; i++) {
    const a = P[i - 1], b = P[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, k = (d - 5) / d;
    b.x -= dx * k; b.y -= dy * k;
  }
}
function drawScarf(c, sf, col) {
  const P = sf.pts; if (P.length < 2) return;
  c.lineCap = 'round';
  for (let i = 1; i < P.length; i++) {
    c.strokeStyle = i % 2 ? col : shadeHex(col, .8); c.lineWidth = 4.2 - i * 0.35;
    c.beginPath(); c.moveTo(P[i - 1].x, P[i - 1].y); c.lineTo(P[i].x, P[i].y); c.stroke();
  }
}
