'use strict';
// ---------- 存档 ----------
// 存档逻辑见 save.js
function loadLevel(i, quick) {
  game.level = i; lvl = parseLevel(i);
  player = newPlayer(lvl.start.x, lvl.start.y);
  player.hp = game.maxHp;
  particles.length = 0; bolts.length = 0; game.weaponToast = null; game.hintIdx = 0; game.flashes.length = 0; game.msgT = 0;
  cam.x = clamp(player.px - VW / 2, camLo(), camHi(lvl));
  game.mode = quick ? 'play' : 'intro'; game.introT = 0; game.fadeIn = 1;
}
function startGame() {
  game.maxHp = 3; game.timeLeft = 3600; game.startTime = 3600; game.spikeWarned = {};
  game.weapons = [0]; game.weapon = 0; game.vampHits = 0;
  loadLevel(0); autoSave();
}

// ---------- 姿态 ----------
function playerPose(p) {
  const o = { sword:false, air:false }; let P;
  const armed = p.combat || p.act === 'attack' || p.act === 'block';
  switch (p.state) {
    case 'ground':
      if (p.act === 'attack') {
        const k = p.actT / p.actDur; o.sword = true;
        P = k < .38 ? mixPose(POSE.guard, POSE.windup, k / .38) : k < .55 ? mixPose(POSE.windup, POSE.thrust, (k - .38) / .17) : mixPose(POSE.thrust, POSE.guard, (k - .55) / .45);
        o.trail = k > .38 && k < .62 ? 1 : 0;
      } else if (p.act === 'block') { P = mixPose(POSE.guard, POSE.block, p.actT / .08); o.sword = true; }
      else if (p.act === 'hurt') { P = POSE.hurt; o.sword = armed; }
      else if (p.act === 'land') { P = mixPose(POSE.crouch, POSE.stand, (p.actT / p.actDur - .3) / .7); }
      else if (p.crouch) P = POSE.crouch;
      else if (Math.abs(p.vx) > 20) {
        if (p.combat) { P = fightStep(p.phase); o.sword = true; }
        else { const fast = Math.abs(p.vx) > 150; P = runPose(p.phase, fast ? .85 : .42, fast ? .2 : .05); }
      } else if (p.combat) { P = Object.assign({}, POSE.guard, { bob:Math.sin(game.time * 3) * .6 }); o.sword = true; }
      else P = Object.assign({}, POSE.stand, { bob:Math.sin(game.time * 2) * .5, a1:.12 + Math.sin(game.time * 2) * .03 });
      break;
    case 'air': P = p.leap ? POSE.leap : (p.vy < 0 ? POSE.hop : POSE.fall); o.air = true; break;
    case 'hang': { const sw = Math.sin(p.hangT * 3) * Math.exp(-p.hangT * 1.5) * .3; P = Object.assign({}, POSE.hang, { l1:.08 + sw, l2:-.05 + sw }); o.air = true; break; }
    case 'leapup': P = mixPose(POSE.hop, POSE.hang, p.tw.t / p.tw.dur); o.air = true; break;
    case 'climb': { const k = p.tw.t / p.tw.dur; P = k < .5 ? mixPose(POSE.hang, POSE.pull, k / .5) : mixPose(POSE.pull, POSE.crouch, (k - .5) / .5); o.air = k < .55; break; }
    case 'climbdown': { const k = p.tw.t / p.tw.dur; P = k < .4 ? mixPose(POSE.stand, POSE.crouch, k / .4) : mixPose(POSE.pull, POSE.hang, (k - .4) / .6); o.air = k >= .4; break; }
    case 'dead': P = POSE.dead; o.air = true; o.rot = -1.5; break;
    case 'exit': P = runPose(game.time * 7, .35, .03); o.alpha = clamp(1 - game.completeT / 1, 0, 1); break;
    default: P = POSE.stand;
  }
  return [P, o];
}
function guardPose(g) {
  const o = { sword:true, air:!g.ground, time:game.time, scale:g.boss ? 1.12 : 1 }; let P;
  if (g.dead) { P = POSE.dead; o.rot = -1.5; o.air = true; o.alpha = g.gone ? 0 : 1; return [P, o]; }
  switch (g.state) {
    case 'windup': P = mixPose(POSE.guard, POSE.windup, g.t / g.windup); o.glint = g.t > g.windup - 0.18 ? 0.9 : 0; break;
    case 'strike': P = mixPose(POSE.windup, POSE.thrust, g.t / .08); o.trail = 1; break;
    case 'recover': P = mixPose(POSE.thrust, POSE.guard, g.t / .32); break;
    case 'block': P = mixPose(POSE.guard, POSE.block, g.t / .08); break;
    case 'hurt': case 'stagger': P = POSE.hurt; break;
    default:
      if (!g.ground) P = POSE.fall;
      else if (g.walking) P = fightStep(g.phase);
      else if (g.engaged) P = Object.assign({}, POSE.guard, { bob:Math.sin(game.time * 3 + g.px) * .6 });
      else { P = Object.assign({}, POSE.stand, { a1:.5, e1:.5, sw:-.6 }); }
  }
  return [P, o];
}

// ---------- 渲染 ----------
let vignette = null;
function makeVignette() {
  vignette = document.createElement('canvas'); vignette.width = VW; vignette.height = VH;
  const c = vignette.getContext('2d'), g = c.createRadialGradient(VW / 2, VH / 2, VH * 0.35, VW / 2, VH / 2, VW * 0.65);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.6)'); c.fillStyle = g; c.fillRect(0, 0, VW, VH);
}
function render() {
  ctx.setTransform(S, 0, 0, S, 0, 0);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW, VH);
  if (game.mode === 'title') { drawTitle(); return; }
  if (game.mode === 'gameover' || game.mode === 'win') { drawEnding(); return; }
  if (!lvl) return;
  const th = THEMES[lvl.theme];
  ctx.save();
  if (game.shake > 0) ctx.translate(rand(-1, 1) * game.shake * 9, rand(-1, 1) * game.shake * 9);
  const sx = Math.round(cam.x * RS);
  ctx.drawImage(lvl.static, sx + STATIC_PAD * TS * RS, 0, Math.round(VW * RS), Math.round(VH * RS), 0, 0, VW, VH);
  const cx = sx / RS;
  ctx.save(); ctx.translate(-cx, 0);
  const vis = (x) => x > cx - 120 && x < cx + VW + 120;
  for (const t of lvl.torches) if (vis(t.x)) drawTorchFlame(ctx, t, game.time);
  if (lvl.exit && vis(lvl.exit.tc * TS)) drawExit(ctx, lvl.exit, game.time, th);
  for (const pl of lvl.plates) if (vis(pl.tc * TS)) drawPlate(ctx, pl, game.time);
  for (const po of lvl.potions) if (vis(po.tc * TS)) drawPotion(ctx, po, game.time);
  if (lvl.weapon && vis(lvl.weapon.tc * TS)) drawWeaponPickup(ctx, lvl.weapon, game.time);
  for (const s of lvl.spikes) if (vis(s.tc * TS)) drawSpikes(ctx, s);
  for (const pd of lvl.pends) if (vis(pd.tc * TS)) drawBladeMark(ctx, pd, game.time);
  for (const r of lvl.rubble) if (vis(r.x)) drawRubble(ctx, r, th);
  for (const lo of lvl.looseList) if (vis(lo.tc * TS)) drawLooseTile(ctx, lo, th, game.time);
  for (const g of lvl.guards) {
    if (!vis(g.px) || g.gone) continue;
    const [P, o] = guardPose(g);
    if (g.dead && g.deadT > 3) o.alpha = Math.max(0.35, 1 - (g.deadT - 3) * 0.3);
    if (g.state === 'hurt' && g.t < 0.1) ctx.filter = 'brightness(2)';
    drawFigure(ctx, g.px, g.py - (g.dead ? 6 : 0), g.face, P, g.boss ? PAL_BOSS : PAL_GUARD, o);
    ctx.filter = 'none';
    if (g.engaged && !g.dead) {
      for (let i = 0; i < g.maxHp; i++) { const hx = g.px - (g.maxHp - 1) * 4.5 + i * 9, hy = g.py - (g.boss ? 82 : 76); diamond(ctx, hx, hy, 3.4, i < g.hp ? '#ff5a4a' : 'rgba(0,0,0,0.5)'); }
    }
  }
  // 玩家
  const p = player;
  if (p.state !== 'dead') updateScarf(p.scarf, p.head, p.face, p.vx, Math.min(game.dt || 0.016, 0.033), game.time);
  drawScarf(ctx, p.scarf, PAL_HERO.scarf);
  const [PP, po] = playerPose(p);
  if (p.inv > 0 && p.state !== 'dead' && Math.floor(p.inv * 20) % 2) po.alpha = 0.45;
  const Wc = curWeapon(); po.wshape = Wc.shape; po.wglow = Wc.glow; po.wbig = Wc.big;
  const head = drawFigure(ctx, p.px, p.py - (p.state === 'dead' ? 6 : 0), p.face, PP, Wc.pal, po);
  if (p.state !== 'dead') p.head = head;
  for (const g of lvl.gates) if (vis(g.tc * TS)) drawGate(ctx, g);
  for (const pd of lvl.pends) if (vis(pd.tc * TS)) drawBlade(ctx, pd, game.time);
  drawWeaponFx(ctx, game.time);
  drawParticles(ctx);
  ctx.restore();
  drawLighting(cx, th);
  // 名字画在光照之后，黑暗里也看得清
  ctx.save(); ctx.translate(-cx, 0);
  for (const g of lvl.guards) if (g.engaged && !g.dead && vis(g.px)) nameTag(g.boss ? BOSS_NAME : MINION_NAME, g.px, g.py - (g.boss ? 98 : 91), g.boss ? '#ff9a7a' : '#e8c8a0', g.boss ? 21 : 16);
  ctx.restore();
  ctx.restore();
  if (game.flash > 0) { ctx.fillStyle = `rgba(200,20,10,${game.flash * 0.5})`; ctx.fillRect(0, 0, VW, VH); }
  drawHUD();
  drawOverlays();
}
function drawLighting(cx, th) {
  const lc = lightCtx;
  lc.setTransform(1, 0, 0, 1, 0, 0); lc.globalCompositeOperation = 'source-over'; lc.clearRect(0, 0, light.width, light.height);
  lc.setTransform(S, 0, 0, S, 0, 0);
  lc.fillStyle = `rgba(4,3,12,${th.dark})`; lc.fillRect(0, 0, VW, VH);
  lc.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r, a) => { if (x < -r || x > VW + r) return; const g = lc.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.55, `rgba(0,0,0,${a * 0.55})`); g.addColorStop(1, 'rgba(0,0,0,0)'); lc.fillStyle = g; lc.fillRect(x - r, y - r, r * 2, r * 2); };
  for (const t of lvl.torches) hole(t.x - cx, t.y, 230 + Math.sin(game.time * 11 + t.f) * 8, 1);
  hole(player.px - cx, player.py - 30, 170, 0.7);
  if (lvl.exit && lvl.exit.open > 0) hole(lvl.exit.tc * TS + 20 - cx, (lvl.exit.tr + 1) * TS - 40, 200, lvl.exit.open);
  for (const s of lvl.spikes) hole(s.tc * TS + 20 - cx, (s.tr + 1) * TS - 6, 46, 0.4); // 尖刺处微光，黑暗中也能看到
  for (const lo of lvl.looseList) if (lo.state < 2) hole(lo.tc * TS + 20 - cx, lo.tr * TS + 10, 44, 0.3); // 松动地板微光
  for (const pd of lvl.pends) { const B = bladeInfo(pd, game.time); hole(B.x - cx, B.top + 40, 55, B.k === 0 && B.untilSlam < BLADE_WARN ? 0.7 : 0.4); } // 落刃处微光，预警时更亮
  for (const po of lvl.potions) if (!po.taken) hole(po.tc * TS + 20 - cx, (po.tr + 1) * TS - 8, 50, 0.6);
  for (const f of game.flashes) hole(f.x - cx, f.y, 120, f.t * 4);
  lc.globalCompositeOperation = 'source-over';
  ctx.drawImage(light, 0, 0, VW, VH);
  ctx.globalCompositeOperation = 'lighter';
  for (const t of lvl.torches) {
    const x = t.x - cx; if (x < -200 || x > VW + 200) continue;
    const g = ctx.createRadialGradient(x, t.y, 0, x, t.y, 170); g.addColorStop(0, rgb(th.light, 0, 0.16)); g.addColorStop(1, rgb(th.light, 0, 0));
    ctx.fillStyle = g; ctx.fillRect(x - 170, t.y - 170, 340, 340);
  }
  ctx.globalCompositeOperation = 'source-over';
  if (!vignette) makeVignette();
  ctx.drawImage(vignette, 0, 0);
}
function diamond(c, x, y, r, col) {
  c.fillStyle = col; c.beginPath(); c.moveTo(x, y - r * 1.3); c.lineTo(x + r, y); c.lineTo(x, y + r * 1.3); c.lineTo(x - r, y); c.closePath(); c.fill();
}
function fmtTime(t) { t = Math.max(0, Math.ceil(t)); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); }
function drawHUD() {
  const g = ctx.createLinearGradient(0, VH - 40, 0, VH); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.75)');
  ctx.fillStyle = g; ctx.fillRect(0, VH - 40, VW, 40);
  const low = player.hp <= 1 && player.state !== 'dead';
  // 触屏模式：左下被方向盘、右下被按键挡住，生命和计时挪到底部中间
  const T = TOUCH.on, hx0 = T ? Math.max(VW / 2 - 108 - (game.maxHp - 1) * 22, CAM_PAD.l + 20) : 24; // 触屏：心形别压到方向盘
  for (let i = 0; i < game.maxHp; i++) {
    const x = hx0 + i * 22, y = VH - 18, full = i < player.hp;
    const pulse = low && full ? 1 + Math.sin(game.time * 10) * 0.15 : 1;
    diamond(ctx, x, y + 1, 7 * pulse, 'rgba(0,0,0,0.6)');
    diamond(ctx, x, y, 6.5 * pulse, full ? '#d9282a' : 'rgba(90,30,30,0.6)');
    if (full) diamond(ctx, x - 1.5, y - 2.5, 2.2, 'rgba(255,200,190,0.8)');
  }
  ctx.textBaseline = 'middle';
  ctx.font = `600 15px ${FONT_SERIF}`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(240,220,180,0.75)';
  ctx.fillText(`第${CN_NUM[game.level]}关 · ${lvl.name}`, VW / 2, VH - 17);
  const tl = game.timeLeft, warn = tl < 300;
  ctx.textAlign = T ? 'left' : 'right'; ctx.font = `700 20px ${FONT_LATIN}`;
  ctx.fillStyle = warn ? `rgba(255,${120 + Math.sin(game.time * 6) * 60},90,1)` : '#f0d9a0';
  ctx.fillText(fmtTime(tl), T ? VW / 2 + 134 : VW - 22, VH - 17);
  // 沙漏图标
  const hx = T ? VW / 2 + 118 : VW - 96, hy = VH - 18; ctx.fillStyle = '#c99a45';
  ctx.fillRect(hx - 6, hy - 10, 12, 2); ctx.fillRect(hx - 6, hy + 8, 12, 2);
  ctx.strokeStyle = '#e8c98a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(hx - 5, hy - 8); ctx.lineTo(hx + 5, hy - 8); ctx.lineTo(hx, hy); ctx.lineTo(hx + 5, hy + 8); ctx.lineTo(hx - 5, hy + 8); ctx.lineTo(hx, hy); ctx.closePath(); ctx.stroke();
  const frac = tl / game.startTime;
  ctx.fillStyle = '#f2c86a'; ctx.beginPath(); ctx.moveTo(hx - 4 * frac, hy - 1 - 6 * frac); ctx.lineTo(hx + 4 * frac, hy - 1 - 6 * frac); ctx.lineTo(hx, hy); ctx.fill();
  ctx.beginPath(); ctx.moveTo(hx - 4, hy + 7); ctx.lineTo(hx + 4, hy + 7); ctx.lineTo(hx, hy + 7 - 6 * (1 - frac)); ctx.fill();
  drawWeaponHUD(ctx);
  if (game.msgT > 0) {
    const a = Math.min(1, game.msgT * 2);
    ctx.font = `600 17px ${FONT_SERIF}`; ctx.textAlign = 'center';
    const w = ctx.measureText(game.msg).width + 40;
    ctx.fillStyle = `rgba(10,6,4,${0.6 * a})`; ctx.fillRect(VW / 2 - w / 2, 22, w, 34);
    ctx.strokeStyle = `rgba(214,162,64,${0.6 * a})`; ctx.lineWidth = 1; ctx.strokeRect(VW / 2 - w / 2 + 0.5, 22.5, w - 1, 33);
    ctx.fillStyle = `rgba(246,228,190,${a})`; ctx.fillText(game.msg, VW / 2, 40);
  }
}
function centerText(t, y, size, col, font, a) {
  t = touchText(t);
  ctx.globalAlpha = a == null ? 1 : a; ctx.font = `${size}px ${font || FONT_SERIF}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(t, VW / 2 + 2, y + 2); ctx.fillStyle = col; ctx.fillText(t, VW / 2, y); ctx.globalAlpha = 1;
}
// 角色头顶的名字
function nameTag(txt, x, y, col, size) {
  ctx.save(); ctx.font = `700 ${size}px ${FONT_SERIF}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.strokeText(txt, x, y);
  ctx.fillStyle = col; ctx.fillText(txt, x, y); ctx.restore();
}
function drawOverlays() {
  if (game.fadeIn > 0) { ctx.fillStyle = `rgba(0,0,0,${game.fadeIn})`; ctx.fillRect(0, 0, VW, VH); }
  if (game.mode === 'intro') {
    const t = game.introT, a = t < 0.4 ? t / 0.4 : t > 1.9 ? Math.max(0, 1 - (t - 1.9) / 0.4) : 1;
    ctx.fillStyle = `rgba(0,0,0,${0.55 * a})`; ctx.fillRect(0, VH / 2 - 70, VW, 140);
    centerText(`第 ${CN_NUM[game.level]} 关`, VH / 2 - 22, `700 26`, '#d6a240', FONT_SERIF, a);
    centerText(lvl.name, VH / 2 + 22, `900 46`, '#f6e4be', FONT_SERIF, a);
    centerText(HERO_NAME + '，出发！', VH / 2 + 56, `700 16`, '#e6b552', FONT_SERIF, a);
  }
  const p = player;
  if (p && p.state === 'dead' && p.deadT > 0.8 && game.mode !== 'pause') {
    const a = Math.min(1, (p.deadT - 0.8) * 2);
    ctx.fillStyle = `rgba(20,0,0,${0.45 * a})`; ctx.fillRect(0, 0, VW, VH);
    const cause = { fall:'坠入了深渊', spike:'倒在了尖刺之上', slain:'倒在了刀锋之下' }[p.cause] || '倒下了';
    centerText('你' + cause, VH / 2 - 16, '900 40', '#f2c2a8', FONT_SERIF, a);
    centerText('按 Enter 重新挑战本关', VH / 2 + 30, '500 18', '#e8d6b0', FONT_SERIF, a * (0.6 + Math.sin(game.time * 4) * 0.4));
  }
  if (game.mode === 'pause') drawPauseMenu();
  if (game.mode === 'complete') { const a = clamp(game.completeT / 1.2, 0, 1); ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.fillRect(0, 0, VW, VH); if (a > 0.6) centerText('— 关卡完成 —', VH / 2, '700 30', '#d6a240', FONT_SERIF, (a - 0.6) / 0.4); }
}
function controlsHelp(y) {
  const lines = ['← →  移动（Shift 慢走）    ↑ / 空格  跳跃 · 攀爬 · 进门    ↓  蹲下 · 悬挂 · 松手', 'J / Z  攻击    K / X  格挡（在敌人出刀前格挡可震开对手）    Q  切换武器'];
  lines.forEach((l, i) => centerText(l, y + i * 24, '500 14', 'rgba(230,214,180,0.8)'));
}

// ---------- 标题画面 ----------
const STARS = Array.from({ length: 200 }, () => ({ x:Math.random() * 1400, y:Math.random() * VH * 0.6, s:Math.random() * 1.6 + 0.3, p:Math.random() * 6 }));
const SAND = Array.from({ length: 120 }, () => ({ x:Math.random() * 1400, y:rand(300, VH), v:rand(60, 200), s:rand(0.6, 2) }));
const titleScarf = makeScarf(); let titleHead = null;
function skyScene(t) {
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, '#07061a'); g.addColorStop(0.45, '#2b1745'); g.addColorStop(0.72, '#a2433a'); g.addColorStop(0.85, '#e7894a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  for (const s of STARS) { ctx.fillStyle = `rgba(255,250,230,${0.4 + 0.5 * Math.sin(t * 2 + s.p) ** 2})`; ctx.fillRect(s.x, s.y, s.s, s.s); }
  ctx.save(); ctx.translate((VW - 960) / 2, 0); // 月亮和远方城池居中
  const mg = ctx.createRadialGradient(720, 150, 20, 720, 150, 140); mg.addColorStop(0, 'rgba(255,230,180,0.35)'); mg.addColorStop(1, 'rgba(255,230,180,0)');
  ctx.fillStyle = mg; ctx.fillRect(560, 0, 320, 300);
  ctx.fillStyle = '#f8e6b8'; ctx.beginPath(); ctx.arc(720, 150, 46, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(200,170,120,0.25)'; ctx.beginPath(); ctx.arc(705, 140, 9, 0, 7); ctx.arc(735, 168, 6, 0, 7); ctx.fill();
  // 远方的高塔城
  ctx.fillStyle = '#2a1430';
  const base = 380;
  ctx.fillRect(430, base - 40, 380, 60);
  const dome = (x, w, h) => { ctx.beginPath(); ctx.moveTo(x - w, base - 40); ctx.quadraticCurveTo(x - w, base - 40 - h, x, base - 40 - h * 1.25); ctx.quadraticCurveTo(x + w, base - 40 - h, x + w, base - 40); ctx.fill(); };
  dome(540, 40, 50); dome(650, 28, 34); dome(740, 22, 30);
  const tower = (x, w, h) => { ctx.fillRect(x - w / 2, base - 40 - h, w, h); ctx.beginPath(); ctx.moveTo(x - w / 2 - 3, base - 40 - h); ctx.lineTo(x, base - 40 - h - 22); ctx.lineTo(x + w / 2 + 3, base - 40 - h); ctx.fill(); };
  tower(470, 10, 110); tower(600, 14, 190); tower(790, 10, 90);
  ctx.fillStyle = 'rgba(255,190,110,0.8)'; ctx.fillRect(598, base - 200, 4, 6); ctx.fillRect(538, base - 70, 4, 6);
  ctx.restore();
  // 沙丘
  const dune = (y, amp, col, sp, ph) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, VH); for (let x = 0; x <= VW; x += 16) ctx.lineTo(x, y + Math.sin(x * 0.006 + ph + t * sp) * amp + Math.sin(x * 0.017 + ph) * amp * 0.3); ctx.lineTo(VW, VH); ctx.fill(); };
  dune(395, 14, '#5a2a2e', 0.02, 1); dune(440, 20, '#7a3a2a', 0.03, 3); dune(500, 24, '#3a1a1c', 0.04, 5);
  for (const s of SAND) { s.x -= s.v * (game.dt || 0.016); if (s.x < -5) { s.x = VW + 5; s.y = rand(300, VH); } ctx.fillStyle = 'rgba(255,200,140,0.4)'; ctx.fillRect(s.x, s.y + Math.sin(t * 3 + s.v) * 3, s.s * 3, s.s * 0.6); }
}
function drawTitle() {
  const t = game.time;
  skyScene(t);
  // 主角剪影
  const hx = 220 + (VW - 960) / 2, hy = 498 + Math.sin(hx * 0.006 + 5 + t * 0.04) * 24 + Math.sin(hx * 0.017 + 5) * 7;
  updateScarf(titleScarf, titleHead, 1, 60, game.dt || 0.016, t);
  drawScarf(ctx, titleScarf, PAL_HERO.scarf);
  titleHead = drawFigure(ctx, hx, hy, 1, Object.assign({}, POSE.stand, { bob:Math.sin(t * 2) * .5, lean:.04 }), PAL_HERO, { scale:1.6 });
  if (menu.view !== 'main') { // 读取存档列表：只保留背景，不显示标题文字
    drawTitleMenu();
    if (menu.msgT > 0) centerText(menu.msg, VH - 40, '700 17', '#ffd98a');
    return;
  }
  // 标题
  const tg = ctx.createLinearGradient(0, 90, 0, 170); tg.addColorStop(0, '#fff2c6'); tg.addColorStop(0.5, '#e6b552'); tg.addColorStop(1, '#a8701e');
  ctx.font = `900 92px ${FONT_SERIF}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillText('沙漏之刃', VW / 2 + 4, 134);
  ctx.fillStyle = tg; ctx.fillText('沙漏之刃', VW / 2, 130);
  ctx.font = `700 20px ${FONT_LATIN}`; ctx.fillStyle = '#e7c98a';
  ctx.fillText('T H E   H O U R G L A S S   B L A D E', VW / 2, 192);
  centerText('沙暴将在一小时后吞没城市。' + HERO_NAME + '，击败' + BOSS_NAME + '，夺回被盗的沙漏之心！', 232, '500 16', 'rgba(246,228,190,0.85)');
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, VH - 64, VW, 64);
  controlsHelp(VH - 44);
  drawTitleMenu();
  if (menu.msgT > 0) centerText(menu.msg, VH - 90, '700 17', '#ffd98a');
}
function drawEnding() {
  skyScene(game.time);
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, VW, VH);
  if (game.mode === 'win') {
    centerText('沙漏之心已夺回', 170, '900 56', '#f6d98a');
    centerText(HERO_NAME + '击败了' + BOSS_NAME + '，时间重新流动，沙暴在城墙外平息。', 240, '500 20', '#f6e4be');
    centerText(`用时 ${fmtTime(game.startTime - game.timeLeft)}    剩余 ${fmtTime(game.timeLeft)}`, 300, '700 22', '#e6b552', FONT_LATIN);
  } else {
    centerText('沙暴吞没了城市', 190, '900 56', '#f2b8a0');
    centerText('沙漏流尽……' + HERO_NAME + '，下一次你会更快。', 260, '500 20', '#f6e4be');
  }
  centerText('按 Enter 返回标题', 380, '500 18', `rgba(240,220,180,${0.6 + Math.sin(game.time * 4) * 0.4})`);
}

// ---------- 主循环 ----------
function update(dt) {
  game.time += dt; game.dt = dt;
  if (pressed.mute) { SFX.setMute(!muted); }
  if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 1.8);
  if (game.flash > 0) game.flash = Math.max(0, game.flash - dt * 1.5);
  if (game.msgT > 0) game.msgT -= dt;
  if (game.fadeIn > 0) game.fadeIn = Math.max(0, game.fadeIn - dt * 2);
  switch (game.mode) {
    case 'title': titleMenuUpdate(); break;
    case 'intro':
      game.introT += dt; updateWorld(dt, false);
      if (game.introT > 2.3 || ((pressed.enter || pressed.left || pressed.right || pressed.up) && game.introT > 0.3)) game.mode = 'play';
      break;
    case 'play':
      if (pressed.pause) { openPause(); break; }
      quickKeys();
      if (game.mode !== 'play') break;
      game.timeLeft -= dt;
      if (game.timeLeft <= 0) { game.timeLeft = 0; game.mode = 'gameover'; SFX.play('die'); break; }
      updateWorld(dt, true);
      if (player.state === 'dead' && (player.deadT > 4 || (pressed.enter && player.deadT > 0.8))) loadLevel(game.level, true);
      else if (pressed.restart) loadLevel(game.level, true);
      break;
    case 'pause': pauseMenuUpdate(); break;
    case 'complete':
      game.completeT += dt; updateWorld(dt, true);
      if (game.completeT > 1.7) {
        if (game.level + 1 >= LEVEL_DEFS.length) { game.mode = 'win'; Saves.del('auto'); SFX.play('win'); }
        else { loadLevel(game.level + 1); autoSave(); }
      }
      break;
    case 'gameover': case 'win':
      if (pressed.enter) { game.mode = 'title'; menu.view = 'main'; menu.sel = 0; menu.msgT = 0; }
      break;
  }
}
let viewW = 0, viewH = 0;
function resize() {
  const v = TOUCH.view(); viewW = v.w; viewH = v.h;
  const nvw = Math.round(clamp(VH * v.w / Math.max(1, v.h), 960, 1400));
  if (nvw !== VW) { VW = nvw; vignette = null; }
  const scale = Math.min(v.w / VW, v.h / VH);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  S = clamp(scale * dpr, 1, 3);
  cv.width = Math.round(VW * S); cv.height = Math.round(VH * S);
  VIEW_SCALE = scale;
  cv.style.width = Math.round(VW * scale) + 'px'; cv.style.height = Math.round(VH * scale) + 'px';
  // 触屏按键挡住的宽度（换算成游戏像素），镜头可以越过关卡两端这么多
  const cov = TOUCH.on ? TOUCH.cover() : { l:0, r:0 };
  CAM_PAD.l = Math.round(Math.min(STATIC_PAD * TS, cov.l / scale));
  CAM_PAD.r = Math.round(Math.min(STATIC_PAD * TS, cov.r / scale));
  light.width = cv.width; light.height = cv.height;
  const nrs = Math.min(2, Math.max(1, Math.round(S)));
  if (nrs !== RS) { RS = nrs; if (lvl) lvl.static = buildStatic(lvl); }
}
addEventListener('resize', resize);
resize();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
  { const v = TOUCH.view(); if (v.w !== viewW || v.h !== viewH) resize(); } // iOS 主屏幕模式旋转时 resize 事件不可靠，每帧检查
  update(dt); render();
  for (const k in pressed) delete pressed[k];
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
