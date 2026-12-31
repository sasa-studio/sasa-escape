// 時之沙漏 序章：手感與場景動態（拖、滑、照、搖，加上場景的生命感）
// 這個檔只管「怎麼摸、怎麼動」，不知道謎題內容；game.js 在固定的時機呼叫 window.PFx。
// 每一項都是「加強」：沒載到這個檔時 game.js 會退回原本只用點擊的玩法，照樣能通關。
// 公開站只同步序章，這個檔不可依賴 common/ 的任何東西。
// 動畫只動 transform／opacity；prefers-reduced-motion 時不播動畫（功能照常）。
(function () {
  'use strict';
  const mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduced = () => !!(mq && mq.matches);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mid = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  // 一次性的小動畫（Web Animations）：不靠換 class，不會被別的樣式重播；不支援或要減少動態時回傳 null
  function anim(el, frames, opt) {
    if (reduced() || !el || !el.animate) return null;
    try { return el.animate(frames, opt); } catch { return null; }
  }
  // 動畫播完（或沒有動畫）就做 fn；動畫被取消時不做
  function after(a, fn) { if (a) a.onfinish = fn; else fn(); }

  // ---------- 1. 拖道具 ----------
  // dragItems(box, opt)：box 裡帶 data-id 的 .item 可以按住拖走，放到 opt.targets 選得到的元素上。
  //   opt.targets   可以放的地方（CSS 選擇器）
  //   opt.scroller  手機上可左右捲的場景外框：拖到它的左右邊緣會自動捲，畫面外的目標也拖得到
  //   opt.canDrag(id)        現在能不能拖
  //   opt.onStart(id)        開始拖（這裡不可以重畫道具列，手指正按著那一格）
  //   opt.onDrop(id, target) 放在目標上；回傳 true＝用上了（複本縮進目標），其他＝彈回道具格
  // 沒有移動超過 MOVE 像素就放開＝點一下，完全交給原本的 click。
  function dragItems(box, opt) {
    const MOVE = 8, LIFT = 34, EDGE = 36;
    let d = null;          // 拖曳中的狀態
    let swallowUntil = 0;  // 拖完後短時間內吃掉那一下 click（滑鼠在同一格放開時瀏覽器會補一個 click）

    function targetAt(x, y) {
      // 觸控時複本浮在手指上方：先看複本中心指到誰，再看手指本身
      const pts = d.touch ? [[x, y - LIFT], [x, y]] : [[x, y]];
      for (const [px, py] of pts) {
        const el = document.elementFromPoint(px, py);
        const t = el && el.closest && el.closest(opt.targets);
        if (t && t !== d.el) return t;
      }
      return null;
    }
    function setOver(t) {
      if (d && d.over === t) return;
      if (d && d.over) d.over.classList.remove('plOver');
      if (d) d.over = t;
      if (t) t.classList.add('plOver');
      if (d && d.ghost) d.ghost.classList.toggle('plOnTarget', !!t);
    }
    function place() {
      d.ghost.style.transform = `translate3d(${d.x - 30}px, ${d.y - 30}px, 0)`;
      setOver(targetAt(d.x, d.y));
    }
    function start() {
      d.moved = true;
      const g = document.createElement('div');
      g.className = 'plGhost' + (d.touch ? ' plTouch' : '');
      const img = d.el.querySelector('img');
      if (img) { const c = img.cloneNode(); c.draggable = false; g.append(c); }
      document.body.append(g);
      d.ghost = g;
      d.el.classList.add('plLifted');
      document.body.classList.add('plDragging');
      if (opt.onStart) opt.onStart(d.id);
      d.raf = requestAnimationFrame(edgeScroll);
    }
    // 手指停在場景外框的左右邊緣超過一下下，就幫忙捲過去
    function edgeScroll(now) {
      if (!d || !d.moved) return;
      const sc = opt.scroller;
      if (sc && sc.scrollWidth > sc.clientWidth + 1) {
        const r = sc.getBoundingClientRect();
        const inY = d.y > r.top && d.y < r.bottom;
        const dir = !inY ? 0 : d.x < r.left + EDGE ? -1 : d.x > r.right - EDGE ? 1 : 0;
        if (!dir) d.edgeAt = 0;
        else if (!d.edgeAt) d.edgeAt = now;
        else if (now - d.edgeAt > 220) { const before = sc.scrollLeft; sc.scrollLeft += dir * 8; if (sc.scrollLeft !== before) setOver(targetAt(d.x, d.y)); }
      }
      d.raf = requestAnimationFrame(edgeScroll);
    }
    function cleanup(cur) {
      cancelAnimationFrame(cur.raf);
      if (cur.over) cur.over.classList.remove('plOver');
      document.body.classList.remove('plDragging');
    }
    function drop(cur, ghost) {
      ghost.remove();
      box.querySelectorAll('.plLifted').forEach((el) => el.classList.remove('plLifted'));
    }

    box.addEventListener('pointerdown', (e) => {
      const el = e.target.closest && e.target.closest('.item');
      if (!el || !el.dataset.id || e.button > 0 || d) return;
      if (opt.canDrag && !opt.canDrag(el.dataset.id)) return;
      d = { id: el.dataset.id, el, pid: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse', moved: false, over: null };
    });
    addEventListener('pointermove', (e) => {
      if (!d || e.pointerId !== d.pid) return;
      if (!d.moved) {
        if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < MOVE) return;
        start();
      }
      if (e.cancelable) e.preventDefault();
      d.x = e.clientX; d.y = e.clientY;
      place();
    }, { passive: false });
    addEventListener('pointerup', (e) => {
      if (!d || e.pointerId !== d.pid) return;
      const cur = d;
      if (!cur.moved) { d = null; return; }
      d.x = e.clientX; d.y = e.clientY; place();
      const target = cur.over, ghost = cur.ghost;
      cleanup(cur); d = null;
      swallowUntil = Date.now() + 400;
      let used = false;
      if (target && opt.onDrop) { try { used = opt.onDrop(cur.id, target) === true; } catch (err) { console.error(err); } }
      // onDrop 可能已經重畫道具列：找「現在」的那一格
      const slot = [...box.querySelectorAll('.item')].find((el) => el.dataset.id === cur.id);
      const from = { x: cur.x - 30, y: cur.y - 30 };
      if (used || !slot) {
        // 用上了（或道具被用掉了）：複本縮進目標裡
        const to = target && target.isConnected ? mid(target) : { x: cur.x, y: cur.y - (cur.touch ? LIFT : 0) };
        box.querySelectorAll('.plLifted').forEach((el) => el.classList.remove('plLifted'));
        after(anim(ghost, [
          { transform: `translate3d(${from.x}px, ${from.y}px, 0) scale(1)`, opacity: 1 },
          { transform: `translate3d(${to.x - 30}px, ${to.y - 30 + (cur.touch ? LIFT : 0)}px, 0) scale(.3)`, opacity: 0 },
        ], { duration: 200, easing: 'ease-in' }), () => drop(cur, ghost));
      } else {
        // 放錯／放在空白處：彈回道具格
        slot.classList.add('plLifted');
        const to = mid(slot);
        ghost.classList.add('plBack');
        after(anim(ghost, [
          { transform: `translate3d(${from.x}px, ${from.y}px, 0)` },
          { transform: `translate3d(${to.x - 30}px, ${to.y - 30}px, 0)` },
        ], { duration: 260, easing: 'cubic-bezier(.3, 1.45, .5, 1)' }), () => drop(cur, ghost));
      }
    });
    const cancel = () => { if (!d) return; const cur = d; d = null; if (cur.moved) { cleanup(cur); drop(cur, cur.ghost); } };
    addEventListener('pointercancel', (e) => { if (d && e.pointerId === d.pid) cancel(); });
    addEventListener('blur', cancel);
    box.addEventListener('click', (e) => { if (Date.now() < swallowUntil) { e.stopPropagation(); e.preventDefault(); } }, true);
    // 圖片不要被瀏覽器當成「拖圖片」或長按存圖
    box.addEventListener('dragstart', (e) => e.preventDefault());
    box.addEventListener('contextmenu', (e) => { if (e.target.closest && e.target.closest('.item')) e.preventDefault(); });
    return { get active() { return !!(d && d.moved); } };
  }

  // ---------- 2. 密碼輪：上下滑動 ----------
  // wheel(win, opt)：win 是滾輪的小窗，裡面有一條 .plStrip（中間那格是目前的值；上一個／下一個由 CSS 用
  // data-prev／data-next 畫出來，所以 win.textContent 永遠只有目前的值）。
  //   opt.count   一共幾個值（0～count-1，頭尾相接）
  //   opt.get()   目前的值
  //   opt.set(v)  換成 v（要順便把 .plStrip 的字換掉）；每滾過一格呼叫一次
  //   opt.onTick  每滾過一格（播喀一聲）
  // 往上滑＝下一個值（和 ▲ 按鈕同方向）；放開後帶一點慣性、最後吸附到最近的一格。滑鼠滾輪也可以。
  // 回傳 { step(d), tap() }：給「點一下轉一格」用，連同滾動動畫一起做。
  function wheel(win, opt) {
    const strip = win.querySelector('.plStrip');
    if (!strip) return null;
    const n = opt.count;
    let off = 0, vel = 0, raf = 0, lastT = 0, drag = null, swallowUntil = 0, lastWheel = 0;
    const cell = () => strip.offsetHeight || 52;
    const paint = () => { strip.style.transform = off ? `translate3d(0, ${off.toFixed(1)}px, 0)` : ''; };
    const bump = (d) => { opt.set(((opt.get() + d) % n + n) % n); if (opt.onTick) opt.onTick(); };
    // 滑過半格就換值，位移扣回一格（畫面上看起來是連續的）
    function settle() {
      const c = cell();
      while (off < -c / 2) { off += c; bump(1); }
      while (off > c / 2) { off -= c; bump(-1); }
    }
    function loop(t) {
      const dt = lastT ? Math.min(34, t - lastT) : 16; lastT = t;
      if (vel) {
        // 慣性：每毫秒速度剩 0.9928 倍，快甩一下大約多滾四格
        off += vel * dt; vel *= Math.pow(0.9928, dt); settle();
        if (Math.abs(vel) < 0.12) vel = 0;
      } else {
        off *= Math.pow(0.82, dt / 16);
        if (Math.abs(off) < 0.5) { off = 0; paint(); raf = 0; return; }
      }
      paint(); raf = requestAnimationFrame(loop);
    }
    function run() {
      if (reduced()) { vel = 0; off = 0; paint(); return; }
      if (!raf) { lastT = 0; raf = requestAnimationFrame(loop); }
    }
    function step(d) {
      const c = cell();
      if (vel) { vel = 0; off = 0; }
      bump(d);
      off = clamp(off + d * c, -c, c); // 舊的值先留在中間，再滾到新的值
      paint(); run();
    }
    win.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || drag) return;
      vel = 0; if (Math.abs(off) > cell() / 2) off = 0; // 按住正在轉的滾輪＝讓它停下來
      drag = { id: e.pointerId, y: e.clientY, t: e.timeStamp, moved: 0, v: 0 };
      try { win.setPointerCapture(e.pointerId); } catch { /* 舊瀏覽器沒有也沒關係 */ }
    });
    win.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dy = e.clientY - drag.y, dt = Math.max(1, e.timeStamp - drag.t);
      drag.y = e.clientY; drag.t = e.timeStamp; drag.moved += Math.abs(dy);
      drag.v = drag.v * 0.5 + (dy / dt) * 0.5;
      if (drag.moved < 4) return; // 手指只是按著、微微抖動不算
      off += dy; settle(); paint();
      if (e.cancelable) e.preventDefault();
    });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag; drag = null;
      if (d.moved >= 4) {
        swallowUntil = Date.now() + 350;
        vel = e.timeStamp - d.t > 90 ? 0 : clamp(d.v, -2.2, 2.2); // 停住才放開就不帶慣性
        if (Math.abs(vel) < 0.25) vel = 0;
      }
      run();
    };
    win.addEventListener('pointerup', end);
    win.addEventListener('pointercancel', end);
    win.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (!e.deltaY || Date.now() - lastWheel < 80) return;
      lastWheel = Date.now(); step(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });
    return {
      step,
      // 點一下：如果這一下其實是剛滑完放開，就不算
      tap(d) { if (Date.now() < swallowUntil) return; step(d); },
    };
  }

  // ---------- 3. 手電筒：在黑漆漆的地方照來照去 ----------
  // beam(panel, opt)：panel 是一塊全黑的區域（.plDark），裡面的東西平常看不到；手指按住移動（滑鼠是移過去）就有一圈光跟著走，
  // 光圈的位置寫在 panel 的 CSS 變數 --plx／--ply，暗幕由 prologue.css 畫。
  //   opt.target     要找的那個元素（在 panel 裡）
  //   opt.onFound()  光圈在 target 上停夠久就呼叫一次
  //   opt.hold       要停多久（毫秒，預設 380）
  // 鍵盤：焦點在 panel 上時用方向鍵移動光圈。
  // 回傳 { reveal() }：自動把光移到 target 上（給「幫我照」按鈕、不方便拖的人用）。
  function beam(panel, opt) {
    const R = 60, HOLD = opt.hold || 380;
    let x = 0, y = 0, found = false, holdTimer = 0, offTimer = 0, moving = 0;
    const rect = () => panel.getBoundingClientRect();
    function hit() {
      if (found || !panel.isConnected) return;
      found = true; panel.classList.add('plFound', 'plLit');
      clearTimeout(offTimer);
      if (opt.onFound) opt.onFound();
    }
    function put(nx, ny) {
      const r = rect();
      x = clamp(nx, 0, r.width); y = clamp(ny, 0, r.height);
      panel.style.setProperty('--plx', `${x.toFixed(1)}px`); panel.style.setProperty('--ply', `${y.toFixed(1)}px`);
      panel.classList.add('plLit'); clearTimeout(offTimer);
      if (found || !opt.target) return;
      const t = opt.target.getBoundingClientRect();
      const on = Math.hypot(t.left + t.width / 2 - r.left - x, t.top + t.height / 2 - r.top - y) < R * 0.62;
      opt.target.classList.toggle('plSeen', on);
      if (!on) { clearTimeout(holdTimer); holdTimer = 0; } else if (!holdTimer) holdTimer = setTimeout(hit, HOLD);
    }
    // 手一放開（或滑鼠離開）光就暗下來
    const dim = () => { if (found) return; clearTimeout(holdTimer); holdTimer = 0; clearTimeout(offTimer); offTimer = setTimeout(() => panel.classList.remove('plLit'), 500); };
    const at = (e) => { const r = rect(); put(e.clientX - r.left, e.clientY - r.top); };
    panel.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      cancelAnimationFrame(moving);
      try { panel.setPointerCapture(e.pointerId); } catch { /* 舊瀏覽器沒有也沒關係 */ }
      const lit = panel.classList.contains('plLit');
      at(e);
      // 光已經照著它的時候點下去（滑鼠照到後按一下）：不用再等
      if (lit && e.pointerType === 'mouse' && opt.target && opt.target.classList.contains('plSeen')) hit();
    });
    panel.addEventListener('pointermove', (e) => {
      // 滑鼠：移過去就照；手指：按著才照
      if (e.pointerType === 'mouse' || e.pressure > 0 || e.buttons) { at(e); if (e.cancelable) e.preventDefault(); }
    });
    panel.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') dim(); });
    panel.addEventListener('pointercancel', dim);
    panel.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') dim(); });
    panel.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d) return;
      e.preventDefault();
      const r = rect();
      if (!panel.classList.contains('plLit')) { x = 24; y = r.height / 2; }
      put(x + d[0] * 26, y + d[1] * 26);
    });
    panel.addEventListener('blur', dim);
    function reveal() {
      if (found || !opt.target) return;
      const r = rect(), t = opt.target.getBoundingClientRect();
      const tx = t.left + t.width / 2 - r.left, ty = t.top + t.height / 2 - r.top;
      if (!panel.classList.contains('plLit')) { x = 24; y = r.height / 2; }
      const x0 = x, y0 = y, t0 = performance.now(), ms = reduced() ? 1 : 900;
      const go = (now) => {
        if (found || !panel.isConnected) return;
        const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
        put(x0 + (tx - x0) * e, y0 + (ty - y0) * e);
        if (k < 1) moving = requestAnimationFrame(go);
      };
      moving = requestAnimationFrame(go);
    }
    return { reveal, get found() { return found; } };
  }

  // ---------- 4. 篩子：按住左右搖 ----------
  // shaker(area, handle, opt)：在 area 裡按住左右移動，handle（篩子）跟著手指走；每「來回一下」算搖一下，沙粒從篩子底下掉下來。
  //   opt.need        搖幾下算篩完一輪（預設 4）
  //   opt.onSwing(n)  每搖一下（n＝這一輪的第幾下）
  //   opt.onDone()    搖滿一輪；回傳 false 表示不用再搖了，之後不再反應
  //   opt.grains      沙粒要放進哪個元素（蓋在 area 上的一層）
  // 鍵盤：焦點在 area 上時，左右方向鍵輪流按也算搖。
  function shaker(area, handle, opt) {
    const NEED = opt.need || 4, SWING = 26, MAXX = 84;
    let d = null, off = 0, n = 0, dead = false, lastKey = '';
    function paint(spring) {
      handle.style.transition = spring && !reduced() ? 'transform .3s cubic-bezier(.3, 1.5, .5, 1)' : 'none';
      handle.style.transform = `translate3d(${off.toFixed(1)}px, 0, 0) rotate(${(off / MAXX * 9).toFixed(1)}deg)`;
    }
    function grains() {
      const layer = opt.grains;
      if (!layer || reduced() || !layer.animate) return;
      const a = area.getBoundingClientRect(), h = handle.getBoundingClientRect();
      const cx = h.left + h.width / 2 - a.left, top = h.top + h.height * 0.62 - a.top, fall = Math.max(40, a.height - top - 30);
      for (let i = 0; i < 9; i++) {
        const g = document.createElement('i');
        g.className = 'plGrain';
        g.style.left = `${(cx + (Math.random() - 0.5) * h.width * 0.55).toFixed(1)}px`; g.style.top = `${top.toFixed(1)}px`;
        layer.append(g);
        const dx = (Math.random() - 0.5) * 24, ms = 380 + Math.random() * 260;
        const an = g.animate([{ transform: 'translate3d(0, 0, 0)', opacity: 1 }, { transform: `translate3d(${dx.toFixed(1)}px, ${fall.toFixed(1)}px, 0)`, opacity: 0.2 }], { duration: ms, delay: Math.random() * 90, easing: 'cubic-bezier(.4, 0, .9, .6)', fill: 'both' });
        an.onfinish = an.oncancel = () => g.remove();
      }
    }
    function swing() {
      if (dead) return;
      area.classList.remove('plIdle');
      n++; grains();
      if (opt.onSwing) opt.onSwing(n);
      if (n >= NEED) { n = 0; if (opt.onDone && opt.onDone() === false) { dead = true; release(); } }
    }
    function release() { d = null; off = 0; paint(true); area.classList.remove('plHeld'); }
    area.addEventListener('pointerdown', (e) => {
      if (dead || e.button > 0 || d) return;
      if (e.target.closest && e.target.closest('button, a')) return;
      d = { id: e.pointerId, x: e.clientX, base: off, dir: 0, ext: e.clientX };
      area.classList.add('plHeld'); area.classList.remove('plIdle');
      try { area.setPointerCapture(e.pointerId); } catch { /* 舊瀏覽器沒有也沒關係 */ }
    });
    area.addEventListener('pointermove', (e) => {
      if (!d || e.pointerId !== d.id) return;
      if (e.cancelable) e.preventDefault();
      off = clamp(d.base + e.clientX - d.x, -MAXX, MAXX); paint(false);
      const x = e.clientX;
      if (!d.dir) { if (Math.abs(x - d.ext) >= 6) { d.dir = Math.sign(x - d.ext); d.ext = x; } return; }
      if ((x - d.ext) * d.dir > 0) { d.ext = x; return; }           // 同方向繼續走：記下走到多遠
      if ((d.ext - x) * d.dir >= SWING) { d.dir = -d.dir; d.ext = x; swing(); } // 往回走夠遠：算搖一下
    });
    const up = (e) => { if (d && e.pointerId === d.id) release(); };
    area.addEventListener('pointerup', up);
    area.addEventListener('pointercancel', up);
    area.addEventListener('keydown', (e) => {
      if (dead || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.repeat) return;
      e.preventDefault();
      off = e.key === 'ArrowLeft' ? -40 : 40; paint(true);
      setTimeout(() => { if (!d) { off = 0; paint(true); } }, 160);
      if (e.key !== lastKey) { lastKey = e.key; swing(); }
    });
    return { get count() { return n; }, get dead() { return dead; } };
  }

  // ---------- 5. 場景動態 ----------
  // ambient(fx)：在場景上的動態層放燈籠的光、月暈、星星、茶的熱氣、轉動的電扇、風、飄在光裡的灰塵。
  // 位置用場景圖的座標（寬 1000、高 622），換成百分比，場景縮放或左右捲動都會跟著；全部不擋點擊。
  function ambient(fx) {
    if (!fx || fx.dataset.on) return; fx.dataset.on = '1';
    const at = (cls, x, y, w, delay) => {
      const d = document.createElement('i'); d.className = cls;
      d.style.cssText = `left:${(x / 10).toFixed(2)}%;top:${(y / 6.22).toFixed(2)}%;width:${(w / 10).toFixed(2)}%;${delay != null ? `animation-delay:${delay}s;` : ''}`;
      fx.appendChild(d); return d;
    };
    [[743, 0], [801, 1.3], [860, 0.6], [919, 2.1]].forEach(([x, d]) => at('plLantern', x, 52, 84, -d));
    at('plMoon', 646, 47, 110);
    [[603, 112], [641, 152], [676, 98], [618, 176], [728, 118], [772, 152], [795, 104], [912, 128], [940, 150]].forEach(([x, y], i) => at('plStar', x, y, 5, -(i * 0.7)));
    [0, 1.2, 2.4].forEach((d, i) => at('plSteam', 174 + i * 5, 268, 15, -d));
    at('plFan', 336, 290, 92);
    [0, 1.5].forEach((d, i) => at('plWind', 404, 272 + i * 30, 74, -d));
    [[120, 420], [430, 180], [520, 330], [700, 300], [250, 520], [880, 260]].forEach(([x, y], i) => at('plMote', x, y, 4, -(i * 2.3)));
  }

  // ---------- 6. 點場景的回饋 ----------
  // taps(box, fx, opt)：點到的地方起一圈漣漪；點在空白處，可以點的東西會亮一下外框（手機沒有滑鼠移過去的提示）。
  //   opt.canPeek()  現在要不要亮外框
  function taps(box, fx, opt) {
    if (!box || !fx) return;
    let t = 0;
    box.addEventListener('click', (e) => {
      const r = fx.getBoundingClientRect();
      if (!reduced()) {
        const d = document.createElement('i'); d.className = 'plRipple';
        d.style.left = `${e.clientX - r.left}px`; d.style.top = `${e.clientY - r.top}px`;
        fx.appendChild(d); setTimeout(() => d.remove(), 650);
      }
      if (e.target.closest && e.target.closest('.hot')) return;
      if (opt && opt.canPeek && !opt.canPeek()) return;
      const scene = box.querySelector('svg'); if (!scene) return;
      scene.classList.add('plPeek'); clearTimeout(t); t = setTimeout(() => scene.classList.remove('plPeek'), 1200);
    });
  }

  // ---------- 7. 拿到道具 ----------
  // gain(slot)：道具先在畫面中間放大亮相，再飛進道具欄的那一格（slot）。連續拿到兩樣會錯開。
  let gainAt = 0;
  function gain(slot) {
    if (!slot) return;
    const img = slot.querySelector('img'), id = slot.dataset.id, box = slot.parentNode;
    if (reduced() || !img || !document.body.animate) return;
    const now = performance.now(), wait = Math.max(0, gainAt - now); gainAt = now + wait + 380;
    const g = document.createElement('img'); g.className = 'plFly'; g.alt = ''; g.src = img.src; g.style.visibility = 'hidden';
    document.body.appendChild(g);
    setTimeout(() => {
      // 飛到「現在」那一格的位置（道具欄可能已經重畫過）
      const cur = (box && box.querySelector(`[data-id="${id}"]`)) || slot, r = cur.getBoundingClientRect();
      if (!r.width) { g.remove(); return; }
      const size = Math.min(128, Math.round(innerWidth * 0.3)), cx = innerWidth / 2 - size / 2, cy = innerHeight * 0.4 - size / 2;
      g.style.width = g.style.height = `${size}px`; g.style.visibility = '';
      const a = g.animate([
        { transform: `translate(${cx}px, ${cy}px) scale(.3) rotate(-10deg)`, opacity: 0 },
        { transform: `translate(${cx}px, ${cy}px) scale(1.1) rotate(3deg)`, opacity: 1, offset: 0.2 },
        { transform: `translate(${cx}px, ${cy}px) scale(1) rotate(0deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${r.left + r.width / 2 - size / 2}px, ${r.top + r.height / 2 - size / 2}px) scale(${(r.width / size * 0.7).toFixed(3)}) rotate(0deg)`, opacity: 0.85 },
      ], { duration: 980, easing: 'cubic-bezier(.3, .7, .3, 1)' });
      a.onfinish = a.oncancel = () => {
        g.remove();
        const land = box && box.querySelector(`[data-id="${id}"]`);
        if (land) anim(land, [{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
      };
    }, wait);
  }

  // ---------- 8. 通關：金沙灑下來 ----------
  // shower(box)：在 box（通關畫面）裡從上面灑一陣金色的沙粒，只灑一次。
  function shower(box, n) {
    if (!box || reduced() || !box.animate) return;
    const layer = document.createElement('div'); layer.className = 'plShower'; layer.setAttribute('aria-hidden', 'true'); box.appendChild(layer);
    const H = box.clientHeight || innerHeight; let left = n || 46;
    for (let i = 0; i < (n || 46); i++) {
      const d = document.createElement('i'), size = 4 + Math.random() * 7, drift = (Math.random() - 0.5) * 90;
      d.style.cssText = `left:${(Math.random() * 100).toFixed(1)}%;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;background:${['#ffd54a', '#ffecb3', '#f6c453', '#fff6b0'][i % 4]};`;
      layer.appendChild(d);
      const a = d.animate([
        { transform: 'translate3d(0, -20px, 0) rotate(0deg)', opacity: 0 },
        { opacity: 1, offset: 0.1 },
        { transform: `translate3d(${drift.toFixed(0)}px, ${H + 30}px, 0) rotate(${(Math.random() * 540).toFixed(0)}deg)`, opacity: 0.9 },
      ], { duration: 1700 + Math.random() * 1500, delay: Math.random() * 1300, easing: 'cubic-bezier(.3, .2, .6, 1)', fill: 'backwards' });
      a.onfinish = a.oncancel = () => { d.remove(); if (--left <= 0) layer.remove(); };
    }
  }

  // ---------- 9. 起始引導：手指指著現在要點的東西 ----------
  // pointer(box, scroller) 回傳 show(g)：g＝{ hot: 房間裡哪一樣東西, say: 一句話 }，沒有就收起來。可以一直叫，一樣的就不重做。
  // 位置用場景座標換成百分比，跟著場景縮放、左右捲；換到新的東西時，在畫面外就先捲過去。不擋點擊，想先點別的也可以。
  function pointer(box, scroller) {
    if (!box) return () => {};
    const ring = document.createElement('div'); ring.id = 'plGuide'; ring.hidden = true;
    ring.innerHTML = '<b aria-hidden="true">👆</b><span role="status"></span>';
    box.append(ring);
    let key = '';
    return (g) => {
      const k = g ? `${g.hot}|${g.say}` : '';
      if (k === key) return;
      key = k; ring.hidden = !g;
      if (!g) return;
      const svg = box.querySelector('svg'), V = svg.viewBox.baseVal, r = box.querySelector(`[data-hot="${g.hot}"]`).getBBox();
      const pc = (v, all) => `${(v / all * 100).toFixed(2)}%`, mid = (r.x + r.width / 2) / V.width;
      Object.assign(ring.style, { left: pc(r.x, V.width), top: pc(r.y, V.height), width: pc(r.width, V.width), height: pc(r.height, V.height) });
      ring.className = mid < 0.25 ? 'plLeft' : mid > 0.75 ? 'plRight' : ''; // 靠邊的東西，那句話往房間裡面伸，不會被切掉
      ring.lastChild.textContent = g.say;
      const behavior = reduced() ? 'auto' : 'smooth';
      if (scroller && scroller.scrollWidth > scroller.clientWidth + 1) scroller.scrollTo({ left: mid * box.offsetWidth - scroller.clientWidth / 2, behavior });
      // 橫拿手機時房間比畫面高：整頁也捲一點，讓亮框整個看得到
      const b = ring.getBoundingClientRect(), down = b.bottom + 14 - innerHeight, up = b.top - 60;
      if (down > 0 || up < 0) scrollBy({ top: down > 0 ? down : up, behavior });
    };
  }

  window.PFx = {
    get reduced() { return reduced(); },
    dragItems, wheel, beam, shaker, ambient, taps, gain, shower, pointer,
  };
})();
