'use strict';
// ---------------- 武器 ----------------
// 第 2、4、6、8、10、12 关的起点附近各放一把新武器，捡到后自动装备，可随时切换（Q / 触屏「换」）。
// dmg 伤害 · reach 攻击距离 · dur 出手总时长 · hitAt 命中时刻 · kb 击退 · shape 外形
const WEAPONS = [
  { id:'basic',   name:'普通弯刀',     desc:'三6班 袁清的随身弯刀',               color:'#e3e9ef', glow:null,      shape:'sword' },
  { id:'fire',    name:'烤焦袁伟之刃', desc:'命中点燃敌人，持续灼烧扣血',          color:'#ff8a3a', glow:'#ff5a10', shape:'sword',  lvl:1 },
  { id:'ice',     name:'冻住袁伟之刃', desc:'命中冻结敌人 1.6 秒，冻住时无法出刀和格挡', color:'#a8eaff', glow:'#5ac8ff', shape:'sword',  lvl:3 },
  { id:'thunder', name:'电晕袁伟之矛', desc:'攻击距离更远，雷电同时劈中前方所有敌人', color:'#fff27a', glow:'#ffe030', shape:'spear',  lvl:5, reach:118, multi:true },
  { id:'vamp',    name:'吸干袁伟之镰', desc:'每命中 2 次回复 1 点生命',            color:'#e04868', glow:'#ff2050', shape:'scythe', lvl:7 },
  { id:'hammer',  name:'砸碎袁伟之锤', desc:'无视格挡、伤害 ×2、击退更远，但出手较慢', color:'#c8b8a0', glow:'#ffb050', shape:'hammer', lvl:9, dmg:2, dur:0.62, hitAt:0.3, kb:340, pierce:true },
  { id:'beat',    name:'暴打袁伟之剑', desc:'对袁伟伤害 ×3、对分身伤害 ×2',        color:'#ffd84a', glow:'#ffcc00', shape:'sword',  lvl:11, big:true },
];
WEAPONS.forEach(w => { w.pal = Object.assign({}, PAL_HERO, { blade:w.color }); });
const curWeapon = () => WEAPONS[game.weapon || 0] || WEAPONS[0];
const bolts = []; // 雷电特效 {x, y, t}

// 关卡起点附近找一块安全的平地放武器
function placeWeapon(L) {
  const w = WEAPONS.findIndex(w => w.lvl === L.i); if (w < 0) return null;
  const sc = Math.floor(L.start.x / TS), fr = Math.round(L.start.y / TS);
  const sol = (c, r) => r >= 0 && r < ROWS && c >= 0 && c < L.w && !!L.t[r * L.w + c]; // 解析中，lvl 还是上一关
  const bad = c => L.gates.some(g => g.tc === c) || L.spikes.some(s => s.tc === c) || L.pends.some(p => p.tc === c) || L.looseList.some(lo => lo.tc === c && lo.tr === fr);
  for (const d of [3, 4, 2, 5, 1, -1, -2]) {
    const c = sc + d;
    if (c < 1 || c >= L.w - 1 || bad(c)) continue;
    if (sol(c, fr) && !sol(c, fr - 1) && !sol(c, fr - 2)) return { w, tc:c, tr:fr - 1 };
  }
  return { w, tc:sc, tr:fr - 1 };
}

function giveWeapon(w) {
  if (!game.weapons.includes(w)) game.weapons.push(w);
  game.weapon = w; game.vampHits = 0;
  const W = WEAPONS[w];
  showMsg(`获得武器「${W.name}」——${W.desc}`, 4.5);
  game.weaponToast = { w, t:3.5 };
}
function swapWeapon() {
  const own = game.weapons.slice().sort((a, b) => a - b); if (own.length < 2) return;
  game.weapon = own[(own.indexOf(game.weapon) + 1) % own.length]; game.vampHits = 0;
  SFX.play('swish'); game.weaponToast = { w:game.weapon, t:1.6 };
}

// 武器拾取 / 切换（每帧在 updateWorld 中调用）
function updateWeapons(dt, control) {
  const p = player, wp = lvl.weapon;
  if (wp && !game.weapons.includes(wp.w) && p.state !== 'dead') {
    const x = wp.tc * TS + 20, y = (wp.tr + 1) * TS;
    if (Math.random() < dt * 8) addP({ x:x + rand(-10, 10), y:y - rand(10, 40), vy:rand(-40, -10), life:rand(0.5, 1), size:rand(1, 2.2), color:WEAPONS[wp.w].glow, add:true });
    if (Math.abs(p.px - x) < 20 && Math.abs(p.py - y) < 24) {
      giveWeapon(wp.w); SFX.play('potion'); game.flash = 0; game.shake = 0.2;
      for (let i = 0; i < 30; i++) { const a = rand(0, 7), s = rand(40, 200); addP({ x, y:y - 24, vx:Math.cos(a) * s, vy:Math.sin(a) * s, drag:3, life:rand(0.5, 1.1), size:rand(1.5, 3), color:WEAPONS[wp.w].glow, add:true }); }
      if (game.weapons.length === 2) setTimeout(() => showMsg(TOUCH.on ? '点右下「换」键可以切换武器' : '按 Q 切换武器', 3.5), 4600);
    }
  }
  if (control && pressed.swap && p.state !== 'dead') swapWeapon();
  if (game.weaponToast) { game.weaponToast.t -= dt; if (game.weaponToast.t <= 0) game.weaponToast = null; }
  for (let i = bolts.length - 1; i >= 0; i--) { bolts[i].t -= dt; if (bolts[i].t <= 0) bolts.splice(i, 1); }
}

// 命中敌人时的武器效果；返回实际伤害
function weaponHit(g, hx, hy) {
  const W = curWeapon(), p = player;
  let dmg = W.dmg || 1;
  if (W.id === 'beat') dmg = g.boss ? 3 : 2;
  sparks(hx, hy, W.big ? 16 : 8, W.glow || '#ff6a50');
  switch (W.id) {
    case 'fire':
      if (!(g.burn > 0)) g.burnTick = 1.0;
      g.burn = 2.1; break; // 之后 2 秒内每秒灼烧 1 点
    case 'ice':
      g.frozen = 1.6;
      for (let i = 0; i < 14; i++) addP({ x:g.px + rand(-14, 14), y:g.py - rand(0, 60), vx:rand(-60, 60), vy:rand(-80, 20), g:200, drag:2, life:rand(0.4, 0.8), size:rand(1.5, 3), color:'#d8f6ff', add:true });
      break;
    case 'thunder':
      bolts.push({ x:g.px, y:g.py - 30, t:0.28 }); game.flash = 0; game.shake = Math.max(game.shake, 0.25); break;
    case 'vamp':
      game.vampHits = (game.vampHits || 0) + 1;
      if (game.vampHits >= 2) {
        game.vampHits = 0;
        if (p.hp < game.maxHp) {
          p.hp++;
          for (let i = 0; i < 12; i++) addP({ x:g.px + rand(-10, 10), y:g.py - rand(20, 50), vx:(p.px - g.px) * rand(1.5, 2.5), vy:rand(-60, -20), drag:1.5, life:rand(0.5, 0.8), size:rand(1.5, 3), color:'#ff4a6a', add:true });
        }
      }
      break;
    case 'hammer': game.shake = Math.max(game.shake, 0.4); dust(g.px, g.py, 10); break;
    case 'beat': game.shake = Math.max(game.shake, g.boss ? 0.45 : 0.3); game.flashes.push({ x:hx, y:hy, t:0.2 }); break;
  }
  return dmg;
}

// 敌人身上的灼烧 / 冰冻（在 updateGuard 中调用）；返回 true 表示本帧跳过 AI
function guardStatus(g, dt) {
  if (g.burn > 0) {
    g.burn -= dt; g.burnTick -= dt;
    if (Math.random() < dt * 30) addP({ x:g.px + rand(-10, 10), y:g.py - rand(5, 55), vx:rand(-15, 15), vy:rand(-90, -40), life:rand(0.3, 0.6), size:rand(2, 4), color:Math.random() < 0.5 ? '#ff8a20' : '#ffd040', add:true });
    if (g.burnTick <= 0) {
      g.burnTick = 1.0; g.hp--; sparks(g.px, g.py - 40, 6, '#ff7a20'); SFX.play('hit');
      if (g.hp <= 0) { killGuard(g); return true; }
    }
  }
  if (g.frozen > 0) {
    g.frozen -= dt; g.state = 'idle'; g.walking = false; g.t = 0;
    g.kb *= Math.pow(0.004, dt); if (Math.abs(g.kb) < 5) g.kb = 0; moveX(g, g.kb * dt);
    if (!onGround(g)) { g.ground = false; g.fallStart = g.py; g.vy = 0; g.vx = g.kb * 0.5; }
    return true;
  }
  return false;
}

// ---- 绘制 ----
function drawWeaponIcon(c, x, y, W, s, t) {
  c.save(); c.translate(x, y); c.rotate(-0.8); c.scale(s, s);
  if (W.glow) { c.shadowColor = W.glow; c.shadowBlur = 10; }
  c.fillStyle = '#6a4220'; c.fillRect(-1.5, 6, 3, 9);           // 握柄
  c.fillStyle = '#d9a93c'; c.fillRect(-6, 4, 12, 2.5);          // 护手
  c.fillStyle = W.color;
  if (W.shape === 'hammer') { c.fillStyle = '#6a4220'; c.fillRect(-1.5, -12, 3, 18); c.fillStyle = W.color; c.fillRect(-8, -20, 16, 10); }
  else if (W.shape === 'spear') { c.fillStyle = '#7a5a30'; c.fillRect(-1.2, -14, 2.4, 20); c.fillStyle = W.color; c.beginPath(); c.moveTo(0, -24); c.lineTo(4, -13); c.lineTo(-4, -13); c.closePath(); c.fill(); }
  else if (W.shape === 'scythe') { c.fillStyle = '#5a3a20'; c.fillRect(-1.2, -16, 2.4, 22); c.fillStyle = W.color; c.beginPath(); c.moveTo(0, -16); c.quadraticCurveTo(14, -20, 16, -6); c.quadraticCurveTo(10, -14, 0, -12); c.closePath(); c.fill(); }
  else { c.beginPath(); c.moveTo(-2.5, 4); c.quadraticCurveTo(-4, -10, 1, -20); c.quadraticCurveTo(3, -8, 2.5, 4); c.closePath(); c.fill(); }
  c.restore();
}
// 地上的武器（world 坐标）
function drawWeaponPickup(c, wp, t) {
  if (game.weapons.includes(wp.w)) return;
  const W = WEAPONS[wp.w], x = wp.tc * TS + 20, y = (wp.tr + 1) * TS, bob = Math.sin(t * 2.5) * 4;
  c.save(); c.globalCompositeOperation = 'lighter';
  const gr = c.createRadialGradient(x, y - 26, 2, x, y - 26, 38); gr.addColorStop(0, W.glow + '88'); gr.addColorStop(1, W.glow + '00');
  c.fillStyle = gr; c.fillRect(x - 40, y - 66, 80, 80); c.restore();
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(x, y - 1, 12, 3, 0, 0, 7); c.fill();
  drawWeaponIcon(c, x, y - 28 + bob, W, 1.3, t);
}
// 冰块、雷电（world 坐标，画在角色之后）
function drawWeaponFx(c, t) {
  for (const g of lvl.guards) if (g.frozen > 0 && !g.dead) {
    const a = Math.min(1, g.frozen * 3), h = g.boss ? 70 : 64;
    c.fillStyle = `rgba(160,225,255,${0.32 * a})`; c.strokeStyle = `rgba(230,250,255,${0.8 * a})`; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(g.px - 17, g.py); c.lineTo(g.px - 19, g.py - h * 0.6); c.lineTo(g.px - 12, g.py - h); c.lineTo(g.px + 10, g.py - h - 3);
    c.lineTo(g.px + 19, g.py - h * 0.55); c.lineTo(g.px + 17, g.py); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = `rgba(255,255,255,${0.6 * a})`; c.beginPath(); c.moveTo(g.px - 10, g.py - h * 0.8); c.lineTo(g.px - 4, g.py - h * 0.5); c.stroke();
  }
  if (!bolts.length) return;
  c.save(); c.globalCompositeOperation = 'lighter'; c.lineJoin = 'round';
  for (const b of bolts) {
    const a = b.t / 0.28, top = Math.max(0, b.y - 260);
    for (const [w, col] of [[7, `rgba(255,230,80,${0.35 * a})`], [2.5, `rgba(255,255,220,${a})`]]) {
      c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(b.x + Math.sin(b.x) * 10, top);
      let x = b.x, seed = b.x * 13.7 + Math.floor(t * 30);
      for (let y = top + 20; y < b.y; y += 20) { seed = (seed * 9301 + 49297) % 233280; x = b.x + (seed / 233280 - 0.5) * 26; c.lineTo(x, y); }
      c.lineTo(b.x, b.y); c.stroke();
    }
  }
  c.restore();
}
// HUD：当前武器（屏幕左上角）
function drawWeaponHUD(c) {
  const W = curWeapon(), T = TOUCH.on;
  const x = 18 + (T ? TOUCH.insetL() / VIEW_SCALE : 0), y = 30;
  const toast = game.weaponToast, pop = toast ? Math.min(1, toast.t * 2) : 0;
  c.save();
  c.fillStyle = 'rgba(10,6,4,0.55)'; c.fillRect(x - 6, y - 22, 42, 44);
  c.strokeStyle = W.glow || 'rgba(214,162,64,0.6)'; c.lineWidth = 1; c.strokeRect(x - 5.5, y - 21.5, 41, 43);
  drawWeaponIcon(c, x + 15, y + 5, W, 1.05 + pop * 0.3, game.time);
  c.font = `700 ${20 + Math.round(pop * 4)}px ${FONT_SERIF}`; c.textAlign = 'left'; c.textBaseline = 'middle';
  c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.7)'; c.strokeText(W.name, x + 46, y - 4);
  c.fillStyle = W.id === 'basic' ? '#e8d8b8' : W.color; c.fillText(W.name, x + 46, y - 4);
  if (game.weapons.length > 1) {
    c.font = `500 14px ${FONT_SERIF}`; c.fillStyle = 'rgba(230,214,180,0.7)';
    c.fillText(`${game.weapons.length} / ${WEAPONS.length}  ${T ? '点「换」切换' : 'Q 切换'}`, x + 46, y + 17);
  }
  c.restore();
}
