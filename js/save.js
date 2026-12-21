'use strict';
// ================= 存档系统 =================
// 槽位：auto（进入新关时自动）、quick（F6 快速存档）、1/2/3（手动）
// 每个存档记录关卡、生命上限、剩余时间，以及关内完整状态快照（玩家位置/血量、守卫、松动地板、闸门、药水、机关）
const SAVE_KEY = 'hgb_saves_v2';
const SLOT_DEFS = [
  { id:'auto', name:'自动存档' },
  { id:'quick', name:'快速存档' },
  { id:'1', name:'存档 一' },
  { id:'2', name:'存档 二' },
  { id:'3', name:'存档 三' },
];
const Saves = {
  all() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) {}
    if (d && typeof d === 'object') return d;
    d = {};
    try { // 迁移旧版本的单一存档
      const old = JSON.parse(localStorage.getItem('hgb_save') || 'null');
      if (old) d.auto = { level:old.level, maxHp:old.maxHp, timeLeft:old.timeLeft, startTime:3600, at:Date.now(), snap:null };
    } catch (e) {}
    return d;
  },
  get(id) { return this.all()[id] || null; },
  set(id, rec) {
    const d = this.all(); d[id] = rec;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(d)); return true; } catch (e) { return false; }
  },
  del(id) { const d = this.all(); delete d[id]; try { localStorage.setItem(SAVE_KEY, JSON.stringify(d)); } catch (e) {} },
  anyManual() { const d = this.all(); return SLOT_DEFS.some(s => s.id !== 'auto' && d[s.id]); },
};

function snapshotLevel() {
  const L = lvl, p = player;
  return {
    p: { px:p.px, py:p.py, face:p.face, hp:p.hp },
    guards: L.guards.map(g => ({ px:g.px, py:g.py, face:g.face, hp:g.hp, dead:g.dead, gone:!!g.gone, seen:g.seen })),
    loose: L.looseList.map(lo => lo.state === 0 ? 0 : 3),
    rubble: L.rubble.map(r => ({ x:r.x, y:r.y })),
    gates: L.gates.map(g => ({ open:g.open, perm:g.perm, timer:g.timer })),
    potions: L.potions.map(po => po.taken),
    plateDone: L.plateDone, exitOpen: L.exit ? L.exit.open : 0, hintIdx: game.hintIdx,
  };
}
function applySnapshot(s) {
  const L = lvl, p = player;
  Object.assign(p, { px:s.p.px, py:s.p.py, face:s.p.face, hp:s.p.hp, state:'ground', act:null, vx:0, vy:0, fallStart:s.p.py });
  p.scarf = makeScarf(); p.head = null;
  s.guards.forEach((gs, i) => {
    const g = L.guards[i]; if (!g) return;
    Object.assign(g, { px:gs.px, py:gs.py, face:gs.face, hp:gs.hp, dead:gs.dead, gone:gs.gone, seen:gs.seen,
      state:gs.dead ? 'dead' : 'idle', deadT:gs.dead ? 10 : 0, ground:true, engaged:false, kb:0, vx:0, vy:0, t:0, cool:1 });
  });
  s.loose.forEach((st, i) => { const lo = L.looseList[i]; if (lo && st === 3) lo.state = 3; });
  L.rubble = s.rubble.map(r => ({ x:r.x, y:r.y }));
  s.gates.forEach((gs, i) => { if (L.gates[i]) Object.assign(L.gates[i], gs); });
  s.potions.forEach((t, i) => { if (L.potions[i]) L.potions[i].taken = t; });
  L.plateDone = s.plateDone; if (L.exit) L.exit.open = s.exitOpen;
  game.hintIdx = s.hintIdx;
  cam.x = clamp(p.px - VW / 2, camLo(), camHi(L));
}

// 能否在当前时刻存档；返回 null 表示可以，否则返回原因
function saveBlockReason() {
  if (!lvl || !player) return '当前无法存档';
  const p = player;
  if (p.state === 'dead') return '你已倒下，无法存档';
  if (p.state !== 'ground' || p.act) return '只能在站稳时存档';
  if (lvl.guards.some(g => !g.dead && g.engaged)) return '战斗中无法存档';
  if (lvl.looseList.some(lo => lo.state === 1 || lo.state === 2)) return '脚下不稳，无法存档';
  return null;
}
function makeRecord(withSnap) {
  return { weapons:game.weapons.slice(), weapon:game.weapon, level:game.level, maxHp:game.maxHp, timeLeft:game.timeLeft, startTime:game.startTime, at:Date.now(), snap:withSnap ? snapshotLevel() : null };
}
function saveToSlot(id) {
  const why = saveBlockReason(); if (why) return why;
  return Saves.set(id, makeRecord(true)) ? null : '存储空间不可用，保存失败';
}
function autoSave() { Saves.set('auto', makeRecord(false)); }
function loadFromSlot(id) {
  const r = Saves.get(id); if (!r) return false;
  game.weapons = (r.weapons || [0]).slice(); game.weapon = r.weapon || 0; game.vampHits = 0;
  game.maxHp = r.maxHp; game.timeLeft = r.timeLeft; game.startTime = r.startTime || 3600;
  loadLevel(r.level, !!r.snap);
  if (r.snap) { applySnapshot(r.snap); game.mode = 'play'; game.fadeIn = 1; showMsg(`已读取：${slotName(id)}`, 2); }
  return true;
}
function slotName(id) { const s = SLOT_DEFS.find(s => s.id === id); return s ? s.name : id; }
function fmtDate(t) { const d = new Date(t), z = n => String(n).padStart(2, '0'); return `${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`; }

// ================= 菜单 =================
const menu = { view:'main', sel:0, msg:'', msgT:0, confirm:null };
function menuMsg(m) { menu.msg = m; menu.msgT = 2.5; }
function moveSel(n) {
  if (pressed.up) { menu.sel = (menu.sel + n - 1) % n; SFX.play('select'); }
  if (pressed.down) { menu.sel = (menu.sel + 1) % n; SFX.play('select'); }
}
const confirmKey = () => pressed.enter || pressed.jump;

// ---- 标题菜单 ----
function titleOptions() {
  const o = [], auto = Saves.get('auto');
  if (auto) o.push({ label:`继续旅程 · 第${CN_NUM[auto.level]}关`, act:'continue' });
  o.push({ label:'新的旅程', act:'new' });
  if (Saves.anyManual()) o.push({ label:'读取存档', act:'load' });
  return o;
}
function titleMenuUpdate() {
  if (menu.msgT > 0) menu.msgT -= game.dt;
  if (menu.view === 'main') {
    const o = titleOptions(); menu.sel = clamp(menu.sel, 0, o.length - 1); moveSel(o.length);
    if (confirmKey()) {
      const a = o[menu.sel].act;
      if (a === 'continue') { SFX.play('door'); loadFromSlot('auto'); }
      else if (a === 'new') { SFX.play('door'); startGame(false); }
      else { menu.view = 'load'; menu.sel = 0; SFX.play('select'); }
    }
  } else slotMenuUpdate('load', () => { menu.view = 'main'; menu.sel = 0; });
}
function drawTitleMenu() {
  if (menu.view === 'main') {
    titleOptions().forEach((o, i) => menuItem(o.label, 300 + i * 44, i === menu.sel));
    centerText('↑ ↓ 选择    Enter 确认    M 静音', 300 + titleOptions().length * 44 + 4, '500 14', 'rgba(230,210,170,0.6)');
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.72)'; ctx.fillRect(0, 0, VW, VH);
    drawSlotList('读取存档', SLOT_DEFS, 'load');
  }
}

// ---- 暂停菜单 ----
const PAUSE_OPTS = [
  { label:'继续游戏', act:'resume' }, { label:'保存进度', act:'save' }, { label:'读取进度', act:'load' },
  { label:'重新开始本关', act:'restart' }, { label:'返回标题', act:'title' },
];
function openPause() { game.mode = 'pause'; menu.view = 'main'; menu.sel = 0; menu.confirm = null; menu.msgT = 0; }
function pauseMenuUpdate() {
  if (menu.msgT > 0) menu.msgT -= game.dt;
  if (menu.view === 'main') {
    if (pressed.pause) { game.mode = 'play'; return; }
    if (pressed.restart) { loadLevel(game.level, true); return; }
    moveSel(PAUSE_OPTS.length);
    if (confirmKey()) {
      const a = PAUSE_OPTS[menu.sel].act; SFX.play('select');
      if (a === 'resume') game.mode = 'play';
      else if (a === 'save') { menu.view = 'save'; menu.sel = 0; }
      else if (a === 'load') { menu.view = 'load'; menu.sel = 0; }
      else if (a === 'restart') loadLevel(game.level, true);
      else { game.mode = 'title'; menu.view = 'main'; menu.sel = 0; menu.msgT = 0; }
    }
  } else { const from = menu.view; slotMenuUpdate(from, () => { menu.view = 'main'; menu.sel = from === 'save' ? 1 : 2; }); }
}
function drawPauseMenu() {
  ctx.fillStyle = 'rgba(0,0,0,0.62)'; ctx.fillRect(0, 0, VW, VH);
  if (menu.view === 'main') {
    centerText('暂 停', 110, '900 48', '#f6e4be');
    PAUSE_OPTS.forEach((o, i) => menuItem(o.label, 190 + i * 44, i === menu.sel));
    centerText('F6 快速存档    F9 快速读取    R 重开本关    P / Esc 继续', 430, '500 14', 'rgba(230,210,170,0.65)');
    controlsHelp(474);
  } else drawSlotList(menu.view === 'save' ? '保存进度' : '读取进度', menu.view === 'save' ? SLOT_DEFS.filter(s => s.id !== 'auto') : SLOT_DEFS, menu.view);
  if (menu.msgT > 0) centerText(menu.msg, VH - 36, '700 17', `rgba(255,224,160,${Math.min(1, menu.msgT * 2)})`);
}

// ---- 槽位列表（保存 / 读取共用）----
function slotMenuUpdate(mode, back) {
  const list = mode === 'save' ? SLOT_DEFS.filter(s => s.id !== 'auto') : SLOT_DEFS;
  if (menu.confirm) { // 覆盖 / 删除确认
    if (confirmKey()) { const c = menu.confirm; menu.confirm = null; c.run(); }
    else if (pressed.pause || pressed.del || pressed.left || pressed.right || pressed.up || pressed.down) { menu.confirm = null; SFX.play('select'); }
    return;
  }
  if (pressed.pause) { back(); SFX.play('select'); return; }
  moveSel(list.length);
  const slot = list[menu.sel], rec = Saves.get(slot.id);
  if (pressed.del && rec) {
    menu.confirm = { text:`删除「${slot.name}」？  Enter 确认 · 其他键取消`, run:() => { Saves.del(slot.id); menuMsg(`已删除 ${slot.name}`); SFX.play('locked'); } };
    return;
  }
  if (!confirmKey()) return;
  if (mode === 'save') {
    const doSave = () => { const err = saveToSlot(slot.id); if (err) { menuMsg(err); SFX.play('locked'); } else { menuMsg(`已保存到 ${slot.name}`); SFX.play('potion'); } };
    const why = saveBlockReason();
    if (why) { menuMsg(why); SFX.play('locked'); }
    else if (rec) menu.confirm = { text:`覆盖「${slot.name}」？  Enter 确认 · 其他键取消`, run:doSave };
    else doSave();
  } else {
    if (!rec) { SFX.play('locked'); menuMsg('这个槽位是空的'); return; }
    SFX.play('door'); loadFromSlot(slot.id);
  }
}
function drawSlotList(title, list, mode) {
  centerText(title, 74, '900 38', '#f6e4be');
  const d = Saves.all(), x0 = VW / 2 - 300, w = 600, h = 58;
  list.forEach((s, i) => {
    const y = 112 + i * (h + 10), sel = i === menu.sel, rec = d[s.id];
    ctx.fillStyle = sel ? 'rgba(60,40,20,0.85)' : 'rgba(10,8,6,0.7)'; ctx.fillRect(x0, y, w, h);
    ctx.strokeStyle = sel ? '#e6b552' : 'rgba(214,162,64,0.3)'; ctx.lineWidth = sel ? 2 : 1; ctx.strokeRect(x0 + 0.5, y + 0.5, w - 1, h - 1);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.font = `700 17px ${FONT_SERIF}`; ctx.fillStyle = sel ? '#fff0c8' : '#d8c49a'; ctx.fillText(s.name, x0 + 18, y + h / 2);
    if (!rec) { ctx.font = `500 15px ${FONT_SERIF}`; ctx.fillStyle = 'rgba(200,180,150,0.45)'; ctx.fillText('— 空 —', x0 + 130, y + h / 2); return; }
    ctx.font = `600 16px ${FONT_SERIF}`; ctx.fillStyle = '#f6e4be';
    ctx.fillText(`第${CN_NUM[rec.level]}关 · ${LEVEL_DEFS[rec.level].name}${rec.snap ? '' : '（关卡起点）'}`, x0 + 130, y + 20);
    const hp = rec.snap ? rec.snap.p.hp : rec.maxHp;
    for (let k = 0; k < rec.maxHp; k++) diamond(ctx, x0 + 136 + k * 13, y + 41, 4, k < hp ? '#d9282a' : 'rgba(90,30,30,0.7)');
    ctx.font = `500 13px ${FONT_SERIF}`; ctx.fillStyle = 'rgba(230,210,170,0.75)';
    ctx.fillText(`剩余时间 ${fmtTime(rec.timeLeft)}`, x0 + 150 + rec.maxHp * 13, y + 41);
    ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(230,210,170,0.6)'; ctx.fillText(fmtDate(rec.at), x0 + w - 16, y + h / 2);
  });
  const hint = mode === 'save' ? '↑ ↓ 选择    Enter 保存    Delete 删除    Esc 返回' : '↑ ↓ 选择    Enter 读取    Delete 删除    Esc 返回';
  centerText(hint, 112 + list.length * (h + 10) + 14, '500 14', 'rgba(230,210,170,0.7)');
  if (menu.confirm) {
    ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(0, VH / 2 - 40, VW, 80);
    centerText(menu.confirm.text, VH / 2, '700 20', '#ffd98a');
  }
}
function menuItem(label, y, sel) {
  if (sel) { ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(VW / 2 - 150, y - 18, 300, 36); diamond(ctx, VW / 2 - 130, y, 5, '#e6b552'); diamond(ctx, VW / 2 + 130, y, 5, '#e6b552'); }
  centerText(label, y, `${sel ? 700 : 500} 22`, sel ? '#fff0c8' : 'rgba(230,210,170,0.6)');
}

// ---- 游戏中快捷键 ----
function quickKeys() {
  if (pressed.qsave) {
    const err = saveToSlot('quick');
    if (err) { showMsg(err, 2); SFX.play('locked'); } else { showMsg('快速存档完成', 1.6); SFX.play('potion'); }
  }
  if (pressed.qload) {
    if (Saves.get('quick')) { SFX.play('door'); loadFromSlot('quick'); }
    else { showMsg('还没有快速存档（F6 存档）', 2); SFX.play('locked'); }
  }
}
