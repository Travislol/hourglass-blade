'use strict';
// ---------------- 手机触屏操作 ----------------
// 左下：8 方向虚拟方向盘（可滑动、可斜推）  右下：攻 / 挡 / 跳 三键  右上：暂停 · 静音 · 全屏
// 菜单 / 存档列表可直接点选；竖着拿手机（或开着竖屏锁定）时整个画面转 90° 显示，手机向左横过来即可。
// 触屏输入直接写入 core.js 的 keys / pressed，与键盘共用同一套逻辑。
const TOUCH = { on:false, rot:false };

(function () {
  const css = `
  #tc{position:absolute;inset:0;pointer-events:none;z-index:10;display:none;font-family:'Noto Serif SC',serif;
      -webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
  #tc.on{display:block}
  #tc .b{position:absolute;pointer-events:auto;touch-action:none;box-sizing:border-box;border-radius:50%;
      display:flex;align-items:center;justify-content:center;flex-direction:column;
      color:rgba(255,236,196,.92);text-shadow:0 1px 3px #000;
      background:radial-gradient(circle at 35% 30%,rgba(120,84,40,.38),rgba(30,18,8,.4));
      border:2px solid rgba(214,162,64,.55);box-shadow:0 0 12px rgba(0,0,0,.5),inset 0 0 10px rgba(255,200,120,.12)}
  #tc .b.dn{background:radial-gradient(circle at 35% 30%,rgba(230,170,70,.5),rgba(110,60,20,.45));border-color:#ffd98a}
  #tc .b span{font-size:.62em;opacity:.7;margin-top:2px}
  #tc .b.hid{opacity:.25}
  #tc-pad.dn{background:radial-gradient(circle,rgba(120,84,40,.3),rgba(30,18,8,.35))}
  #tc-pad{left:calc(54px + var(--sl,0px));bottom:calc(16px + var(--sb,0px));
      width:var(--pad);height:var(--pad)}
  #tc-pad i{position:absolute;font-style:normal;font-size:calc(var(--pad)*.13);color:rgba(255,236,196,.75);transition:color .05s}
  #tc-pad i.dn{color:#ffd98a;text-shadow:0 0 8px #ffb040}
  #tc-pad .u{top:6%;left:50%;transform:translateX(-50%)} #tc-pad .d{bottom:6%;left:50%;transform:translateX(-50%)}
  #tc-pad .l{left:7%;top:50%;transform:translateY(-50%)}  #tc-pad .r{right:7%;top:50%;transform:translateY(-50%)}
  #tc-knob{position:absolute;left:50%;top:50%;width:38%;height:38%;margin:-19% 0 0 -19%;border-radius:50%;
      background:radial-gradient(circle at 35% 30%,rgba(255,220,150,.55),rgba(120,70,20,.5));border:2px solid rgba(255,217,138,.6)}
  #tc-jump{right:calc(16px + var(--sr,0px));bottom:calc(16px + var(--sb,0px) + var(--btn)*.95);width:var(--btn);height:var(--btn);font-size:calc(var(--btn)*.34)}
  #tc-atk{right:calc(16px + var(--sr,0px) + var(--btn)*1.1);bottom:calc(16px + var(--sb,0px));width:var(--btn);height:var(--btn);font-size:calc(var(--btn)*.34)}
  #tc-blk{right:calc(16px + var(--sr,0px));bottom:calc(10px + var(--sb,0px));width:calc(var(--btn)*.86);height:calc(var(--btn)*.86);font-size:calc(var(--btn)*.3)}
  #tc-swap{right:calc(16px + var(--sr,0px) + var(--btn)*1.25);bottom:calc(16px + var(--sb,0px) + var(--btn)*1.12);width:calc(var(--btn)*.7);height:calc(var(--btn)*.7);font-size:calc(var(--btn)*.25);display:none}
  #tc-pause,#tc-mute,#tc-full{top:calc(10px + var(--st,0px));width:44px;height:44px;font-size:17px}
  #tc-pause{right:calc(12px + var(--sr,0px))}
  #tc-mute{right:calc(64px + var(--sr,0px))}
  #tc-full{right:calc(116px + var(--sr,0px))}
  #tc-safe{position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;
      padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const root = document.createElement('div'); root.id = 'tc';
  root.innerHTML = `
    <div class="b" id="tc-pad"><i class="u">▲</i><i class="d">▼</i><i class="l">◀</i><i class="r">▶</i><div id="tc-knob"></div></div>
    <div class="b" id="tc-atk">攻<span>攻击</span></div>
    <div class="b" id="tc-blk">挡<span>格挡</span></div>
    <div class="b" id="tc-jump">跳<span>远跳</span></div>
    <div class="b" id="tc-swap">换<span>武器</span></div>
    <div class="b" id="tc-pause">Ⅱ</div>
    <div class="b" id="tc-mute">♪</div>
    <div class="b" id="tc-full">⛶</div>`;
  const stage = document.getElementById('stage') || document.body;
  stage.appendChild(root);
  const probe = document.createElement('div'); probe.id = 'tc-safe'; document.documentElement.appendChild(probe);
  const $ = id => document.getElementById(id);

  // ---- 画面尺寸 / 旋转 ----
  // 触屏模式下竖着拿手机：#stage 顺时针转 90°（排版坐标 (lx,ly) → 屏幕 (W-ly, lx)），
  // 这样开着竖屏锁定也能横着玩。main.js 每帧调用 TOUCH.view() 取得横向的排版尺寸
  // （iOS 主屏幕全屏模式下旋转时 resize 事件不可靠，所以每帧检查）。
  let lastW = 0, lastH = 0, lastOn = null;
  function sizeControls() {
    const m = Math.min(lastW || innerWidth, lastH || innerHeight);
    root.style.setProperty('--pad', Math.round(clamp(m * 0.36, 116, 180)) + 'px');
    root.style.setProperty('--btn', Math.round(clamp(m * 0.17, 54, 84)) + 'px');
  }
  TOUCH.view = function () {
    const de = document.documentElement;
    const w = de.clientWidth || innerWidth, h = de.clientHeight || innerHeight;
    const rot = TOUCH.on && h > w;
    if (w !== lastW || h !== lastH || TOUCH.on !== lastOn || rot !== TOUCH.rot) {
      lastW = w; lastH = h; lastOn = TOUCH.on; TOUCH.rot = rot;
      const s = stage.style;
      if (rot) { s.width = h + 'px'; s.height = w + 'px'; s.transform = `translateX(${w}px) rotate(90deg)`; }
      else { s.width = w + 'px'; s.height = h + 'px'; s.transform = ''; }
      const c = getComputedStyle(probe), px = v => (parseFloat(v) || 0) + 'px';
      const I = { t:c.paddingTop, r:c.paddingRight, b:c.paddingBottom, l:c.paddingLeft };
      // 旋转后：排版左 = 屏幕上，排版右 = 屏幕下，排版上 = 屏幕右，排版下 = 屏幕左
      const S = rot ? { l:I.t, r:I.b, t:I.r, b:I.l } : I;
      root.style.setProperty('--sl', px(S.l)); root.style.setProperty('--sr', px(S.r));
      root.style.setProperty('--st', px(S.t)); root.style.setProperty('--sb', px(S.b));
      sizeControls();
      window.scrollTo(0, 0);
    }
    return rot ? { w:h, h:w } : { w, h };
  };
  // 屏幕上的位移 → 排版（游戏画面）里的位移
  TOUCH.toLayout = (dx, dy) => TOUCH.rot ? { x:dy, y:-dx } : { x:dx, y:dy };
  // 左右两侧被按键挡住的宽度（排版像素）：左 = 方向盘，右 = 攻 / 挡 键
  TOUCH.insetL = () => parseFloat(root.style.getPropertyValue('--sl')) || 0;
  TOUCH.cover = () => {
    const v = n => parseFloat(root.style.getPropertyValue(n)) || 0;
    return { l:54 + v('--sl') + v('--pad') + 8, r:16 + v('--sr') + v('--btn') * 2.1 + 8 };
  };
  sizeControls();

  function enable() {
    if (TOUCH.on) return;
    TOUCH.on = true; root.classList.add('on');
    if (typeof resize === 'function') resize();
  }
  if (matchMedia && matchMedia('(hover:none) and (pointer:coarse)').matches) enable();
  addEventListener('touchstart', enable, { passive:true, capture:true });

  // 阻止页面滚动 / 缩放 / 长按菜单
  document.documentElement.style.touchAction = 'none';
  document.addEventListener('touchmove', e => e.preventDefault(), { passive:false });
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('contextmenu', e => { if (TOUCH.on) e.preventDefault(); });
  document.addEventListener('dblclick', e => e.preventDefault());

  const press = k => { if (!keys[k]) pressed[k] = true; keys[k] = true; };
  const release = k => { keys[k] = false; };
  const buzz = () => { try { navigator.vibrate && navigator.vibrate(8); } catch (e) {} };
  const unlockAudio = () => { try { SFX.init(); } catch (e) {} };

  // 当前所处界面：决定按钮含义与文字
  const inMenu = () => typeof game === 'undefined' || game.mode !== 'play' || (player && player.state === 'dead');
  const inSlotList = () => typeof menu !== 'undefined' && (game.mode === 'title' || game.mode === 'pause') && menu.view !== 'main';

  // ---- 触摸跟踪 ----
  // 用 Touch Events 按手指 identifier 跟踪。iOS 上手指滑出屏幕边缘（左下角是系统手势区）时
  // 松手事件有时根本不来，方向 / 按键就会卡住。所以每次收到任何触摸事件都对照 e.touches
  // （当前真正还在屏幕上的手指），不在其中的一律当作已松开。
  const live = new Map(); // identifier → { move(t), end() }
  const endTouch = id => { const h = live.get(id); if (h) { live.delete(id); h.end(); } };
  const endAll = () => { for (const id of [...live.keys()]) endTouch(id); };
  function reconcile(list) {
    const alive = new Set(); for (let i = 0; i < list.length; i++) alive.add(list[i].identifier);
    for (const id of [...live.keys()]) if (id !== 'mouse' && !alive.has(id)) endTouch(id);
  }
  document.addEventListener('touchstart', e => reconcile(e.touches), { capture:true, passive:true });
  document.addEventListener('touchmove', e => {
    for (const t of e.changedTouches) { const h = live.get(t.identifier); if (h && h.move) h.move(t); }
    reconcile(e.touches);
  }, { capture:true, passive:true });
  const touchUp = e => { for (const t of e.changedTouches) endTouch(t.identifier); reconcile(e.touches); };
  document.addEventListener('touchend', touchUp, { capture:true, passive:true });
  document.addEventListener('touchcancel', touchUp, { capture:true, passive:true });
  addEventListener('blur', endAll); addEventListener('pagehide', endAll);
  // 电脑上用鼠标点也能用（调试用）
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { const h = live.get('mouse'); if (h && h.move) h.move(e); } });
  addEventListener('pointerup', e => { if (e.pointerType === 'mouse') endTouch('mouse'); });
  // start(t) 在手指按下时调用，返回 { move, end }
  function onTouch(el, start) {
    el.addEventListener('touchstart', e => {
      e.preventDefault(); enable(); unlockAudio();
      for (const t of e.changedTouches) if (!live.has(t.identifier)) live.set(t.identifier, start(t));
    }, { passive:false });
    el.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse') return;
      e.preventDefault(); unlockAudio(); endTouch('mouse'); live.set('mouse', start(e));
    });
  }

  // ---- 普通按钮（每个按钮可被独立手指按住，支持多点触控） ----
  function bindButton(el, onDown, onUp) {
    let n = 0;
    onTouch(el, () => {
      if (!n++) { el.classList.add('dn'); onDown(); buzz(); }
      return { end() { if (n > 0 && !--n) { el.classList.remove('dn'); onUp && onUp(); } } };
    });
  }
  bindButton($('tc-jump'), () => { press('jump'); pressed.enter = true; }, () => release('jump'));
  bindButton($('tc-atk'), () => press('atk'), () => release('atk'));
  bindButton($('tc-blk'), () => { if (inSlotList()) pressed.del = true; else press('blk'); }, () => release('blk'));
  bindButton($('tc-swap'), () => { pressed.swap = true; });
  // 有两把以上武器、并且在游戏中时才显示「换」键
  setInterval(() => { const on = typeof game !== 'undefined' && game.weapons && game.weapons.length > 1 && game.mode === 'play'; $('tc-swap').style.display = on ? 'flex' : 'none'; }, 300);
  bindButton($('tc-pause'), () => { pressed.pause = true; });
  bindButton($('tc-mute'), () => { pressed.mute = true; });
  bindButton($('tc-full'), () => {
    const d = document, el = d.documentElement;
    const fs = d.fullscreenElement || d.webkitFullscreenElement;
    try {
      if (fs) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
      else {
        const r = (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
        if (r && r.then) r.then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (_) {} }).catch(() => {});
      }
    } catch (_) {}
  });
  // 全屏 API 不可用（如 iPhone Safari / 已添加到主屏幕）时隐藏全屏按钮
  if (!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen)) $('tc-full').style.display = 'none';

  // ---- 方向盘：按住后可滑动切换，支持斜方向（如 →↑ 奔跑远跳） ----
  const pad = $('tc-pad'), knob = $('tc-knob');
  const arrows = { up:pad.querySelector('.u'), down:pad.querySelector('.d'), left:pad.querySelector('.l'), right:pad.querySelector('.r') };
  const padTouches = new Map();
  const DIRS = ['left', 'right', 'up', 'down'];
  function padDirs(e) {
    const r = pad.getBoundingClientRect(), R = r.width / 2;
    const L = TOUCH.toLayout(e.clientX - (r.left + R), e.clientY - (r.top + R));
    let dx = L.x, dy = L.y;
    const d = Math.hypot(dx, dy), out = { x:dx, y:dy, R, set:new Set() };
    if (d < R * 0.2) return out;
    dx /= d; dy /= d;
    // 8 等分扇区：与轴夹角 < 67.5° 即算该方向
    if (dx > 0.38) out.set.add('right'); else if (dx < -0.38) out.set.add('left');
    if (dy > 0.55) out.set.add('down'); else if (dy < -0.38) out.set.add('up'); // ↓ 要推得更明确，免得奔跑时拇指下垂误触蹲下
    return out;
  }
  const padOwned = {};
  function applyPad() {
    const want = new Set(); let kx = 0, ky = 0;
    for (const v of padTouches.values()) { v.set.forEach(k => want.add(k)); kx = v.x; ky = v.y; }
    for (const k of DIRS) {
      const on = want.has(k);
      if (on && !keys[k]) { press(k); buzz(); } else if (!on && keys[k] && padOwned[k]) release(k);
      padOwned[k] = on;
      arrows[k].classList.toggle('dn', on);
    }
    if (!padTouches.size) { kx = ky = 0; }
    const R = pad.getBoundingClientRect().width / 2, d = Math.hypot(kx, ky), lim = R * 0.42;
    if (d > lim) { kx *= lim / d; ky *= lim / d; }
    knob.style.transform = `translate(${kx}px,${ky}px)`;
    pad.classList.toggle('dn', padTouches.size > 0);
  }
  onTouch(pad, t => {
    const key = {}; padTouches.set(key, padDirs(t)); applyPad();
    return { move(t2) { padTouches.set(key, padDirs(t2)); applyPad(); }, end() { padTouches.delete(key); applyPad(); } };
  });

  // 切到后台时松开所有触控
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { endAll(); padTouches.clear(); applyPad(); for (const k of ['jump', 'atk', 'blk']) release(k); root.querySelectorAll('.dn').forEach(n => n.classList.remove('dn')); }
  });

  // ---- 按钮文字随界面切换 ----
  const labels = { atk:$('tc-atk'), blk:$('tc-blk'), jump:$('tc-jump'), pause:$('tc-pause'), mute:$('tc-mute') };
  let lastSig = '';
  function setBtn(el, main, sub, dim) {
    el.innerHTML = sub ? `${main}<span>${sub}</span>` : main;
    el.classList.toggle('hid', !!dim);
  }
  function refreshLabels() {
    requestAnimationFrame(refreshLabels);
    if (!TOUCH.on || typeof game === 'undefined') return;
    labels.mute.classList.toggle('hid', muted);
    const menuish = inMenu(), slots = inSlotList(), confirming = typeof menu !== 'undefined' && !!menu.confirm;
    const sig = `${menuish}|${slots}|${confirming}|${game.mode}`;
    if (sig === lastSig) return; lastSig = sig;
    if (!menuish) {
      setBtn(labels.jump, '跳', '远跳'); setBtn(labels.atk, '攻', '攻击'); setBtn(labels.blk, '挡', '格挡');
      setBtn(labels.pause, 'Ⅱ');
    } else {
      setBtn(labels.jump, '确认', '');
      setBtn(labels.atk, '攻', '', true);
      setBtn(labels.blk, slots && !confirming ? '删除' : '挡', '', !(slots && !confirming));
      const canBack = game.mode === 'pause' || (game.mode === 'title' && slots);
      setBtn(labels.pause, canBack ? '返回' : 'Ⅱ', '', !canBack && game.mode !== 'play');
    }
  }
  requestAnimationFrame(refreshLabels);

  // ---- 直接点画面：菜单选项、存档槽、「点一下继续」 ----
  const inRect = (x, y, x0, y0, w, h) => x >= x0 && x <= x0 + w && y >= y0 && y <= y0 + h;
  cv.addEventListener('pointerdown', e => {
    e.preventDefault(); enable(); unlockAudio();
    if (typeof game === 'undefined' || typeof menu === 'undefined') return;
    const r = cv.getBoundingClientRect(), s = cv.offsetWidth / VW;
    const L = TOUCH.toLayout(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
    const x = VW / 2 + L.x / s, y = VH / 2 + L.y / s;
    const tap = sel => { if (sel != null) menu.sel = sel; pressed.enter = true; buzz(); };
    const m = game.mode;
    if (m === 'intro' || m === 'gameover' || m === 'win') { tap(); return; }
    if (m === 'play') { if (player && player.state === 'dead') tap(); return; }
    if (m !== 'title' && m !== 'pause') return;
    if (menu.confirm) { // 覆盖 / 删除确认：点提示条确认，点别处取消
      if (inRect(x, y, 0, VH / 2 - 40, VW, 80)) tap(); else pressed.pause = true;
      return;
    }
    if (menu.view === 'main') {
      const n = m === 'title' ? titleOptions().length : PAUSE_OPTS.length, y0 = m === 'title' ? 300 : 190;
      for (let i = 0; i < n; i++) if (inRect(x, y, VW / 2 - 170, y0 + i * 44 - 22, 340, 44)) { tap(i); return; }
    } else {
      const n = menu.view === 'save' ? SLOT_DEFS.filter(sl => sl.id !== 'auto').length : SLOT_DEFS.length;
      for (let i = 0; i < n; i++) {
        if (!inRect(x, y, VW / 2 - 300, 112 + i * 68, 600, 58)) continue;
        // 第一次点选中，再点一次执行，避免误触读取
        if (menu.sel === i) tap(); else { menu.sel = i; SFX.play('select'); buzz(); }
        return;
      }
    }
  });
})();

// 画面上的按键提示：触屏模式下换成触屏操作的说明
const TOUCH_TEXT = [
  ['← → 奔跑   奔跑或按住方向时按 ↑ / 空格 远跳', '方向盘 ◀ ▶ 奔跑   奔跑中按「跳」或斜上推方向盘 远跳'],
  ['J 攻击 · K 格挡', '「攻」攻击 · 「挡」格挡'],
  ['↑ ↓ 选择    Enter 确认    M 静音', '点选项直接开始    右上角 ♪ 静音'],
  ['F6 快速存档    F9 快速读取    R 重开本关    P / Esc 继续', '点选项直接执行    右上角「返回」继续游戏'],
  ['Enter 确认 · 其他键取消', '点这里确定 · 点别处取消'],
  ['↑ ↓ 选择    Enter 保存    Delete 删除    Esc 返回', '点一下选中，再点一次保存   「删除」删除   「返回」返回'],
  ['↑ ↓ 选择    Enter 读取    Delete 删除    Esc 返回', '点一下选中，再点一次读取   「删除」删除   「返回」返回'],
  ['← →  移动（Shift 慢走）    ↑ / 空格  跳跃 · 攀爬 · 进门    ↓  蹲下 · 悬挂 · 松手', '方向盘 ◀ ▶ 移动    ▲ 攀爬 · 进门    ▼ 蹲下 · 悬挂 · 松手    奔跑中「跳」远跳'],
  ['J / Z  攻击    K / X  格挡（在敌人出刀前格挡可震开对手）', '「攻」攻击    「挡」格挡（在敌人出刀前格挡可震开对手）'],
  ['按 Enter', '点一下屏幕'],
  ['（F6 存档）', '（暂停菜单里存档）'],
];
function touchText(s) {
  if (!TOUCH.on || typeof s !== 'string') return s;
  for (const [a, b] of TOUCH_TEXT) if (s.includes(a)) s = s.split(a).join(b);
  return s;
}
