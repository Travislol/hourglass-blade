'use strict';
const game = { weapons:[0], weapon:0, mode:'title', level:0, timeLeft:3600, maxHp:3, time:0, introT:0, msg:'', msgT:0, shake:0, flash:0, completeT:0, titleSel:0, flashes:[], hintIdx:0, startTime:3600 };
let lvl = null, player = null;
const cam = { x: 0 };

// ---------- 关卡解析 ----------
function parseLevel(i) {
  const def = LEVEL_DEFS[i], rows = buildLevelGrid(def), W = def.w;
  const L = { i, def, name:def.name, theme:def.theme, w:W, t:new Uint8Array(W * ROWS), loose:{}, looseList:[], gateAt:{}, gates:[], plates:[],
    spikes:[], pends:[], potions:[], torches:[], guards:[], rubble:[], exit:null, start:{ x:60, y:480 }, needPlate:false, plateDone:false, boss:null, objCol:{} };
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < W; c++) {
    const ch = rows[r][c], k = r * W + c, s = Math.round((r + 1) / 3);
    switch (ch) {
      case '#': L.t[k] = 1; break;
      case 'L': { const lo = { tc:c, tr:r, state:0, t:0, y:r * TS, vy:0 }; L.loose[k] = lo; L.looseList.push(lo); break; }
      case 'G': { const g = { tc:c, tr:r, open:0, timer:0, perm:false, snd:0 }; L.gates.push(g); L.gateAt[k] = g; L.gateAt[k - W] = g; L.objCol[c + ',' + s] = 1; break; }
      case 'P': case 'p': case 'O': L.plates.push({ tc:c, tr:r, perm:ch === 'p', exit:ch === 'O', down:false, lit:0, gate:null }); if (ch === 'O') L.needPlate = true; break;
      case '^': L.spikes.push({ tc:c, tr:r, ext:0, trig:false, hold:0 }); break;
      case 'C': L.pends.push({ tc:c, tr:r, ph:rand(0, BLADE_CYCLE), lastK:0 }); L.objCol[c + ',' + s] = 1; break;
      case 'H': case 'M': L.potions.push({ tc:c, tr:r, type:ch, taken:false }); break;
      case 'T': L.torches.push({ x:c * TS + 20, y:r * TS + 8, f:rand(0, 100) }); break;
      case 'E': L.exit = { tc:c, tr:r, open:0 }; L.objCol[c + ',' + s] = 1; L.objCol[(c - 1) + ',' + s] = 1; L.objCol[(c + 1) + ',' + s] = 1; break;
      case 'S': L.start = { x:c * TS + 20, y:(r + 1) * TS }; break;
      case 'g': case 'B': L.guards.push(makeGuard(c * TS + 20, (r + 1) * TS, ch === 'B', i)); break;
    }
  }
  for (const p of L.plates) {
    if (p.exit) continue;
    let best = null, bd = 1e9;
    for (const g of L.gates) { const d = Math.hypot(g.tc - p.tc, (g.tr - p.tr) * 1.5); if (d < bd) { bd = d; best = g; } }
    p.gate = best;
  }
  L.boss = L.guards.find(g => g.boss) || null;
  L.weapon = placeWeapon(L);
  L.static = buildStatic(L);
  return L;
}

function makeGuard(x, y, boss, li) {
  return { px:x, py:y, hw:11, h:58, face:-1, vx:0, vy:0, kb:0, ground:true, fallStart:y, boss,
    hp: boss ? 9 : Math.min(5, 2 + Math.floor(li / 3)), maxHp: boss ? 9 : Math.min(5, 2 + Math.floor(li / 3)),
    state:'idle', t:0, cool:1, engaged:false, dead:false, deadT:0, phase:0, walking:false,
    blockChance: boss ? 0.6 : Math.min(0.62, 0.12 + li * 0.05), windup: boss ? 0.3 : Math.max(0.28, 0.5 - li * 0.018),
    speed: boss ? 115 : 85, seen:false };
}

// ---------- 碰撞 ----------
function solidAt(c, r) {
  if (c < 0 || c >= lvl.w || r < 0) return true;
  if (r >= ROWS) return false;
  const k = r * lvl.w + c;
  if (lvl.t[k]) return true;
  const lo = lvl.loose[k]; if (lo && lo.state < 2) return true;
  const ga = lvl.gateAt[k]; if (ga && ga.open < 0.75) return true;
  return false;
}
function moveX(b, dx) {
  if (!dx) return false;
  const r0 = Math.floor((b.py - b.h) / TS), r1 = Math.floor((b.py - 0.01) / TS);
  let nx = b.px + dx, hit = false;
  if (dx > 0) { const c = Math.floor((nx + b.hw - 0.001) / TS); for (let r = r0; r <= r1; r++) if (solidAt(c, r)) { nx = c * TS - b.hw; hit = true; break; } }
  else { const c = Math.floor((nx - b.hw) / TS); for (let r = r0; r <= r1; r++) if (solidAt(c, r)) { nx = (c + 1) * TS + b.hw; hit = true; break; } }
  b.px = nx; return hit;
}
function moveY(b, dy) {
  if (!dy) return 0;
  const c0 = Math.floor((b.px - b.hw + 1) / TS), c1 = Math.floor((b.px + b.hw - 1) / TS);
  if (dy > 0) {
    const ny = b.py + dy, r = Math.floor(ny / TS);
    if (r * TS >= b.py - 0.01) for (let c = c0; c <= c1; c++) if (solidAt(c, r)) { b.py = r * TS; return 1; }
    b.py = ny; return 0;
  }
  const nt = b.py - b.h + dy, r = Math.floor(nt / TS);
  for (let c = c0; c <= c1; c++) if (solidAt(c, r)) { b.py = (r + 1) * TS + b.h; return -1; }
  b.py += dy; return 0;
}
function onGround(b) {
  const r = Math.round(b.py / TS);
  if (Math.abs(b.py - r * TS) > 0.6) return false;
  const c0 = Math.floor((b.px - b.hw + 0.5) / TS), c1 = Math.floor((b.px + b.hw - 0.5) / TS);
  for (let c = c0; c <= c1; c++) if (solidAt(c, r)) { b.py = r * TS; return true; }
  return false;
}

// ---------- 玩家 ----------
function newPlayer(x, y) {
  return { px:x, py:y, hw:11, h:58, vx:0, vy:0, face:1, state:'ground', act:null, actT:0, actDur:0, t:0, hp:game.maxHp, inv:0,
    fallStart:y, leap:false, hang:null, tw:null, phase:0, hitDone:false, deadT:0, cause:'', crouch:false, combat:false, hangT:0, scarf:makeScarf(), head:null };
}
function showMsg(m, d) { game.msg = touchText(m); game.msgT = d || 2.5; }

function findLedgeUp() {
  const p = player, fr = Math.round(p.py / TS), pc = Math.floor(p.px / TS);
  // 优先面朝方向（可向前挪动更远），其次才考虑身后的边缘
  for (const d of [p.face, -p.face]) for (let tr = fr - 3; tr <= fr - 2; tr++) {
    const top = tr * TS; if (top < p.py - 130 || top > p.py - 70) continue;
    const reach = d === p.face ? 64 : 30;
    for (const tc of [pc, pc + d, pc + 2 * d, pc - d]) {
      const edgeX = d > 0 ? tc * TS : (tc + 1) * TS, front = p.px + d * 11, dist = d > 0 ? edgeX - front : front - edgeX;
      if (dist < -30 || dist > reach) continue;
      if (!solidAt(tc, tr) || solidAt(tc, tr - 1)) continue;
      const bc = tc - d; let ok = true;
      for (let r = tr; r < fr; r++) if (solidAt(bc, r)) ok = false;
      if (ok) return { tc, tr, d, edgeX, top };
    }
  }
  return null;
}
function findEdgeDown() {
  const p = player, fr = Math.round(p.py / TS), pc = Math.floor(p.px / TS);
  for (const d of [p.face, -p.face]) for (const sc of [pc, pc - d, pc + d]) {
    const edgeX = d > 0 ? (sc + 1) * TS : sc * TS;
    if (Math.abs(p.px - edgeX) > 28) continue;
    if (!solidAt(sc, fr) || solidAt(sc, fr - 1)) continue;
    const oc = sc + d;
    if (solidAt(oc, fr) || solidAt(oc, fr + 1) || solidAt(oc, fr - 1)) continue;
    return { tc:sc, tr:fr, d:-d, edgeX, top:fr * TS };
  }
  return null;
}
function tryGrab() {
  const p = player, d = p.face, front = p.px + d * 11, hands = p.py - 66;
  const tc = d > 0 ? Math.floor((front + 24) / TS) : Math.floor((front - 24) / TS);
  for (const tr of [Math.floor(hands / TS), Math.floor(hands / TS) + 1]) {
    const top = tr * TS;
    if (hands < top - 8 || hands > top + 28) continue;
    if (!solidAt(tc, tr) || solidAt(tc, tr - 1)) continue;
    const edgeX = d > 0 ? tc * TS : (tc + 1) * TS, dist = d > 0 ? edgeX - front : front - edgeX;
    if (dist < -3 || dist > 22) continue;
    if (solidAt(tc - d, tr) || solidAt(tc - d, tr + 1)) continue;
    setHang({ tc, tr, d, edgeX, top });
    SFX.play('land'); return true;
  }
  return false;
}
function setHang(h) {
  const p = player; p.state = 'hang'; p.hang = h; p.face = h.d; p.px = h.edgeX - h.d * 11; p.py = h.top + 66; p.vx = p.vy = 0; p.hangT = 0; p.leap = false;
  triggerLoose(h.tc, h.tr);
}
function startTween(state, dur, x1, y1) { const p = player; p.state = state; p.tw = { t:0, dur, x0:p.px, y0:p.py, x1, y1 }; p.vx = p.vy = 0; }
function dropFromHang() { const p = player; p.state = 'air'; p.vy = 0; p.vx = 0; p.leap = false; p.fallStart = p.py; p.hang = null; p.noGrab = 0.3; }
function doLeap() { const p = player; p.state = 'air'; p.leap = true; p.vy = -160; p.vx = p.face * (Math.abs(p.vx) > 140 ? 285 : 210); p.fallStart = p.py; SFX.play('jump'); }

function land() {
  const p = player, dist = p.py - p.fallStart, wasLeap = p.leap;
  p.state = 'ground'; p.vy = 0; p.leap = false;
  if (dist > 250) { killPlayer('fall'); return; }
  if (dist > 140) {
    SFX.play('land'); game.shake = 0.4; hurtPlayer(1, 0, true);
    if (p.state !== 'dead') { p.act = 'land'; p.actT = 0; p.actDur = 0.7; p.vx = 0; }
  } else if (!wasLeap && dist > 30) { p.act = 'land'; p.actT = 0; p.actDur = 0.16; p.vx *= 0.3; SFX.play('land'); }
  else SFX.play('step');
  dust(p.px, p.py, dist > 60 ? 8 : 4);
  checkLooseUnder(p);
}
function hurtPlayer(n, kdir, fromFall) {
  const p = player; if (p.state === 'dead' || (p.inv > 0 && !fromFall)) return;
  p.hp -= n; p.inv = 0.7; game.flash = 0.35; SFX.play('hurt');
  if (p.hp <= 0) { p.hp = 0; killPlayer(fromFall ? 'fall' : 'slain'); return; }
  if (p.state === 'ground' && !fromFall) { p.act = 'hurt'; p.actT = 0; p.actDur = 0.35; p.vx = kdir * 170; }
}
function killPlayer(cause) {
  const p = player; if (p.state === 'dead') return;
  p.state = 'dead'; p.deadT = 0; p.cause = cause; p.hp = 0; p.act = null; p.vx = 0;
  SFX.play('die'); game.shake = 0.6; game.flash = 0.5;
}
function nearestFoe() {
  let best = null, bd = 1e9;
  for (const g of lvl.guards) {
    if (g.dead || !g.engaged || !g.ground) continue;
    const dx = Math.abs(g.px - player.px);
    if (Math.abs(g.py - player.py) < 6 && dx < 170 && dx < bd) { bd = dx; best = g; }
  }
  return best;
}
function startAttack() {
  const p = player, W = curWeapon(); p.act = 'attack'; p.actT = 0; p.actDur = W.dur || 0.46; p.hitAt = W.hitAt || 0.2; p.hitDone = false; p.vx = p.face * 40; SFX.play('swing');
  for (const g of lvl.guards) if (!g.dead && g.engaged && !(g.frozen > 0) && Math.abs(g.px - p.px) < 130 + (W.reach ? W.reach - 74 : 0) && g.state === 'idle' && Math.random() < g.blockChance) { g.state = 'block'; g.t = 0; }
}
function playerStrike() {
  const p = player, W = curWeapon(), reach = W.reach || 74;
  for (const g of lvl.guards) {
    if (g.dead) continue;
    const dx = g.px - p.px;
    if (Math.sign(dx) !== p.face || Math.abs(dx) > reach || Math.abs(g.py - p.py) > 12) continue;
    const hx = Math.abs(dx) > 60 ? g.px - p.face * 16 : p.px + p.face * 44, hy = p.py - 40;
    if (g.state === 'block' && !W.pierce) { SFX.play('clang'); sparks(hx, hy, 14); game.flashes.push({ x:hx, y:hy, t:0.15 }); p.vx = -p.face * 90; }
    else {
      if (g.state === 'block') { SFX.play('clang'); sparks(hx, hy, 20); } // 重锤砸穿格挡
      g.hp -= weaponHit(g, hx, hy); g.state = 'hurt'; g.t = 0; g.kb = p.face * (W.kb || 190); SFX.play('hit'); game.shake = Math.max(game.shake, 0.15);
      if (g.hp <= 0) killGuard(g);
    }
    if (!W.multi) return;
  }
}
function triggerLoose(c, r) { const lo = lvl.loose[r * lvl.w + c]; if (lo && lo.state === 0) { lo.state = 1; lo.t = 0; SFX.play('crumble'); } }
function checkLooseUnder(b) {
  const r = Math.round(b.py / TS), c0 = Math.floor((b.px - b.hw + 0.5) / TS), c1 = Math.floor((b.px + b.hw - 0.5) / TS);
  for (let c = c0; c <= c1; c++) triggerLoose(c, r);
}
function atExit() {
  const e = lvl.exit, p = player;
  return e && Math.abs(p.px - (e.tc * TS + 20)) < 24 && Math.abs(p.py - (e.tr + 1) * TS) < 2;
}
function exitReady() { return (!lvl.needPlate || lvl.plateDone) && (!lvl.boss || lvl.boss.dead); }

// 玩家与活着的守卫之间有身体碰撞：不能穿过对方，跳跃撞上会被挡下
const BODY_GAP = 28;
function updatePlayer(dt) {
  const p = player, px0 = p.px;
  updatePlayerInner(dt);
  if (p.state !== 'ground' && p.state !== 'air') return;
  for (const g of lvl.guards) {
    if (g.dead || Math.abs(g.py - p.py) > 30) continue;
    const dx = p.px - g.px;
    if (Math.abs(dx) >= BODY_GAP) continue;
    let side = Math.sign(px0 - g.px) || Math.sign(dx) || -g.face;
    moveX(p, g.px + side * BODY_GAP - p.px);
    if (Math.abs(p.px - g.px) < BODY_GAP - 1) { // 背后是墙：把守卫推开
      side = Math.sign(p.px - g.px) || side; moveX(g, p.px - side * BODY_GAP - g.px);
    }
    if (p.state === 'air') { p.vx = 0; p.leap = false; }
    else if (Math.sign(p.vx) === -side) p.vx = 0;
  }
}
function updatePlayerInner(dt) {
  const p = player; p.t += dt; if (p.inv > 0) p.inv -= dt; if (p.noGrab > 0) p.noGrab -= dt;
  const inX = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  const upP = pressed.up || pressed.jump;
  if (p.state === 'dead') {
    p.deadT += dt;
    if (!onGround(p)) { p.vy = Math.min(p.vy + 1800 * dt, 950); if (moveY(p, p.vy * dt) === 1) p.vy = 0; }
    return;
  }
  if (p.state === 'exit') { p.t += 0; p.px = lerp(p.px, lvl.exit.tc * TS + 20, dt * 4); return; }
  if (p.state === 'ground') {
    const foe = nearestFoe(); p.combat = !!foe;
    if (p.act) {
      p.actT += dt;
      if (p.act === 'attack' && !p.hitDone && p.actT >= (p.hitAt || 0.2)) { p.hitDone = true; playerStrike(); }
      p.vx *= Math.pow(0.002, dt);
      if (p.actT >= p.actDur) p.act = null;
    } else {
      p.crouch = false;
      if (foe) p.face = foe.px > p.px ? 1 : -1;
      if (pressed.atk) startAttack();
      else if (pressed.blk) { p.act = 'block'; p.actT = 0; p.actDur = 0.4; p.vx = 0; SFX.play('swish'); }
      else if (upP) {
        if (atExit()) {
          if (exitReady() && lvl.exit.open > 0.85) { p.state = 'exit'; p.t = 0; p.vx = 0; SFX.play('door'); game.mode = 'complete'; game.completeT = 0; return; }
          SFX.play('locked'); showMsg(lvl.boss && !lvl.boss.dead ? '击败' + BOSS_NAME + '，大门才会开启' : '大门紧闭——某处的机关可以开启它');
        } else {
          const lg = findLedgeUp();
          if (lg) { p.face = lg.d; p.hang = lg; startTween('leapup', 0.32, lg.edgeX - lg.d * 11, lg.top + 66); SFX.play('jump'); }
          else if (inX !== 0 || Math.abs(p.vx) > 140) { if (inX) p.face = inX; doLeap(); }
          else { p.state = 'air'; p.vy = -280; p.leap = false; p.fallStart = p.py; SFX.play('jump'); }
        }
      } else if (keys.down) {
        if (pressed.down) { const e = findEdgeDown(); if (e) { p.face = e.d; p.hang = e; startTween('climbdown', 0.42, e.edgeX - e.d * 11, e.top + 66); } }
        if (p.state === 'ground') { p.crouch = true; p.vx *= Math.pow(0.0005, dt); }
      } else {
        const sp = foe ? 100 : (keys.walk ? 85 : 235);
        if (inX !== 0 && !foe) p.face = inX;
        p.vx += (inX * sp - p.vx) * Math.min(1, dt * (inX ? 10 : 14));
      }
    }
    if (p.state === 'ground') {
      if (moveX(p, p.vx * dt)) p.vx = 0;
      if (Math.abs(p.vx) > 30) { const ph0 = p.phase; p.phase += dt * Math.max(6, Math.abs(p.vx) / 235 * 11); if (Math.floor(ph0 / Math.PI) !== Math.floor(p.phase / Math.PI)) { SFX.play('step'); if (Math.abs(p.vx) > 150) dust(p.px, p.py, 1); } }
      if (!onGround(p)) { p.state = 'air'; p.vy = 0; p.leap = false; p.fallStart = p.py; p.act = null; p.vx *= 0.55; }
      else checkLooseUnder(p);
    }
  } else if (p.state === 'air') {
    const g = (p.leap && p.vy < 120) ? 650 : 1800;
    p.vy = Math.min(p.vy + g * dt, 950);
    if (!p.leap && inX) p.vx += (inX * 110 - p.vx) * Math.min(1, dt * 3);
    if (moveX(p, p.vx * dt)) { p.vx = 0; p.leap = false; }
    const r = moveY(p, p.vy * dt);
    if (r === 1) land();
    else if (r === -1) p.vy = Math.max(p.vy, 0);
    else if (p.vy > 0 && !keys.down && !(p.noGrab > 0)) tryGrab();
    if (p.state === 'air' && p.py > ROWS * TS + 80) killPlayer('fall');
  } else if (p.state === 'hang') {
    const h = p.hang; p.hangT += dt;
    if (!solidAt(h.tc, h.tr)) dropFromHang();
    else if (upP || (keys.up && p.hangT > 0.25)) {
      if (!solidAt(h.tc, h.tr - 1) && !solidAt(h.tc, h.tr - 2)) startTween('climb', 0.62, h.edgeX + h.d * 14, h.top);
    } else if (pressed.down) dropFromHang();
  } else if (p.state === 'leapup' || p.state === 'climb' || p.state === 'climbdown') {
    const tw = p.tw; tw.t += dt; const k = clamp(tw.t / tw.dur, 0, 1);
    if (p.state === 'leapup') { p.px = lerp(tw.x0, tw.x1, Math.min(1, k * 1.6)); p.py = lerp(tw.y0, tw.y1, k) - Math.sin(k * Math.PI) * 10; }
    else if (p.state === 'climb') {
      const h = p.hang;
      if (k < 0.5) { const q = k / 0.5; p.px = lerp(tw.x0, h.edgeX + h.d * 4, q); p.py = lerp(tw.y0, h.top + 16, q); }
      else { const q = (k - 0.5) / 0.5; p.px = lerp(h.edgeX + h.d * 4, tw.x1, q); p.py = lerp(h.top + 16, tw.y1, q); }
    } else { p.px = lerp(tw.x0, tw.x1, Math.min(1, k * 1.4)); p.py = lerp(tw.y0, tw.y1, Math.max(0, (k - 0.3) / 0.7)); }
    if (k >= 1) {
      if (p.state === 'climb') { p.state = 'ground'; p.py = tw.y1; p.act = null; p.vx = 0; p.hang = null; checkLooseUnder(p); }
      else { setHang(p.hang); }
    }
  }
}

// ---------- 守卫 ----------
function los(g, p) {
  const r = Math.floor((g.py - 30) / TS), a = Math.floor(Math.min(g.px, p.px) / TS), b = Math.floor(Math.max(g.px, p.px) / TS);
  for (let c = a; c <= b; c++) if (solidAt(c, r)) return false;
  return true;
}
function safeStep(g, dir) {
  const col = Math.floor((g.px + dir * (g.hw + 6)) / TS), fr = Math.round(g.py / TS);
  if (!solidAt(col, fr) || solidAt(col, fr - 1)) return false;
  for (const s of lvl.spikes) if (s.tc === col && s.tr === fr - 1) return false;
  for (const pd of lvl.pends) if (pd.tc === col && pd.tr === fr - 1) return false;
  return true;
}
function killGuard(g) {
  if (g.dead) return;
  g.dead = true; g.state = 'dead'; g.deadT = 0; g.hp = 0; SFX.play('enemyDie');
  if (g.boss) { showMsg(BOSS_NAME + '倒下了——大门已开启', 3.5); game.shake = 0.5; }
}
function guardStrike(g) {
  const p = player; if (p.state === 'dead') return;
  const dx = p.px - g.px;
  if ((Math.sign(dx) === g.face || dx === 0) && Math.abs(dx) < 74 && Math.abs(p.py - g.py) < 12 && p.state === 'ground') {
    if (p.act === 'block') {
      const hx = g.px + g.face * 40, hy = g.py - 42;
      SFX.play('clang'); sparks(hx, hy, 18); game.flashes.push({ x:hx, y:hy, t:0.2 });
      g.state = 'stagger'; g.t = 0; g.kb = -g.face * 130;
    } else hurtPlayer(1, g.face);
  } else SFX.play('swing');
}
function updateGuard(g, dt) {
  g.t += dt;
  if (!g.ground) {
    g.vy = Math.min(g.vy + 1800 * dt, 950); moveX(g, g.vx * dt);
    if (moveY(g, g.vy * dt) === 1) { g.ground = true; g.vy = 0; g.vx = 0; if (g.py - g.fallStart > 130 && !g.dead) killGuard(g); dust(g.px, g.py, 5); }
    if (g.py > ROWS * TS + 100) { g.gone = true; killGuard(g); }
    return;
  }
  if (g.dead) { g.deadT += dt; g.kb *= Math.pow(0.01, dt); moveX(g, g.kb * dt); if (!onGround(g)) { g.ground = false; g.fallStart = g.py; } return; }
  for (const s of lvl.spikes) if ((s.tr + 1) * TS === Math.round(g.py) && Math.abs(s.tc * TS + 20 - g.px) < 16) { s.ext = 1; s.trig = true; killGuard(g); return; }
  if (guardStatus(g, dt)) return;
  const p = player, dx = p.px - g.px, dy = p.py - g.py, alive = p.state !== 'dead';
  if (alive && Math.abs(dy) < 6 && p.state === 'ground' && Math.abs(dx) < 320 && los(g, p)) {
    if (!g.engaged && g.boss && !g.seen) showMsg(BOSS_NAME + '挡住了去路', 3);
    g.engaged = true; g.seen = true;
  } else if (!alive || Math.abs(dx) > 440 || Math.abs(dy) > 60) g.engaged = false;
  g.cool -= dt;
  let mv = 0;
  switch (g.state) {
    case 'idle':
      if (g.engaged && alive) {
        g.face = dx >= 0 ? 1 : -1; const d = Math.abs(dx);
        if (Math.abs(dy) < 6) {
          if (d > 60) mv = g.face; else if (d < 40) mv = -g.face;
          if (d < 72 && g.cool <= 0 && p.state === 'ground') { g.state = 'windup'; g.t = 0; mv = 0; }
        }
      } else if (Math.random() < dt * 0.2) g.face *= -1;
      break;
    case 'windup': if (g.t >= g.windup) { g.state = 'strike'; g.t = 0; guardStrike(g); } break;
    case 'strike': if (g.t >= 0.16) { g.state = 'recover'; g.t = 0; } break;
    case 'recover': if (g.t >= 0.32) { g.state = 'idle'; g.t = 0; g.cool = rand(0.45, g.boss ? 0.9 : 1.4); } break;
    case 'block': if (g.t >= 0.42) { g.state = 'idle'; g.t = 0; g.cool = Math.min(g.cool, 0.25); } break;
    case 'hurt': if (g.t >= 0.38) { g.state = 'idle'; g.t = 0; g.cool = 0.35; } break;
    case 'stagger': if (g.t >= 0.75) { g.state = 'idle'; g.t = 0; } break;
  }
  // 被陷阱/断崖隔开时，退后两格给玩家留出落脚处，而不是堵在陷阱边上
  if (g.state === 'idle' && g.engaged && mv === g.face && !safeStep(g, mv) && Math.abs(dx) < 150 && Math.abs(dy) < 6) mv = -g.face;
  let vx = 0;
  if (mv && safeStep(g, mv)) vx = mv * g.speed * (mv === g.face ? 1 : 0.7);
  g.walking = vx !== 0; if (g.walking) g.phase += dt * 8;
  g.kb *= Math.pow(0.004, dt); if (Math.abs(g.kb) < 5) g.kb = 0;
  moveX(g, (vx + g.kb) * dt);
  if (!onGround(g)) { g.ground = false; g.fallStart = g.py; g.vy = 0; g.vx = g.kb * 0.5; g.state = 'idle'; }
}

// ---------- 世界 ----------
function boxCircle(p, cx, cy, r) {
  const nx = clamp(cx, p.px - p.hw, p.px + p.hw), ny = clamp(cy, p.py - p.h, p.py);
  return (nx - cx) ** 2 + (ny - cy) ** 2 < r * r;
}
function updateWorld(dt, control) {
  const L = lvl, p = player;
  if (control) updatePlayer(dt);
  for (const g of L.guards) updateGuard(g, dt);
  const alive = p.state !== 'dead' && p.state !== 'exit';
  // 尖刺
  for (const s of L.spikes) {
    const sx = s.tc * TS, by = (s.tr + 1) * TS;
    const near = alive && Math.abs(sx + 20 - p.px) < 80 && p.py > by - 70 && p.py <= by + 2;
    if (near && !s.trig) SFX.play('spike');
    if (near) s.trig = true; else if (s.trig) { s.hold += dt; if (s.hold > 1.2) { s.trig = false; s.hold = 0; } }
    s.ext = s.trig ? Math.min(1, s.ext + dt * 9) : Math.max(0, s.ext - dt * 1.5);
    // 以重心判定：脚尖擦到刺尖边缘不算踩上
    if (alive && s.ext > 0.5 && p.px > sx + 6 && p.px < sx + 34 && p.py >= by - 4 && p.py <= by + 1 && (p.state === 'ground' || (p.state === 'air' && p.vy >= 0))) {
      killPlayer('spike'); p.py = by; sparks(p.px, by - 10, 6, '#ff4040');
    }
  }
  // 落刃
  for (const pd of L.pends) {
    const B = bladeInfo(pd, game.time);
    // 落下前从槽口簌簌落沙，提醒节奏
    if (B.k === 0 && B.untilSlam < BLADE_WARN && Math.random() < dt * 25) addP({ x:B.x + rand(-8, 8), y:B.top + 5, vx:rand(-8, 8), vy:rand(20, 60), g:500, life:rand(0.25, 0.45), size:rand(1.2, 2.2), color:'#d8b878' });
    if (B.k > 0 && pd.lastK === 0 && Math.abs(B.x - p.px) < 500) { SFX.play('swish'); }
    if (B.k === 1 && pd.lastK < 1 && Math.abs(B.x - p.px) < 500) { SFX.play('land'); sparks(B.x, B.bottom, 5, '#ffd8a0'); }
    pd.lastK = B.k;
    if (alive && p.inv <= 0 && B.k > 0.3 && p.px + p.hw > B.x - 6 && p.px - p.hw < B.x + 6 && p.py - p.h < B.bottom && p.py > B.top) {
      const kd = p.vx !== 0 ? -Math.sign(p.vx) : -p.face; hurtPlayer(2, kd); sparks(B.x, p.py - 35, 12, '#ff5040');
      if (p.state === 'hang') dropFromHang();
      if (p.state !== 'dead') p.px = B.x + kd * (6 + p.hw + 1);
    }
    // 落刃同样会伤到守卫——可以引诱敌人走到刀下
    if (B.k > 0.3) for (const g of L.guards) {
      if (g.dead || (g.bladeInv || 0) > game.time) continue;
      if (g.px + g.hw > B.x - 6 && g.px - g.hw < B.x + 6 && g.py - g.h < B.bottom && g.py > B.top) {
        g.bladeInv = game.time + 0.8; g.hp -= 2; sparks(B.x, g.py - 35, 12, '#ff5040'); SFX.play('hit');
        const kd = g.px >= B.x ? 1 : -1; g.px = B.x + kd * (6 + g.hw + 1); g.kb = kd * 120;
        if (g.hp <= 0) killGuard(g); else { g.state = 'hurt'; g.t = 0; }
      }
    }
  }
  // 松动地板
  for (const lo of L.looseList) {
    // 没踩时底下也会偶尔掉一点灰
    if (lo.state === 0 && Math.random() < dt * 1.2 && Math.abs(lo.tc * TS - p.px) < VW) addP({ x:lo.tc * TS + rand(4, 36), y:lo.tr * TS + TS, vy:20, g:300, life:0.7, size:1.6, color:'rgba(170,155,130,0.7)' });
    if (lo.state === 1) { lo.t += dt; if (Math.random() < dt * 20) addP({ x:lo.tc * TS + rand(4, 36), y:lo.tr * TS + TS, vy:40, g:400, life:0.6, size:2, color:'rgba(150,140,120,0.8)' }); if (lo.t > 0.5) { lo.state = 2; lo.vy = 0; } }
    else if (lo.state === 2) {
      lo.vy = Math.min(lo.vy + 1800 * dt, 900); lo.y += lo.vy * dt;
      const rb = Math.floor((lo.y + TS) / TS);
      if (alive && p.px + p.hw > lo.tc * TS && p.px - p.hw < lo.tc * TS + TS && p.py > lo.y + 10 && p.py - p.h < lo.y + TS) { hurtPlayer(1, 0); }
      if (rb >= ROWS + 2) lo.state = 3;
      else if (solidAt(lo.tc, rb)) {
        lo.y = rb * TS - TS; lo.state = 3; L.rubble.push({ x:lo.tc * TS, y:rb * TS }); SFX.play('shatter'); game.shake = Math.max(game.shake, 0.25);
        for (let i = 0; i < 14; i++) addP({ x:lo.tc * TS + rand(0, 40), y:rb * TS - rand(0, 10), vx:rand(-120, 120), vy:rand(-220, -40), g:900, life:rand(0.4, 0.9), size:rand(2, 4), color:rgb(THEMES[L.theme].stone, rand(-20, 10)) });
        dust(lo.tc * TS + 20, rb * TS, 6);
        triggerLoose(lo.tc, rb);
      }
    }
  }
  // 压板与闸门
  for (const pl of L.plates) {
    const on = (b) => b.ground !== false && Math.abs(b.py - (pl.tr + 1) * TS) < 1 && Math.abs(b.px - (pl.tc * TS + 20)) < 18;
    const down = (alive && p.state === 'ground' && on(p)) || L.guards.some(g => !g.dead && g.ground && on(g));
    if (down && !pl.down) {
      SFX.play('plate');
      if (pl.exit) { if (!L.plateDone) { L.plateDone = true; showMsg('远处传来大门开启的轰鸣'); } }
      else if (pl.gate) { if (pl.gate.open < 0.1) showMsg('机关转动，闸门正在升起', 2); pl.gate.timer = 15; if (pl.perm) pl.gate.perm = true; }
    }
    if (down && pl.gate) pl.gate.timer = 15;
    pl.down = down; pl.lit = pl.exit ? (L.plateDone ? 1 : 0) : (pl.gate && pl.gate.timer > 0 ? 1 : 0);
  }
  for (const g of L.gates) {
    const want = g.perm || g.timer > 0; if (g.timer > 0) g.timer -= dt;
    const prev = g.open;
    g.open = want ? Math.min(1, g.open + dt * 1.4) : Math.max(0, g.open - dt * 0.2);
    if (g.open !== prev) { g.snd -= dt; if (g.snd <= 0 && Math.abs(g.tc * TS - p.px) < 600) { SFX.play('gate'); g.snd = 0.3; } }
    if (g.open < 0.75) { // 推出闸门格
      const gx = g.tc * TS;
      for (const b of [p, ...L.guards]) if (b.px + b.hw > gx && b.px - b.hw < gx + TS && b.py > (g.tr - 1) * TS && b.py - b.h < (g.tr + 1) * TS && b.state !== 'hang')
        b.px = b.px < gx + 20 ? gx - b.hw - 0.1 : gx + TS + b.hw + 0.1;
    }
  }
  updateWeapons(dt, control);
  // 药水
  for (const po of L.potions) {
    if (po.taken || !alive) continue;
    const x = po.tc * TS + 20, y = (po.tr + 1) * TS;
    if (Math.abs(p.px - x) < 18 && Math.abs(p.py - y) < 20) {
      po.taken = true; SFX.play('potion');
      for (let i = 0; i < 16; i++) addP({ x:x + rand(-8, 8), y:y - rand(0, 30), vy:rand(-80, -20), life:rand(0.5, 1), size:rand(1.5, 3), color:po.type === 'M' ? '#7dffb0' : '#ff8a8a', add:true });
      if (po.type === 'M') { game.maxHp = Math.min(10, game.maxHp + 1); p.hp = game.maxHp; showMsg('生命上限 +1'); }
      else { p.hp = Math.min(game.maxHp, p.hp + 1); showMsg('生命恢复'); }
    }
  }
  // 出口
  if (L.exit) {
    const near = Math.abs(p.px - (L.exit.tc * TS + 20)) < 320 && Math.abs(p.py - (L.exit.tr + 1) * TS) < 100;
    const target = exitReady() && near ? 1 : 0;
    const prev = L.exit.open;
    L.exit.open = target ? Math.min(1, L.exit.open + dt * 0.8) : Math.max(0, L.exit.open - dt * 0.8);
    if (prev === 0 && L.exit.open > 0) SFX.play('door');
  }
  // 火把余烬
  for (const t of L.torches) if (Math.random() < dt * 3 && Math.abs(t.x - cam.x - VW / 2) < VW) addP({ x:t.x + rand(-3, 3), y:t.y - 8, vx:rand(-15, 15), vy:rand(-70, -30), life:rand(0.6, 1.4), size:1.6, color:'#ffb050', add:true });
  // 提示
  const hints = L.def.hints;
  if (hints && game.hintIdx < hints.length && p.px > hints[game.hintIdx][0] * TS) { showMsg(hints[game.hintIdx][1], 5); game.hintIdx++; }
  // 尖刺陷阱：每局每关第一次走近时提示一次
  const sw = game.spikeWarned || (game.spikeWarned = {});
  if (!sw[game.level] && p.state === 'ground' && game.msgT < 0.5) {
    for (const s of L.spikes) {
      const d = (s.tc * TS + 20 - p.px) * p.face;
      if (!s.trig && d > 100 && d < 380 && Math.abs((s.tr + 1) * TS - p.py) < 6) { sw[game.level] = true; showMsg('小心！前方地缝里藏着尖刺，走近就会弹出——远跳越过去', 4.5); break; }
    }
  }
  // 落刃：同样每局每关第一次走近时提示一次
  const bk = 'b' + game.level;
  if (!sw[bk] && p.state === 'ground' && game.msgT < 0.5) {
    for (const pd of L.pends) {
      const d = (pd.tc * TS + 20 - p.px) * p.face;
      if (d > 100 && d < 420 && Math.abs((pd.tr + 1) * TS - p.py) < 6) { sw[bk] = true; showMsg('小心头顶落刃！槽口变红、落沙就要砸下——等它升起再冲过去', 4.5); break; }
    }
  }
  // 松动地板：同样每局每关第一次走近时提示一次
  const lk = 'l' + game.level;
  if (!sw[lk] && p.state === 'ground' && game.msgT < 0.5) {
    for (const lo of L.looseList) {
      const d = (lo.tc * TS + 20 - p.px) * p.face;
      if (lo.state === 0 && d > 100 && d < 380 && Math.abs(lo.tr * TS - p.py) < 6) { sw[lk] = true; showMsg('注意脚下！裂开、掉灰的地板一踩就会塌——别停，快速跑过去', 4.5); break; }
    }
  }
  updateParticles(dt);
  for (let i = game.flashes.length - 1; i >= 0; i--) { game.flashes[i].t -= dt; if (game.flashes[i].t <= 0) game.flashes.splice(i, 1); }
  // 镜头
  const target = clamp(p.px - VW / 2 + p.face * 70, camLo(), camHi(L));
  cam.x += (target - cam.x) * Math.min(1, dt * 4);
  cam.x = clamp(cam.x, camLo(), camHi(L));
}
