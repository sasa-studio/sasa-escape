// 共用手感：讓畫面「有反應」的一層。序章與 24 章共用——各章由 common/polish.js 動態載入，序章在 index.html 直接載入。
// 只加表現、不碰遊戲狀態：只靠「觀察畫面（DOM）」和「包裝 Sfx.play」運作，各章不用為它改任何程式。
// 樣式在 common/feel.css；class 與 keyframes 一律 feel- 開頭。
//
// ── 有哪些效果（括號裡是開關名字）──────────────────────────────────────────
//  1. 對話逐字顯示（type）：#dlgText 換句時把每個字包成 <span class="feel-ch">，用 animation-delay 依序浮現。
//     #dlgText.textContent 隨時都是整句完整文字。速度看下面的 CHAR_MS／PAUSE／MAX_MS。
//     ・說話聲（talk）：逐字時每三個字左右一聲很輕的短音（Sfx.talk），音高依 #dlgName 的名字固定（VOICE 表＋window.FeelVoice）；括號旁白不出聲。
//     ・點一下先補完（tap）：真人點對話時，這句還沒顯示完 → 先整句顯示完、不換句；已顯示完 → 照常換句。
//       程式呼叫的 .click()（略過鈕、一個人玩的自動跳句）一律直接換句。
//       自動化環境（navigator.webdriver）預設不攔點擊；測試要驗這個行為時在頁面程式執行前設 window.__feelTap = true。
//     ・Enter／空白鍵（keys）：對話顯示時等同點一下對話（焦點在輸入框、按鈕、連結上時不攔）。
//     ・「點一下繼續 ▸」（.dlgNext）在整句顯示完後才出現，並輕輕晃動。
//  2. 過關蓋章（stamp）：#stageBar 的完成格數剛好多一格時，畫面中央蓋一個「解開了！」大字章（約 1.1 秒、不擋操作），配一聲蓋章聲（Sfx 的 stamp）。
//     重新整理接回進度、最後一關通關（通關畫面另有大慶祝）都不蓋；一個人玩時只有輪到的那一格蓋。
//  3. 答錯抖一下（shake）：Sfx.play('bad') 時 #stage（序章是打開中的特寫或場景）左右抖一下、邊緣閃淡紅；'rattle' 只小抖、不閃紅。
//  4. 按壓回饋（寫在 feel.css）：按鈕、角色鈕、對話框按下時微縮。
//  5. 換關進場（enter）：關卡往前一關時 #stage 整塊淡入上滑一次。
//     換關回頂（top）：同時把畫面捲回最上面，新一關的標題和目標才看得到（不然會停在上一關捲到的位置）。
//     一個人玩「同時看」時每格只有半個螢幕高，改成把關卡標題捲到最上面（頂列先讓出去），線索和機關才擠得進來。
//     對準機關（aim）：手機上頂列＋場景圖＋標題就佔掉半個畫面，要按的東西常在畫面外。進到新的一關、開場劇情講完
//     （對話框關掉）的那一刻，如果關卡框還有一截在畫面下面，就把畫面往下帶到剛好看得到整個關卡框；
//     最多只帶到「關卡標題在畫面最上面」，標題和目標一定看得到。劇情還在講的時候不動（先看場景圖）；
//     玩家自己捲過畫面就不動；一關只帶一次。真人看到的是滑過去，自動化環境（navigator.webdriver）是立刻到位
//     （測試量座標才不會量到滑到一半的位置）；測試要驗滑動時在頁面程式執行前設 window.__feelGlide = true。
//  6. 卡住提醒（nudge）：遊戲中畫面約 90 秒完全沒變化（計時數字不算）時，「💡 提示」按鈕輕輕晃動發光，畫面一有變化或按了提示就停。
//     提示鈕不在畫面上（畫面捲下來了）時，另外用上方的小條講一聲「最上面有提示可以問」。
//  7. 密碼輪用滑的（wheel）：在密碼輪（.wheel，裡面是 ▲、.v、▼）上按住上下滑，每滑過一格等於按一次 ▲／▼，數字跟著手指動；
//     只按 ▲▼ 時新的數字也會滾進來。
//  8. 夥伴剛剛做了什麼（note）：聊天欄（#chatLog）多出一行、而且不是自己剛剛的操作造成的 → 在畫面上方用小條顯示幾秒。
//     各章把「誰試了什麼、結果如何」只寫在最下面的聊天欄，手機上常在畫面外；夥伴打的字也會顯示。一個人玩不顯示（最下面本來就有紀錄條）。
//  9. 亂猜要等一下（cool）：只有幾個選項、可以一個一個試的關（各章自己標，見下一行），答錯後這一關的按鈕會暫停幾秒
//     （同一關第 1 次 2 秒、第 2 次 4 秒、之後 6 秒），上方提示「先跟夥伴確認一下」。換關就歸零。
//     只擋真人的點擊；程式呼叫的 .click() 不擋。哪幾關要等：該章 index.html 的 <html data-feel-guess="1 4">（關卡編號）。
//
// ── 怎麼關掉或調整 ──────────────────────────────────────────────────
//  ・整頁關掉某幾項：<html data-feel-off="talk tap">（空白分隔開關名字），或在 feel.js 載入前設 window.FeelOff = 'talk tap'。
//  ・執行中開關：Feel.set('talk', false)。目前狀態看 Feel.opt。
//  ・使用者的系統設定「減少動態效果」（prefers-reduced-motion）開著時：不逐字、不出說話聲，其餘動畫關掉或簡化。
//  ・速度、音高等數字集中在這個檔案最上面的常數；外觀（顏色、大小、動畫曲線）改 feel.css。
//
// ── 對外介面 window.Feel ─────────────────────────────────────────────
//  Feel.typing          目前是否有一句對話正在逐字（true／false）
//  Feel.finish()        把正在逐字的那一句立刻整句顯示完；回傳 true 表示剛剛還在逐字（呼叫的人這一下就不要換句）
//  Feel.stamp(文字)      蓋一個大字章（不給文字就是「解開了！」）；各章想在別的時機慶祝可以自己呼叫
//  Feel.shake(元素, 種類)  讓某個元素抖一下；種類 'small' 是小抖。不給元素就抖目前的關卡畫面
//  Feel.settle(慢慢捲)   把畫面捲回這一關的開頭（一個人玩切換「同時看」時 polish.js 會呼叫）
//  Feel.voiceOf(名字)     這個角色說話聲的音高（Hz）
//  Feel.note(文字, 是聊天)  在畫面上方顯示一個幾秒的小條（各章想自己提示夥伴的動作時可以呼叫）
//  Feel.set(名字, 開關)   開關某個效果；Feel.opt 是目前的開關表
(function () {
  'use strict';
  if (window.Feel && window.Feel.version) return; // 不小心載入兩次：只生效一次

  // ---------- 可以調的數字 ----------
  const CHAR_MS = 28;   // 每個字隔多久出現
  const MAX_MS = 2200;  // 整句最久多久顯示完；超過就等比例加速
  const FADE_MS = 140;  // 每個字淡入的時間（要和 feel.css 的 feel-ch-in 一致）
  // 標點後面稍停（毫秒）。連續的標點（「……」「？！」「。」+ 下引號）只在最後一個後面停一次
  const PAUSE = { '，': 110, '、': 90, '；': 130, '：': 110, '。': 190, '！': 190, '？': 190, '…': 150, '—': 90, '～': 90, ',': 90, ';': 110, ':': 90, '.': 150, '!': 150, '?': 150, '\n': 150 };
  const CLOSERS = '」』）》〉】〕”’)]"\''; // 收尾的引號、括號：跟著前面的標點一起出現，停頓放在它後面
  const TALK_GAP_MS = 80; // 兩聲說話聲最少隔多久（正常速度下大約每三個字一聲）
  // 每個角色說話聲的音高（Hz）。沒列到的名字用名字算出一個固定的音高。
  // 這個檔會同步到公開站（只有序章），所以這裡只寫序章出場的角色；
  // 其他角色由載入這個檔的那一頁在載入前給 window.FeelVoice = { 名字: 音高 }（各章是 common/polish.js 的 loadFeel 給）。
  const VOICE = Object.assign({ 沙沙: 523, 嘎嘎: 494, 米米: 659, 呼嚕: 247, 呱滴: 294, 你: 440 }, window.FeelVoice || {});
  const VOICE_SCALE = [262, 294, 330, 392, 440, 523, 587, 659]; // 沒列到的名字從這幾個音裡挑

  const $ = (s, r = document) => r.querySelector(s);
  const reduceMq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const calm = () => !!(reduceMq && reduceMq.matches); // 使用者要求減少動態效果
  const now = () => performance.now();

  // ---------- 開關 ----------
  const opt = { type: true, talk: true, tap: true, keys: true, stamp: true, shake: true, enter: true, top: true, nudge: true, wheel: true, note: true, cool: true, aim: true };
  String(document.documentElement.dataset.feelOff || '').concat(' ', window.FeelOff || '').split(/[\s,]+/).forEach((k) => { if (k in opt) opt[k] = false; });
  // 真人模式：要不要攔「這句還沒顯示完」時的點擊。自動化環境預設不攔；window.__feelTap 可以強制開或關
  const realTap = () => (window.__feelTap != null ? !!window.__feelTap : !navigator.webdriver);

  // 樣式檔載入了沒（feel.css 裡的 :root { --feel-ready: 1 }）。各章是用程式同時加上 css 和 js，css 可能晚一點才到；
  // 樣式還沒到之前不做需要樣式的效果（不然字會先整句出現、樣式一到又消失重播）。
  let cssOk = false;
  const cssReady = () => cssOk || (cssOk = getComputedStyle(document.documentElement).getPropertyValue('--feel-ready').trim() === '1');
  (function ensureCss() {
    if ($('link[href*="common/feel.css"]')) return;
    const me = document.currentScript && document.currentScript.src;
    if (!me) return;
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = me.replace(/feel\.js(?=$|\?)/, 'feel.css'); document.head.append(l);
  })();

  // ===================== 1. 對話逐字 =====================
  const seg = window.Intl && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  const letters = (s) => (seg ? Array.from(seg.segment(s), (x) => x.segment) : Array.from(s)); // 一個「字」＝一個字素（表情符號不會被切開）

  const T = { on: false, until: 0, doneTimer: 0, talkTimer: 0, t0: 0, blips: [], bi: 0, pitch: 0, leave: null };
  let dlg = null, dlgText = null, dlgMo = null;
  const typing = () => T.on && now() < T.until;

  // 名字 → 固定的音高
  function voiceOf(name) {
    if (VOICE[name]) return VOICE[name];
    let h = 0; for (const c of name) h = (h * 31 + c.codePointAt(0)) >>> 0;
    return VOICE_SCALE[h % VOICE_SCALE.length];
  }
  // 還沒包成 span 的文字節點（各章剛換句時就是一個；之後若有章節用 innerHTML 帶 <b> 之類也找得到）
  function rawNodes(root) {
    const out = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (n.nodeValue && !(n.parentNode.classList && n.parentNode.classList.contains('feel-ch'))) out.push(n);
    }
    return out;
  }
  function stopTimers() { clearTimeout(T.doneTimer); clearTimeout(T.talkTimer); T.doneTimer = T.talkTimer = 0; }
  // 這句顯示完了（自然跑完，或被點一下補完）
  function done() {
    stopTimers(); T.on = false; T.until = 0;
    if (dlgText) { dlgText.classList.remove('feel-typing'); dlgText.classList.add('feel-all', 'feel-typed'); }
  }
  // 不在逐字狀態（對話關掉、或這句不逐字）：把標記清乾淨，「點一下繼續」照原樣顯示
  function idle() {
    stopTimers(); T.on = false; T.until = 0;
    if (dlgText) dlgText.classList.remove('feel-typing', 'feel-typed', 'feel-all');
  }
  function finish() {
    if (!typing()) { if (T.on) done(); return false; }
    done();
    return true;
  }
  function talkTick() {
    T.talkTimer = 0;
    if (!T.on) return;
    const t = now() - T.t0;
    let due = false;
    while (T.bi < T.blips.length && T.blips[T.bi] <= t + 6) { T.bi++; due = true; } // 計時器被拖慢時，落後的幾聲併成一聲
    if (due && !document.hidden && opt.talk && window.Sfx && typeof Sfx.talk === 'function') { try { Sfx.talk(T.pitch); } catch { /* 聲音失敗不影響對話 */ } }
    if (T.bi < T.blips.length) T.talkTimer = setTimeout(talkTick, Math.max(0, T.blips[T.bi] - (now() - T.t0)));
  }
  // 新的一句：把每個字包成 span，排好每個字出現的時間
  function type(nodes) {
    stopTimers();
    const spans = [];
    for (const n of nodes) {
      const frag = document.createDocumentFragment();
      for (const g of letters(n.nodeValue)) {
        const s = document.createElement('span'); s.className = 'feel-ch'; s.textContent = g;
        frag.append(s); spans.push(s);
      }
      n.replaceWith(frag);
    }
    // 每個字的出現時間：一個字 CHAR_MS，標點後面多停一下（測試可以用 window.__feelCharMs 把字放慢，整句上限 MAX_MS 不變）
    const step = +window.__feelCharMs > 0 ? +window.__feelCharMs : CHAR_MS;
    const mark = (c) => !!PAUSE[c] || CLOSERS.includes(c);
    const at = []; let t = 0, carry = 0;
    spans.forEach((s, i) => {
      at.push(t);
      const c = s.textContent, nx = i + 1 < spans.length ? spans[i + 1].textContent : '';
      const p = mark(c) ? Math.max(PAUSE[c] || 0, carry) : 0;
      if (!nx) return; // 最後一個字後面不用等
      if (mark(c) && mark(nx)) { carry = p; t += step; return; } // 後面還有標點或收尾符號：停頓往後帶，只停一次
      carry = 0;
      t += step + p;
    });
    const raw = (at.length ? at[at.length - 1] : 0) + FADE_MS;
    const k = raw > MAX_MS ? MAX_MS / raw : 1; // 很長的句子等比例加速
    spans.forEach((s, i) => { s.style.animationDelay = Math.round(at[i] * k) + 'ms'; });
    const total = Math.round(raw * k);
    // 說話聲：排在「有聲音的字」出現的時刻，兩聲至少隔 TALK_GAP_MS；括號旁白不出聲
    const text = spans.map((s) => s.textContent).join('').trim();
    const aside = /^[（(].*[）)]$/s.test(text);
    T.blips = []; T.bi = 0;
    if (opt.talk && !aside) {
      let last = -1e9;
      spans.forEach((s, i) => {
        const c = s.textContent, d = at[i] * k;
        if (mark(c) || !c.trim() || '「『（《〈【〔“‘(['.includes(c)) return;
        if (d - last >= TALK_GAP_MS) { T.blips.push(d); last = d; }
      });
      const who = $('#dlgName');
      T.pitch = voiceOf(who ? who.textContent.trim() : '');
    }
    dlgText.classList.remove('feel-all', 'feel-typed');
    dlgText.classList.add('feel-typing');
    if (dlgMo) dlgMo.takeRecords(); // 上面是自己改的，不要再回頭處理一次
    T.on = true; T.t0 = now(); T.until = T.t0 + total;
    T.doneTimer = setTimeout(done, total);
    if (T.blips.length) talkTick();
  }
  // 對話框有變化（換句、打開、關掉）：只看「現在」的樣子決定要做什麼。
  // 略過鈕會一口氣連點幾十下，這裡只會在最後被叫一次，所以不能假設每一句都會經過。
  function syncDialog() {
    if (!dlg || !dlgText) return;
    if (dlg.classList.contains('hidden')) { idle(); return; }
    const nodes = rawNodes(dlgText);
    if (!nodes.length) { if (!dlgText.textContent) idle(); return; } // 沒有新文字：維持現狀
    if (nodes[0] === T.leave) return; // feel.js 晚到時已經顯示中的那一句：保持原樣
    T.leave = null;
    if (!opt.type || calm() || !cssReady()) { T.leave = nodes[0]; idle(); return; } // 這句不逐字：文字留著原樣，之後也不回頭重播
    type(nodes);
  }
  function initDialog() {
    dlg = $('#dialog'); dlgText = $('#dlgText');
    if (!dlg || !dlgText) return;
    // 晚到：這時對話框已經開著、整句也早就顯示出來了。這一句不重播（不閃、不重來），從下一句開始逐字。
    if (!dlg.classList.contains('hidden') && dlgText.textContent) T.leave = rawNodes(dlgText)[0] || null;
    dlgMo = new MutationObserver(syncDialog);
    dlgMo.observe(dlgText, { childList: true, characterData: true, subtree: true });
    dlgMo.observe(dlg, { attributes: true, attributeFilter: ['class'] });

    // 真人點一下：這句還沒顯示完 → 先整句顯示完，這次點擊不往下傳（各章的處理不會收到）
    // 序章裡對話中點場景熱點或道具也會換句，所以一起算。
    addEventListener('click', (e) => {
      if (!e.isTrusted || !opt.tap || !typing() || !realTap()) return;
      if (dlg.classList.contains('hidden')) return;
      const el = e.target instanceof Element ? e.target : null;
      if (!el || el.closest('.dlgSkip')) return; // 「略過」照常
      if (!dlg.contains(el) && !el.closest('#scene .hot, #inventory .item')) return;
      e.stopImmediatePropagation(); e.preventDefault();
      finish();
    }, true);

    // 桌機：Enter／空白鍵＝點一下對話
    addEventListener('keydown', (e) => {
      if (!opt.keys || e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key !== 'Enter' && e.key !== ' ' && e.code !== 'Space') return;
      if (dlg.classList.contains('hidden')) return;
      // 焦點在輸入框、按鈕、連結上：那是在打字或操作那個元件，不攔。
      // 例外是「提示」鈕：用滑鼠按它叫出對話後焦點會留在上面，而對話開著時再按它本來就沒有作用。
      const a = document.activeElement;
      if (a && a !== document.body && a.id !== 'btnHint' && a.matches('input, textarea, select, button, a[href], summary, [contenteditable]:not([contenteditable="false"])')) return;
      // 對話被別的畫面蓋住（例如序章的選單）就不算
      const r = dlg.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!top || !dlg.contains(top)) return;
      e.preventDefault();
      if (opt.tap && realTap() && finish()) return;
      dlg.click();
    });
  }

  // 重播一個一次性的動畫 class（連續觸發也會從頭再來），播完自己拿掉
  function replay(el, cls, ms) {
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    clearTimeout(el['_' + cls]); el['_' + cls] = setTimeout(() => el.classList.remove(cls), ms);
  }

  // ===================== 2. 過關蓋章＋5. 換關進場 =====================
  const STAMP_MS = 1150; // 要和 feel.css 的 feel-stamp 一致
  let stampEl = null, stampTimer = 0;
  function stamp(text) {
    if (!cssReady()) return;
    if (window.Sfx && Sfx.hushed) return; // 一個人玩：只有輪到的那一格蓋
    if (stampEl) stampEl.remove();
    clearTimeout(stampTimer);
    const box = document.createElement('div'); box.className = 'feel-stamp'; box.setAttribute('aria-hidden', 'true');
    const b = document.createElement('b'); b.textContent = text || '解開了！'; box.append(b);
    document.body.append(box); stampEl = box;
    // 章「落下」的瞬間才出聲
    setTimeout(() => { try { if (window.Sfx) Sfx.play('stamp'); } catch { /* 聲音失敗不影響遊戲 */ } }, calm() ? 0 : 130);
    stampTimer = setTimeout(() => { box.remove(); if (stampEl === box) stampEl = null; }, STAMP_MS);
  }
  // ---------- 換關回頂＋對準機關 ----------
  const AIM_GAP = 8;  // 標題上面、關卡框下面各留多少空隙
  const AIM_MIN = 24; // 要帶的距離不到這麼多就不動（差一點點不值得動畫面）
  const dialogOpen = () => { const d = $('#dialog'); return !!d && !d.classList.contains('hidden'); };
  const shortFrame = () => document.documentElement.classList.contains('soloFrame') && innerHeight <= 430;
  // 要不要用滑的：真人用滑的；自動化環境立刻到位（window.__feelGlide 可以強制開或關）
  const glide = () => (window.__feelGlide != null ? !!window.__feelGlide : !navigator.webdriver) && !calm();
  let aimWait = false;   // 這一關的開場劇情還在講，講完要對準一次
  let userMoved = false; // 進這一關以後玩家自己捲過畫面了
  let cmdTop = 0;        // 上一次叫畫面捲到哪裡
  // 這一關該把畫面放在哪：回傳要捲到的位置（0＝最上面）
  function aimTop() {
    const st = $('#stage'), h = $('#stage h3, #stage h2');
    if (!st || !h || st.offsetParent === null) return 0;
    // 換關進場動畫（feel-enter）播到一半時整塊關卡還往下偏幾 px：量到的位置要扣掉，不然動畫播完標題會被切掉一點
    const app = $('#app'), z = (app && app.currentCSSZoom) || 1, tr = getComputedStyle(st).translate;
    const off = scrollY - (tr && tr !== 'none' ? (parseFloat(tr.split(' ')[1]) || 0) * z : 0);
    const cap = Math.max(0, Math.round(h.getBoundingClientRect().top + off - AIM_GAP)); // 標題在最上面
    if (shortFrame()) return cap;
    if (!opt.aim) return 0;
    const need = Math.ceil(st.getBoundingClientRect().bottom + off + AIM_GAP - innerHeight); // 剛好看得到整個關卡框
    return need < AIM_MIN ? 0 : Math.min(need, cap);
  }
  function go(top, smooth) {
    cmdTop = top;
    if (Math.abs(scrollY - top) < 4) return;
    try { scrollTo({ top, behavior: smooth && glide() ? 'smooth' : 'auto' }); } catch { scrollTo(0, top); }
  }
  // 把畫面放回這一關該在的位置。smooth＝用滑的（過關時）；一個人玩切換「同時看」時用立刻到位
  function settle(smooth) {
    go(dialogOpen() && !shortFrame() ? 0 : aimTop(), smooth);
  }
  // 進到新的一關（過關、剛開始、重新整理接回來）
  function enterStage(smooth) {
    userMoved = false;
    aimWait = dialogOpen();
    settle(smooth);
  }
  // 開場劇情講完：對準一次
  function afterStory() {
    if (!aimWait || dialogOpen()) return;
    aimWait = false;
    if (userMoved || !opt.top) return;
    const top = aimTop();
    if (top - cmdTop >= AIM_MIN) go(top, true);
  }
  function initStages() {
    const bar = $('#stageBar'), stage = $('#stage');
    if (!bar) return;
    const count = () => bar.querySelectorAll('span.done').length;
    // feel.js 可能比遊戲開始還晚到：以現況當起點。best < 0 表示還沒看過任何進度。
    let best = bar.children.length ? count() : -1;
    new MutationObserver(() => {
      const done = count(), total = bar.children.length;
      // 只認「剛好多一格」：重新整理接回進度時是一口氣跳好幾格，不算過關
      if (best >= 0 && done === best + 1) {
        if (opt.stamp && done < total) stamp();
        if (opt.enter && stage && !calm() && cssReady()) replay(stage, 'feel-enter', 450);
        if (opt.top) enterStage(true);
      } else if (best < 0 && total && opt.top) enterStage(false); // 第一次畫出關卡（剛開始，或重新整理接回來）
      // 一口氣跳好幾關、或退回去（斷線接回、同一間重來）：畫面已經是另一關，位置要重新對，但不蓋章、不播進場。
      // 一個人玩「同時看」特別需要：格子變矮時如果這一格還停在上一關的版面，可能短到捲不到位，等新的一關畫出來要再對一次。
      else if (best >= 0 && done !== best && opt.top) enterStage(false);
      best = done; // 換房間重來時格數會變少，跟著退回去
    }).observe(bar, { childList: true, subtree: true, attributes: true });
    if (best >= 0 && opt.top) enterStage(false); // feel.js 比遊戲開始還晚到：現在補對一次
    // 開場劇情講完（對話框關掉）→ 對準機關
    const dlgEl = $('#dialog');
    if (dlgEl) new MutationObserver(afterStory).observe(dlgEl, { attributes: true, attributeFilter: ['class'] });
    // 玩家自己捲過畫面（滾輪、手指拖超過一小段、方向鍵）就不再幫他對
    let ty = null;
    addEventListener('wheel', () => { userMoved = true; }, { passive: true });
    addEventListener('touchstart', (e) => { ty = e.touches.length === 1 ? e.touches[0].clientY : null; }, { passive: true });
    addEventListener('touchmove', (e) => { if (ty != null && e.touches[0] && Math.abs(e.touches[0].clientY - ty) > 12) userMoved = true; }, { passive: true });
    addEventListener('keydown', (e) => { if (/^(PageDown|PageUp|ArrowDown|ArrowUp|Home|End)$/.test(e.key)) userMoved = true; });
  }

  // ===================== 3. 答錯抖一下 =====================
  function shakeTarget() {
    const cu = $('#closeup:not(.hidden) .cuBox'); if (cu) return cu; // 序章：打開中的特寫
    const st = $('#stage'); if (st && st.offsetParent !== null) return st; // 各章：關卡畫面
    return $('#sceneWrap'); // 序章：場景
  }
  function shake(el, kind) {
    el = el || shakeTarget();
    if (!el || calm() || !cssReady()) return;
    el.classList.remove('feel-shake', 'feel-shake-s');
    replay(el, kind === 'small' ? 'feel-shake-s' : 'feel-shake', 420);
  }
  // 包裝 Sfx.play：各章答錯時本來就會播 'bad'（或 'rattle'），跟著它抖就不用改各章程式
  function wrapSfx() {
    const S = window.Sfx;
    if (!S || S._feelWrapped || typeof S.play !== 'function') return;
    const play = S.play;
    S.play = function (name) {
      try { if (opt.shake) { if (name === 'bad') shake(null); else if (name === 'rattle') shake(null, 'small'); } } catch { /* 表現失敗不影響遊戲 */ }
      try { if (name === 'bad' || name === 'rattle') cool(); } catch { /* 同上 */ }
      return play.apply(this, arguments);
    };
    S._feelWrapped = true;
  }

  // ===================== 9. 亂猜要等一下 =====================
  // 哪幾關是「只有幾個選項、答錯沒有代價」的關（不問夥伴、一個一個試也過得了，兩人合作就被跳過了），由各章自己標：
  // 該章 index.html 的 <html data-feel-guess="1 4">（關卡編號，空白分隔）。
  // 標之前先確認那一關裡的 'bad'／'rattle' 都是「選錯了」（沒有撞牆之類的聲音），不然玩家只是撞牆也會被罰等。
  const COOL_MS = [2000, 4000, 6000]; // 同一關第 1、2、3 次以後答錯各停多久
  const guessStages = () => String(document.documentElement.dataset.feelGuess || '').split(/[\s,]+/).filter(Boolean).map(Number);
  const stageNo = () => { const bar = $('#stageBar'); return bar ? bar.querySelectorAll('.done').length + 1 : 0; };
  const C = { stage: 0, n: 0, until: 0, timer: 0 };
  const cooling = () => now() < C.until;
  function cool() {
    const st = $('#stage'), no = stageNo();
    if (!opt.cool || !st || !guessStages().includes(no)) return;
    if (C.stage !== no) { C.stage = no; C.n = 0; }
    const ms = COOL_MS[Math.min(C.n++, COOL_MS.length - 1)];
    C.until = now() + ms; st.classList.add('feel-cool');
    clearTimeout(C.timer); C.timer = setTimeout(() => { C.until = 0; st.classList.remove('feel-cool'); }, ms);
    const solo = document.documentElement.classList.contains('soloFrame');
    note(`${solo ? '再看一下另一邊的線索' : '先跟夥伴確認一下'}，${ms / 1000} 秒後再試。`, false, 'wait', ms);
  }
  function initCool() {
    // 冷卻中：真人的點擊（含鍵盤按下按鈕）不算；程式呼叫的 .click() 照常
    document.addEventListener('click', (e) => {
      if (!cooling() || !e.isTrusted) return;
      const st = $('#stage'); if (!st || !st.contains(e.target)) return;
      if (e.target.closest && e.target.closest('summary')) return; // 「詳細說明」還是可以打開來看
      e.stopPropagation(); e.preventDefault();
    }, true);
    // 換關就解除
    const bar = $('#stageBar'); if (!bar) return;
    new MutationObserver(() => { if (C.until && stageNo() !== C.stage) { clearTimeout(C.timer); C.until = 0; const st = $('#stage'); if (st) st.classList.remove('feel-cool'); } }).observe(bar, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  // ===================== 6. 卡住提醒 =====================
  function initNudge() {
    const stage = $('#stage'), hint = $('#btnHint');
    if (!stage || !hint) return;
    const idleMs = () => (+window.__feelIdleMs > 0 ? +window.__feelIdleMs : 90000); // 測試可以縮短
    const sig = () => stage.textContent.replace(/[\d:：\s]+/g, ''); // 計時數字在跳不算「有變化」
    let timer = 0, last = sig();
    const arm = () => {
      clearTimeout(timer); hint.classList.remove('feel-nudge');
      timer = setTimeout(() => {
        const dlgEl = $('#dialog');
        if (!opt.nudge || calm() || !cssReady() || hint.offsetParent === null || (dlgEl && !dlgEl.classList.contains('hidden')) || /通關/.test(stage.textContent)) return arm();
        hint.classList.add('feel-nudge');
        // 提示鈕在最上面那一列，畫面捲下來以後看不到它在晃：改用上方的小條講一聲
        const r = hint.getBoundingClientRect();
        if (opt.note && (r.bottom < 4 || r.top > innerHeight - 4)) note('卡住的話，畫面最上面有「💡 提示」可以問。', false, 'tip', 5200);
      }, idleMs());
    };
    new MutationObserver(() => { const s = sig(); if (s !== last) { last = s; arm(); } }).observe(stage, { childList: true, subtree: true, characterData: true });
    hint.addEventListener('click', arm);
    arm();
  }

  // ===================== 7. 密碼輪用滑的 =====================
  // 每按一次 ▲▼，各章都會把整個關卡重畫，所以這裡不留元素，只記「第幾個輪子」，每次都到畫面上重新找。
  const WHEEL_STEP = 30; // 手指滑多少像素算一格
  function initWheels() {
    let d = null; // 正在滑的輪子：{ id 指標, i 第幾個輪子, y 上一格的位置, moved 有沒有真的滑動 }
    const all = () => document.querySelectorAll('#stage .wheel');
    const face = () => { const w = d && all()[d.i]; return w ? w.querySelector('.v') : null; };
    const paint = (off, snap) => { const v = face(); if (!v) return; v.style.transition = snap ? 'transform .16s ease-out' : 'none'; v.style.transform = off ? `translateY(${off.toFixed(1)}px)` : ''; };
    document.addEventListener('pointerdown', (e) => {
      if (!opt.wheel || e.button || d) return;
      const w = e.target.closest ? e.target.closest('#stage .wheel') : null; if (!w) return;
      d = { id: e.pointerId, i: [...all()].indexOf(w), y: e.clientY, moved: false };
    }, true);
    document.addEventListener('pointermove', (e) => {
      if (!d || e.pointerId !== d.id) return;
      if (!d.moved && Math.abs(e.clientY - d.y) < 10) return;
      d.moved = true;
      for (let guard = 0; Math.abs(e.clientY - d.y) >= WHEEL_STEP && guard < 12; guard++) {
        const up = e.clientY < d.y; d.y += up ? -WHEEL_STEP : WHEEL_STEP;
        const w = all()[d.i], b = w && w.querySelector(`button[data-d="${up ? 1 : -1}"]`);
        if (!b || b.disabled) { d = null; return; } // 關卡換了或輪子不見了
        b.click();
      }
      paint((e.clientY - d.y) * 0.55, false);
    }, true);
    const end = (e) => {
      if (!d || e.pointerId !== d.id) return;
      const moved = d.moved; paint(0, true); d = null;
      if (!moved) return;
      // 滑完放開時手指可能剛好停在 ▲▼ 上：這一下不要再多算一次點擊
      const eat = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
      document.addEventListener('click', eat, { capture: true, once: true });
      setTimeout(() => document.removeEventListener('click', eat, true), 80);
    };
    document.addEventListener('pointerup', end, true);
    document.addEventListener('pointercancel', end, true);
    // 只按 ▲▼：重畫後新的數字從下面（▲）或上面（▼）滾進來
    document.addEventListener('click', (e) => {
      if (!opt.wheel || d || calm() || !cssReady()) return;
      const b = e.target.closest ? e.target.closest('#stage .wheel button[data-d]') : null; if (!b) return;
      const i = [...all()].indexOf(b.closest('.wheel')), up = b.dataset.d === '1';
      requestAnimationFrame(() => { const w = all()[i], v = w && w.querySelector('.v'); if (v) replay(v, up ? 'feel-roll-up' : 'feel-roll-down', 220); });
    }, true);
  }

  // ===================== 8. 夥伴剛剛做了什麼 =====================
  const NOTE_MS = 3600;        // 小條最少顯示多久（字多會再久一點）
  const NOTE_OWN_MS = 700;     // 這麼久以內自己碰過畫面＝這行是自己的操作造成的，不用再提示
  let noteEl = null, noteTimer = 0;
  // 自己這邊送出的系統訊息：在連線層的 Net.set 外面包一層，記下文字，聊天欄多出同一行時就知道是自己造成的。
  // 光看「700ms 內自己碰過畫面」不夠：要按住才動的機關（按住 700ms 以上才算數）、慢慢拖過去才放手的東西，
  // 訊息出現時離按下去早就超過 700ms，會被當成夥伴做的——自己的畫面多跳一條，還把「等幾秒再試」那條蓋掉。
  // （各章的 chatSys 包不到：章節程式整份包在 { } 裡，裡面呼叫的是區塊內的那一個。夥伴送的訊息不會經過這一頁的 Net.set。）
  const ownSys = []; // { text, at }
  function watchOwnSys() {
    let N; try { N = Net; } catch { return; } // 序章沒有連線層
    if (!N || typeof N.set !== 'function' || N.set.feelOwn) return;
    const orig = N.set;
    const w = function (key, val) {
      try { if (val && val.who === 'sys' && typeof val.text === 'string' && String(key).startsWith('msg_')) { ownSys.push({ text: val.text.trim(), at: now() }); if (ownSys.length > 20) ownSys.shift(); } } catch { /* 記不到就照舊只看時間 */ }
      return orig.apply(this, arguments);
    };
    w.feelOwn = true; N.set = w;
  }
  // 一則自己送的訊息只認一行：夥伴之後做了一模一樣的事（同一句話）還是要提示
  const isOwnSys = (text) => { const i = ownSys.findIndex((o) => o.text === text && now() - o.at < 5000); if (i < 0) return false; ownSys.splice(i, 1); return true; };
  function note(text, chat, kind, ms) {
    if (!text || !cssReady()) return;
    if (!noteEl) {
      noteEl = document.createElement('div'); noteEl.id = 'feelNote'; noteEl.setAttribute('role', 'status');
      ($('#app') || document.body).append(noteEl);
      // 小條只給人看、不接任何點擊或拖曳（feel.css 的 pointer-events: none）：它會蓋在關卡上面幾秒，
      // 要是會接點擊，剛好在它底下的按鈕、要拖過去的格子就按不到、放不下去。
      // 手指按在小條的位置＝玩家要操作它底下的東西：這一下照常交給底下的東西，小條馬上收掉、不再擋視線。
      document.addEventListener('pointerdown', (e) => {
        if (!noteEl.classList.contains('on')) return;
        const r = noteEl.getBoundingClientRect();
        if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) noteEl.classList.remove('on');
      }, true);
    }
    noteEl.textContent = text; noteEl.classList.toggle('feel-note-chat', !!chat); noteEl.classList.toggle('feel-note-wait', kind === 'wait'); noteEl.classList.toggle('feel-note-tip', kind === 'tip');
    // 上面那條一般提示（#toast）還在的話排在它下面，不要疊在一起
    const t = $('#toast'), app = $('#app'), z = (app && app.currentCSSZoom) || 1;
    const tr = t && !t.classList.contains('hidden') ? t.getBoundingClientRect() : null; // #toast 是 fixed，不能用 offsetParent 判斷看不看得到
    const below = tr && tr.height ? (tr.bottom + 8) / z : 0;
    noteEl.style.top = below > 104 ? `${Math.round(below)}px` : '';
    noteEl.classList.remove('on'); void noteEl.offsetWidth; noteEl.classList.add('on');
    clearTimeout(noteTimer); noteTimer = setTimeout(() => noteEl.classList.remove('on'), ms || NOTE_MS + Math.min(2600, text.length * 60));
  }
  function initNote() {
    const log = $('#chatLog'), game = $('#game'); if (!log || !game) return;
    let lastTouch = -1e9, count = log.children.length, lastText = log.lastElementChild ? log.lastElementChild.textContent.trim() : '', armedAt = Infinity;
    // 剛進遊戲或重新整理接回時，一次湧進來的舊訊息不算：遊戲畫面出現 1.5 秒後才開始提示
    const arm = () => { armedAt = game.classList.contains('hidden') ? Infinity : Math.min(armedAt, now() + 1500); };
    new MutationObserver(arm).observe(game, { attributes: true, attributeFilter: ['class'] }); arm();
    const touched = () => { lastTouch = now(); };
    document.addEventListener('pointerdown', touched, true); document.addEventListener('keydown', touched, true);
    watchOwnSys();
    new MutationObserver(() => {
      const rows = log.children, n = rows.length, last = rows[n - 1], text = last ? last.textContent.trim() : '';
      const fresh = (n > count || (n === count && n >= 40)) && !!text && text !== lastText;
      count = n; lastText = text;
      const sys = !!last && last.classList.contains('muted'), body = sys ? text.replace(/^・/, '') : text;
      const mine = fresh && sys && isOwnSys(body); // 先對掉自己送的那一則（就算下面因為別的原因不提示，也不要留著誤認下一行）
      if (!fresh || now() < armedAt || !opt.note) return;
      if (document.documentElement.classList.contains('soloFrame') || last.classList.contains('me')) return;
      if (sys && (mine || now() - lastTouch < NOTE_OWN_MS)) return;
      note(body, !sys);
    }).observe(log, { childList: true });
  }

  // ===================== 對外介面 =====================
  window.Feel = {
    version: '20261223c',
    get typing() { return typing(); },
    get cooling() { return cooling(); },
    finish,
    stamp,
    shake,
    settle,
    note,
    voiceOf,
    opt,
    set(name, on) {
      if (!(name in opt)) return;
      opt[name] = !!on;
      if (name === 'type' && !on) finish();
      if (name === 'talk' && !on) { clearTimeout(T.talkTimer); T.talkTimer = 0; }
    },
  };

  function init() {
    initDialog(); initStages(); wrapSfx(); initNudge(); initWheels(); initNote(); initCool();
    // iOS Safari 要有 touchstart 監聽，按下時的 :active 樣式（按壓回饋）才會即時出現
    document.addEventListener('touchstart', () => {}, { passive: true });
  }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', init); else init();
})();
