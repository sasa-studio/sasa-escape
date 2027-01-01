// 時之沙漏 序章「沙沙的房間」單人試玩
// 純前端、無外部依賴。進度存在 localStorage。

// 正式站（完整版）的網址：公開試玩站通關後從這裡接第 1 章
const SITE = 'https://tokinosuna-server.fly.dev/escape/';
const SAVE_KEY = 'sasa-escape-prologue-v1';

// 謎題答案
const DRAWER_CODE = [3, 1, 4, 2];
const SYMBOLS = ['●', '▲', '★', '☾'];      // 箱子鎖上的圖案（GPT 畫的箱子就是這四個）
const BOX_CODE = ['☾', '●', '★', '▲'];     // 窗外燈籠由左到右
const SIFTS_NEEDED = 3;

// 道具圖：GPT 產的貼紙集切出來的（assets/props/）
const ITEMS = {
  flashlight: { img: 'flashlight', name: '手電筒' },
  battery: { img: 'battery', name: '電池' },
  torch: { img: 'flashlight', name: '手電筒', glow: true },
  sieve: { img: 'sieve', name: '篩子' },
  gold: { img: 'gold', name: '金沙' },
  letter: { img: 'letter', name: '紙條' },
};

const defaultState = () => ({
  started: false, done: false, elapsed: 0, hints: 0,
  inv: [], f: {}, drawer: [0, 0, 0, 0], box: [0, 0, 0, 0], sifts: 0,
});
// 換網址搬家：舊網址的轉址頁會把進度放在 #mig= 帶過來，收下後從網址拿掉
(function importMigration() {
  const m = location.hash.match(/(?:^#|&)mig=([A-Za-z0-9_-]+)/);
  if (!m) return;
  try {
    const data = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')))));
    const v = data[SAVE_KEY];
    if (typeof v === 'string' && v.length < 20000 && !localStorage.getItem(SAVE_KEY)) { JSON.parse(v); localStorage.setItem(SAVE_KEY, v); }
  } catch { /* 壞掉的資料就略過 */ }
  history.replaceState(null, '', location.pathname + location.search);
})();
let S = load();
let selected = null;
let dlgQueue = [];
let dlgDone = null;

function load() {
  try { return Object.assign(defaultState(), JSON.parse(localStorage.getItem(SAVE_KEY))); }
  catch { return defaultState(); }
}
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch { /* 無痕模式等情況存不了，照樣能玩 */ } }

const $ = (s) => document.querySelector(s);
// 手感與場景動態在 prologue-fx.js（window.PFx）。沒載到時全部變成「不做事」，點擊玩法照常能通關。
const FX = window.PFx || new Proxy({}, { get: () => () => null });

// ---------- 對話 ----------
// 每句：[表情或角色, 文字]。表情是 sasa_xxx；'me' 代表旅人旁白。
function say(lines, then) {
  dlgQueue = lines.slice();
  dlgDone = then || null;
  nextLine();
}
function nextLine() {
  const line = dlgQueue.shift();
  if (!line) {
    $('#dialog').classList.add('hidden');
    const cb = dlgDone; dlgDone = null; if (cb) cb();
    return;
  }
  const [who, text] = line;
  const face = $('#dlgFace');
  if (who === 'me') { face.style.display = 'none'; $('#dlgName').textContent = '你'; }
  else if (who.startsWith('sasa')) { face.style.display = ''; face.src = `assets/chars/${who}.webp`; $('#dlgName').textContent = '沙沙'; setSasa(who); }
  else { face.style.display = ''; face.src = `assets/chars/${who}.webp`; $('#dlgName').textContent = { mimi: '米米', gaga: '嘎嘎' }[who] || ''; }
  $('#dlgText').textContent = text;
  $('#dialog').classList.remove('hidden');
}
$('#dialog').addEventListener('click', nextLine);
function setSasa(face) { $('#sasaImg').setAttribute('href', `assets/chars/${face}.webp`); }

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), Math.max(1800, msg.length * 130));
}

// ---------- 道具 ----------
function give(id) {
  const fresh = !S.inv.includes(id);
  if (fresh) { S.inv.push(id); Sfx.play('item'); }
  toast(`得到：${ITEMS[id].name}`); save(); renderInv();
  if (fresh) FX.gain($(`#inventory .item[data-id="${id}"]`)); // 在畫面中間亮相再飛進道具欄
}
function take(id) { S.inv = S.inv.filter((x) => x !== id); if (selected === id) selected = null; save(); renderInv(); }
function has(id) { return S.inv.includes(id); }

function renderInv() {
  const box = $('#inventory'); box.innerHTML = '';
  for (const id of S.inv) {
    const b = document.createElement('button');
    b.className = 'item' + (selected === id ? ' sel' : '') + (ITEMS[id].glow ? ' glow' : '');
    b.dataset.id = id;
    b.innerHTML = `<img src="assets/props/${ITEMS[id].img}.webp" alt="" draggable="false"><small>${ITEMS[id].name}</small>`;
    b.onclick = () => clickItem(id);
    box.appendChild(b);
  }
  $('#scene').classList.toggle('using', !!selected);
}
// 兩個道具組合（先點一個再點另一個，或把一個拖到另一個上）。組得起來回傳 true
function combine(a, b) {
  if ([a, b].sort().join('+') !== 'battery+flashlight') return false;
  take('battery'); take('flashlight'); selected = null; give('torch'); S.f.torch = true; save();
  say([['sasa_great', '亮了。這樣床底下應該看得到。']]);
  return true;
}
function clickItem(id) {
  if (talking()) return nextLine();
  // 在道具欄裡組合：選電池再點手電筒
  if (selected && selected !== id && combine(selected, id)) return;
  if (id === 'letter' && !selected) { showLetter(); return; }
  selected = selected === id ? null : id;
  if (selected) toast(`拿著「${ITEMS[id].name}」，點房間裡的東西使用（也可以直接拖過去）`);
  renderInv();
}
// 拖曳：按住道具拖到房間裡的東西或另一個道具上，等同「先點道具、再點目標」
FX.dragItems($('#inventory'), {
  targets: '#scene .hot, #inventory .item',
  scroller: $('#sceneWrap'),
  canDrag: () => !S.done && !talking(),
  // 這裡不能重畫道具列（手指正按著那一格），只把「選取中」的樣子拿掉
  onStart: () => { selected = null; document.querySelectorAll('#inventory .item.sel').forEach((el) => el.classList.remove('sel')); $('#scene').classList.remove('using'); },
  onDrop: (id, el) => {
    if (!has(id) || S.done) return false;
    if (el.dataset.hot) return useOn(id, el.dataset.hot) === true;
    if (combine(id, el.dataset.id)) return true;
    say([['sasa_huh', '好像不是這樣用。']]);
    return false;
  },
});

// ---------- 場景點擊 ----------
// 場景的生命感（燈籠、熱氣、電扇……）；點一下有漣漪，點空白處時可以點的東西會亮一下
FX.ambient($('#plFx'));
FX.taps($('#plSceneBox'), $('#plFx'), { canPeek: () => !S.done });
document.querySelectorAll('#scene .hot').forEach((el) =>
  el.addEventListener('click', () => { if (!S.done) clickHot(el.dataset.hot); }));
// 鍵盤：Tab 走到東西上，Enter 或空白鍵等於點一下；對話開著時哪裡按都是下一句
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const t = e.target, screen = !$('#screen').classList.contains('hidden');
  if (!screen && !$('#dialog').classList.contains('hidden')) { e.preventDefault(); if (!e.repeat) nextLine(); return; }
  if (t.closest && t.closest('#scene .hot')) { e.preventDefault(); if (!e.repeat && !S.done) clickHot(t.closest('.hot').dataset.hot); }
});

const talking = () => !$('#dialog').classList.contains('hidden');
function clickHot(h) {
  if (talking()) return nextLine();
  const using = selected; selected = null; renderInv();
  if (using) return useOn(using, h);
  ({
    sasa: () => hint(true),
    clock: () => {
      if (S.f.tookBattery) return say([['sasa_think', '時鐘的電池借走了。反正它本來就停著。']]);
      S.f.clock = true; S.f.tookBattery = true; save(); give('battery');
      say([['me', '時鐘停在 11:59，秒針一動也不動。背面裝著一顆電池。'], ['sasa_think', '每次都停在這裡。燈節夜就快結束的那一分鐘。'], ['sasa_huh', '別人都不記得。大概因為我是夜貓子，只有我整晚都醒著。'], ['sasa_ok', '反正它也停了，電池拿去吧，說不定用得到。']]);
    },
    photos: () => say([
      ['sasa_love', '這是我跟朋友們。米米、嘎嘎、呼嚕、呱滴。'],
      ['sasa_tea', '米米很會囤東西，常常把零食藏在我房間。'],
      ['sasa_think', '嘎嘎開了一間八卦報社，鎮上的消息都逃不過嘎嘎的耳朵。'],
    ]),
    window: () => { S.f.window = true; save(); openWindow(); },
    drawer: () => S.f.drawerOpen ? say([['me', '抽屜空了。']]) : openDrawer(),
    sheet: () => { S.f.sheet = true; save(); openSheet(); },
    tea: () => say([['sasa_tea', '那是麥茶。明明很怕熱，晚上還是想喝一杯熱的。'], ['sasa_huh', '……好像有灑出來一點，沙浴紀錄被我弄髒了。']]),
    fan: () => {
      say([['sasa_sleep', '電扇要一直開著才行。我很怕熱。']]);
    },
    diary: () => { S.f.diary = true; save(); openDiary(); },
    underbed: () => {
      if (S.f.boxOpen) return say([['me', '床底只剩米米的零食箱，空的。']]);
      if (S.f.boxFound) return openBox();
      say([['me', '床底下黑漆漆的，什麼都看不到。'], ['sasa_huh', '我不太敢伸手進去。']]);
    },
    tub: () => {
      if (S.f.tubDone) return say([['sasa_sleep', '沙子很乾淨。等這件事結束，我要好好洗一次。']]);
      say([['sasa_love', '這是我的沙浴盆。每天要滾好幾次。'], ['me', '沙子裡好像有東西在閃，但用手撥不出來。']]);
    },
  }[h] || (() => {}))();
}

// 把道具用在房間裡的東西上。用上了回傳 true（拖曳時用來決定複本是縮進目標還是彈回道具格）
function useOn(item, h) {
  if (item === 'torch' && h === 'underbed') {
    if (S.f.boxOpen) { say([['me', '已經照過了。']]); return false; }
    if (S.f.boxFound) { openBox(); return true; }
    openUnderbed();
    return true;
  }
  if (item === 'sieve' && h === 'tub') { openTub(); return true; }
  if (item === 'battery' && h === 'clock') say([['sasa_think', '裝回去它也不會走的。']]);
  else if (item === 'flashlight' && h === 'underbed') say([['me', '手電筒沒有電，按了沒反應。']]);
  else say([['sasa_huh', '好像不是這樣用。']]);
  return false;
}

// 床底：用手電筒照來照去，自己把箱子找出來（prologue-fx.js 的 beam）。沒載到手感檔時直接照到。
const BOX_LINES = [['me', '光照進床底：有一個上了圖案鎖的小木箱。'], ['sasa_wow', '那是米米的零食箱。她又藏在我這裡了。']];
function foundBox() { S.f.boxFound = true; save(); document.getElementById('boxShape').setAttribute('opacity', '1'); }
function openUnderbed() {
  if (!window.PFx) { foundBox(); return say(BOX_LINES, openBox); }
  const seeds = [[20, 70, 20], [31, 82, -30], [43, 66, 70], [52, 84, 10], [61, 72, -50], [69, 86, 40]];
  openCU(`<h3>床底下</h3>
    <div class="plDark" id="ubDark" tabindex="0" role="application" aria-label="黑漆漆的床底。按住移動手電筒，或用方向鍵。">
      <i class="plSlat"></i><i class="plDust" style="left:7%;top:60%"></i><i class="plDust" style="left:38%;top:30%"></i><i class="plFur" style="left:24%;top:42%"></i>
      ${seeds.map(([x, y, r]) => `<i class="plSeed" style="left:${x}%;top:${y}%;--r:${r}deg"></i>`).join('')}
      <img class="plBoxHid" src="assets/props/box.webp" alt="">
      <span class="plDarkTip">按住，移動手電筒</span>
    </div>
    <p class="plTip" id="ubMsg">黑漆漆的。照一照，看看裡面有什麼。</p>
    <button class="tryBtn plHelp" id="ubHelp" hidden>幫我照</button>`, (root) => {
    const panel = root.querySelector('#ubDark');
    const b = FX.beam(panel, { target: root.querySelector('.plBoxHid'), onFound: () => {
      foundBox(); Sfx.play('item');
      root.querySelector('#ubMsg').textContent = '照到了！角落有一個小木箱。';
      root.querySelector('#ubHelp').hidden = true;
      setTimeout(() => { if (!panel.isConnected) return; closeCU(); say(BOX_LINES, openBox); }, 1000);
    } });
    // 照了一陣子還沒照到：給一顆「幫我照」，不會卡在這裡
    setTimeout(() => { if (panel.isConnected && !S.f.boxFound) root.querySelector('#ubHelp').hidden = false; }, 9000);
    root.querySelector('#ubHelp').onclick = () => b.reveal();
  });
}

// ---------- 特寫 ----------
function openCU(html, onReady) {
  $('#cuContent').innerHTML = html; $('#closeup').classList.remove('hidden');
  if (onReady) onReady($('#cuContent'));
  // 用鍵盤或讀屏的人：焦點跟著進特寫畫面，關掉再回到剛才那樣東西
  const from = document.activeElement; if (from && from.closest && from.closest('#scene .hot')) { closeCU.from = from; $('.cuClose').focus({ preventScroll: true }); }
}
function closeCU() { $('#closeup').classList.add('hidden'); if (closeCU.from) closeCU.from.focus({ preventScroll: true }); closeCU.from = null; }
$('.cuClose').onclick = closeCU;

function openSheet() {
  openCU(`<h3>沙沙的沙浴紀錄</h3>
    <table class="sheet"><tr><th>星期一</th><th>星期二</th><th>星期三</th><th>星期四</th></tr>
    <tr><td>✓✓✓</td><td>✓</td><td class="stain">✓✓✓✓</td><td>✓✓</td></tr></table>
    <p>右下角寫著：<b>「抽屜密碼＝這四天的沙浴次數，怕忘記。」</b></p>
    <p>星期三那格被茶漬蓋住了。</p>`);
}
function openDiary() {
  openCU(`<h3>沙沙的日記</h3><img class="propImg" src="assets/props/diary.webp" alt="" style="width:90px"><div class="note">
    星期二　有點冷，只洗了一次。<br>
    星期三　好熱好熱。平常洗兩次，今天多洗了兩次。<br>
    星期四　米米來玩，又借走東西了。<br>
    燈節夜　今晚怪怪的。這一頁我好像已經寫過了。</div>`);
}
function openWindow() {
  openCU(`<h3>窗外的燈節</h3>
    <div class="nightView">${BOX_CODE.map((s) => `<div class="lantern">${s}</div>`).join('')}</div>
    <p>鐘樓上方飄著一排燈籠，從左到右畫著不同的圖案。</p>
    <div class="sill">窗台上有沙子印出的大大爪印 <i class="uic uic-paw" role="img" aria-label="大爪印"></i></div>`, () => {
    if (!S.f.paw) { S.f.paw = true; save(); setTimeout(() => say([['sasa_huh', '這個爪印……不像鎮上任何人的。'], ['sasa_think', '第一個晚上敲窗的，會不會就是他？']]), 300); }
  });
}
// 滾輪上的字：中間一格是目前的值，上下兩格由 CSS 用 data-prev／data-next 畫（textContent 只有目前的值）
const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const stripHTML = (labels, v) => `<span class="plStrip" data-prev="${labels[(v + labels.length - 1) % labels.length]}" data-next="${labels[(v + 1) % labels.length]}">${labels[v]}</span>`;
function paintWheel(win, labels, v) {
  const strip = win.querySelector('.plStrip');
  strip.textContent = labels[v];
  strip.dataset.prev = labels[(v + labels.length - 1) % labels.length];
  strip.dataset.next = labels[(v + 1) % labels.length];
}
// 一個滾輪：可以上下滑（FX.wheel）、也可以用 step(±1) 一格一格轉。get／set 讀寫存檔裡的那一格
function bindWheel(win, labels, get, set) {
  const n = labels.length;
  const put = (v) => { set(v); save(); paintWheel(win, labels, v); };
  const w = FX.wheel(win, { count: n, get, set: put, onTick: () => Sfx.play('tick') });
  const step = (d, tap) => {
    if (w) return tap ? w.tap(d) : w.step(d);
    Sfx.play('tick'); put(((get() + d) % n + n) % n);
  };
  win.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    if (d) { e.preventDefault(); step(d); }
  });
  return step;
}
function openDrawer() {
  // 看過沙浴紀錄以後，每個數字上面寫著是哪一天，才對得起來
  const wheels = S.drawer.map((v, i) => `<div class="wheel">${S.f.sheet ? `<small>星期${'一二三四'[i]}</small>` : ''}<button data-i="${i}" data-d="1" aria-label="第 ${i + 1} 個數字加一">▲</button>`
    + `<div class="v plWheel" id="dw${i}" tabindex="0" role="spinbutton" aria-label="第 ${i + 1} 個數字" aria-valuemin="0" aria-valuemax="9" aria-valuenow="${v}">${stripHTML(DIGITS, v)}</div>`
    + `<button data-i="${i}" data-d="-1" aria-label="第 ${i + 1} 個數字減一">▼</button></div>`).join('');
  openCU(`<h3>抽屜密碼鎖</h3><div class="lock">${wheels}</div><p class="plTip">上下滑動數字，或按 ▲▼</p><button class="tryBtn">打開</button>`, (root) => {
    root.querySelectorAll('.wheel').forEach((el, i) => {
      const win = el.querySelector('.plWheel');
      const step = bindWheel(win, DIGITS, () => S.drawer[i], (v) => { S.drawer[i] = v; win.setAttribute('aria-valuenow', v); });
      el.querySelectorAll('button').forEach((b) => b.onclick = () => step(+b.dataset.d));
    });
    root.querySelector('.tryBtn').onclick = () => {
      if (S.drawer.join('') === DRAWER_CODE.join('')) {
        S.f.drawerOpen = true; save(); closeCU();
        give('flashlight');
        say([['me', '喀。抽屜打開了，裡面有一支手電筒。'], ['sasa_huh', '咦，電池不見了。'], ['sasa_think', '一定是米米借走的……房間裡還有什麼東西用電池呢。']]);
      } else {
        root.querySelector('.lock').classList.add('sand', 'shake');
        setTimeout(() => root.querySelector('.lock').classList.remove('sand', 'shake'), 400);
        { Sfx.play('bad'); toast('打不開。'); }
      }
    };
  });
}
function openBox() {
  const slots = S.box.map((v, i) => `<button class="sym plWheel" data-i="${i}" aria-label="第 ${i + 1} 格圖案">${stripHTML(SYMBOLS, v)}</button>`).join(' ');
  openCU(`<h3>米米的零食箱</h3><div class="lit"><img class="propImg" src="assets/props/box.webp" alt=""><div class="box">
    <div style="margin-bottom:8px"><i class="uic uic-lock" aria-hidden="true"></i> 圖案鎖（上下滑，或點一下換）</div><div class="lock">${slots}</div>
    <small>箱底貼著：「密碼＝今晚的燈，從左到右」</small></div></div>
    <button class="tryBtn">打開</button>`, (root) => {
    root.querySelectorAll('.sym').forEach((b, i) => {
      const step = bindWheel(b, SYMBOLS, () => S.box[i], (v) => { S.box[i] = v; });
      b.onclick = () => step(1, true); // 點一下＝下一個圖案（剛滑完放開的那一下不算）
    });
    root.querySelector('.tryBtn').onclick = () => {
      if (S.box.map((v) => SYMBOLS[v]).join('') === BOX_CODE.join('')) {
        S.f.boxOpen = true; save(); closeCU();
        document.getElementById('tubGlow').classList.add('on');
        give('sieve');
        say([['me', '箱子打開了。裡面是滿滿的瓜子、一個篩子，還有一張紙條。'], ['mimi', '「沙沙，篩子借我篩瓜子，抱歉～　米米」'], ['sasa_cry', '難怪我找不到篩子……'], ['sasa_think', '有篩子就能把沙子裡閃閃的東西篩出來了。']]);
      } else { Sfx.play('bad'); toast('打不開。'); }
    };
  });
}
// 篩沙：按住篩子左右搖（prologue-fx.js 的 shaker），搖 4 下算篩一次，一共篩 3 次；也可以按「篩沙」一次篩一下
const SWINGS = 4;
function openTub() {
  const done = S.sifts >= SIFTS_NEEDED;
  const count = () => `（${Math.min(S.sifts, SIFTS_NEEDED)}/${SIFTS_NEEDED}）`;
  openCU(`<h3>沙浴盆</h3>
    <div class="plSift plIdle" id="siftArea" tabindex="0" role="application" aria-label="篩子在沙浴盆上方。按住左右搖，或輪流按左右方向鍵。">
      <img class="propImg plSieve" src="assets/props/sieve.webp" alt="" draggable="false"><div class="plGrains"></div>
      <div class="sand" id="sand">${done ? FOUND : '・・・'}</div>
    </div>
    <div class="plPips" aria-hidden="true">${'<i></i>'.repeat(SWINGS)}</div>
    <p id="siftMsg">${window.PFx ? '按住篩子，左右搖一搖。' : '用篩子篩一篩。'}${count()}</p><button class="tryBtn">篩沙</button>`, (root) => {
    const sand = root.querySelector('#sand'), pips = [...root.querySelectorAll('.plPips i')];
    const pip = (n) => pips.forEach((el, k) => el.classList.toggle('on', k < n));
    // 篩完一次。回傳 false＝三次都篩完了
    const sift = () => {
      if (S.sifts >= SIFTS_NEEDED) return false;
      sand.classList.remove('shake'); void sand.offsetWidth; sand.classList.add('shake');
      S.sifts++; save();
      const msgs = ['篩出了一些毛……是我掉的。', '篩出一顆米米的瓜子。', '有東西在發光。'];
      root.querySelector('#siftMsg').textContent = `${msgs[Math.min(S.sifts, 3) - 1]}${count()}`;
      Sfx.play(S.sifts >= SIFTS_NEEDED ? 'item' : 'pop');
      setTimeout(() => pip(0), 260);
      if (S.sifts < SIFTS_NEEDED) return true;
      sand.innerHTML = FOUND;
      root.querySelector('.tryBtn').remove();
      setTimeout(() => { closeCU(); finale(); }, 900);
      return false;
    };
    root.querySelector('.tryBtn').onclick = sift;
    if (done) {
      root.querySelector('.tryBtn').remove(); root.querySelector('#siftArea').classList.remove('plIdle');
      // 第三次篩完、還沒演到結局的那 0.9 秒裡重新整理：篩沙鈕已經沒有了，打開沙浴盆就接著演，不然永遠過不了
      if (!S.f.tubDone) setTimeout(() => { if (S.f.tubDone) return; closeCU(); finale(); }, 900);
      return;
    }
    FX.shaker(root.querySelector('#siftArea'), root.querySelector('.plSieve'), {
      need: SWINGS, grains: root.querySelector('.plGrains'),
      onSwing: (n) => { pip(n); Sfx.play('slide'); },
      onDone: sift,
    });
  });
}
const FOUND = '<img class="shine" src="assets/props/gold.webp" alt="金沙" style="width:110px"><img src="assets/props/letter.webp" alt="紙條" style="width:90px">';
function showLetter() {
  openCU(`<h3>沙子裡的紙條</h3><img class="propImg" src="assets/props/letter.webp" alt=""><div class="note" style="font-size:22px;text-align:center">今晚燈節，鐘樓見。<br><i class="uic uic-paw" style="font-size: 36px" role="img" aria-label="大爪印"></i></div>`);
}

// ---------- 結局 ----------
function finale() {
  S.f.tubDone = true; save();
  document.getElementById('tubGlow').classList.remove('on');
  give('gold'); give('letter');
  say([
    ['sasa_wow', '金色的沙子……這是鐘樓大沙漏裡的沙。'],
    ['me', '紙條上寫著：「今晚燈節，鐘樓見。」角落蓋著同一個大爪印。'],
    ['sasa_think', '沙漏的沙不見了，所以今晚一直重來。'],
    ['sasa_ok', '去問嘎嘎吧。鎮上發生什麼事，嘎嘎一定知道。'],
    ['sasa_love', '謝謝你願意幫我。下一章，我們報社見。'],
  ], () => { S.done = true; save(); Sfx.play('win'); showEnd(true); });
}

// first＝剛剛通關（不是通關以後再打開這一頁）：只有這一次算進「通關」統計
function showEnd(first) {
  const t = fmt(S.elapsed);
  // 完整版（私人 repo）的 index.html 有 <meta name="sasa-full">，通關直接接第1章；公開站沒有這行，用完整網址連到正式站的第 1 章（老闆 2027-01-02 同意，原本是 Email 通知）
  // 朋友不用先玩序章，第 1 章的大廳也不檢查序章紀錄，所以可以直接開房間
  const full = !!document.querySelector('meta[name="sasa-full"]');
  const next = full ? `<a class="big" href="ch1/">前往第1章：<span class="nb">嘎嘎的八卦報社</span></a>` : `<a class="big" href="${SITE}solo.html?ch=ch1">一個人玩第 1 章</a><br><a class="big sub" href="${SITE}ch1/">到正式站揪朋友</a>`;
  screen(`<img src="assets/chars/sasa_congrats.webp" alt="">
    <h2>序章通關</h2><p>通關時間 ${t}・用了 ${S.hints} 次提示</p>
    <p>你幫沙沙找到了刻刻鎮鐘樓的金沙。<br>${full ? '第 1 章可以找朋友各用一支手機連線，也能一個人玩。' : '<span class="nb">第 1 章「嘎嘎的八卦報社」</span><span class="nb">現在就能接著玩。</span><br><span class="nb">想揪朋友，</span><span class="nb">到正式站開房間再傳連結。</span>'}</p>
    ${next}${full ? '<br><a class="big sub" href="chapters.html">章節地圖</a>' : ''}<br><button class="big sub" id="again">重新開始</button>`);
  FX.shower($('#screen')); // 金沙從上面灑下來
  if (full) { recordCleared(); if (first && window.Stats) Stats.hit('clear'); }
  $('#again').onclick = reset;
}

// 通關紀錄給章節地圖用（完整版才有地圖；格式同 common/polish.js）
function recordCleared() {
  try {
    const k = 'tokinosuna-cleared-v1', all = JSON.parse(localStorage.getItem(k) || '{}'), o = all.prologue || {};
    all.prologue = { best: o.best != null ? Math.min(o.best, S.elapsed) : S.elapsed, hints: o.hints != null ? Math.min(o.hints, S.hints) : S.hints, times: (o.times || 0) + (o.at ? 0 : 1), at: o.at || Date.now() };
    localStorage.setItem(k, JSON.stringify(all));
  } catch { /* 無痕模式 */ }
}

// ---------- 提示 ----------
function stage() {
  if (!S.f.drawerOpen) return 'drawer';
  if (!S.f.torch) return 'battery';
  if (!S.f.boxFound) return 'underbed';
  if (!S.f.boxOpen) return 'box';
  return 'sift';
}
const HINTS = {
  drawer: ['書桌的抽屜鎖著。桌上那張紙是我的沙浴紀錄。', '星期三被茶漬蓋住了。我的日記應該有寫那天洗了幾次。', '密碼是 3 1 4 2。'],
  battery: ['手電筒沒電。房間裡還有什麼東西用電池呢。', '那個停住的時鐘，背面有電池。', '點時鐘拿電池，再點道具欄的電池、然後點手電筒，兩個就會裝在一起。'],
  underbed: ['手電筒亮了。哪裡最暗？', '床底下。', '點道具欄的手電筒，再點床底。'],
  box: ['這個箱子的圖案，我好像今晚在哪裡看過。', '窗外的燈籠上畫著圖案。', '從左到右：☾ ● ★ ▲'],
  sift: ['篩子是用來篩沙子的。', '我的沙浴盆裡有東西在閃。', '點道具欄的篩子，再點沙浴盆，多篩幾次。'],
};
let hintLevel = {};
function hint(fromSasa) {
  const st = stage();
  const lv = hintLevel[st] || 0;
  if (fromSasa && lv === 0 && !confirmHintShown) {
    confirmHintShown = true;
    return say([['sasa_hi2', '有卡住的話，點上面的「提示」我會告訴你。'], ['sasa_think', '不急，慢慢來。']]);
  }
  const lines = HINTS[st];
  const text = lines[Math.min(lv, lines.length - 1)];
  hintLevel[st] = lv + 1; S.hints++; save();
  say([[lv >= 2 ? 'sasa_ok' : 'sasa_think', text]]);
}
let confirmHintShown = false;
Sfx.bind($('#btnSfx'));
$('#btnHint').onclick = () => { if (!S.done && $('#dialog').classList.contains('hidden')) hint(false); };

// ---------- 開始／選單 ----------
function screen(html) { $('#screenContent').innerHTML = html; $('#screen').classList.remove('hidden'); }
function hideScreen() { $('#screen').classList.add('hidden'); }

function startScreen() {
  screen(`<img src="assets/chars/sasa_hi2.webp" alt="">
    <h2>時之沙漏・序章<br>沙沙的房間</h2>
    <p>刻刻鎮外的沙丘鎮，燈節夜。<br><span class="plSeg">你路過一扇亮著燈的窗，</span><span class="plSeg">一隻小絨鼠探出頭來。</span></p>
    <p style="font-size:14px;opacity:.7"><span class="plSeg">單人免費試玩・約 15 分鐘・</span><span class="plSeg">${document.querySelector('meta[name="sasa-full"]') ? '進度會自動儲存' : '進度只存在這個試玩站'}</span></p>
    <button class="big" id="go">${S.started ? '繼續' : '開始'}</button>
    ${S.started ? '<br><button class="big sub" id="restart">從頭開始</button>' : ''}`);
  $('#go').onclick = () => {
    hideScreen();
    if (!S.started) {
      S.started = true; save();
      say([
        ['sasa_hi2', '你好，旅人。可以進來一下嗎。'],
        ['sasa_think', '今晚已經是第三次燈節夜了。時間一直回到同一個晚上，只有我記得。'],
        ['sasa_huh', '第一個晚上有人敲過我的窗，留下了東西。可是我那時在沙浴，沒看到是誰。'],
        ['sasa_ok', '可以幫我找找看嗎。點一下房間裡的東西就能調查。先從桌上那張紙開始。'],
      ]);
    }
  };
  // 「從頭開始」和「繼續」上下相鄰，很容易按錯：先問一次
  const r = $('#restart');
  if (r) r.onclick = () => {
    const ask = document.createElement('span'); ask.id = 'restartAsk'; ask.style.display = 'inline-block';
    ask.innerHTML = '<p style="margin:14px 0 8px">現在的進度會清掉，確定嗎？</p><button class="big sub" id="restartYes">從頭開始</button> <button class="big" id="restartNo">先不要</button>';
    $('#go').classList.add('hidden'); r.replaceWith(ask);
    $('#restartYes').onclick = reset; $('#restartNo').onclick = startScreen; $('#restartNo').focus();
  };
}
function reset() { try { localStorage.removeItem(SAVE_KEY); } catch {} S = defaultState(); location.reload(); }
$('#btnMenu').onclick = () => { if (!S.done) startScreen(); };

// ---------- 計時 ----------
function fmt(s) { return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }
setInterval(() => {
  if (S.started && !S.done && $('#screen').classList.contains('hidden') && !document.hidden) {
    S.elapsed++; $('#timer').textContent = fmt(S.elapsed);
    if (S.elapsed % 5 === 0) save();
  }
}, 1000);

// ---------- 起始引導（工單 #227） ----------
// 第一個謎題（抽屜的密碼）用手指帶著走：先看桌上的紙、再翻日記、再開抽屜，密碼還是自己算。抽屜打開以後就自己找。
// 只看現在的狀態決定指哪裡：先點別的、關掉再打開都接得回來。手感檔沒載到時不會有手指，照樣能玩。
function guideNow() {
  const busy = talking() || !$('#screen').classList.contains('hidden') || !$('#closeup').classList.contains('hidden');
  if (!S.started || S.done || S.f.drawerOpen || busy) return null;
  if (!S.f.sheet) return { hot: 'sheet', say: '先點這張紙看看' };
  if (!S.f.diary) return { hot: 'diary', say: '星期三洗了幾次？翻翻日記' };
  return { hot: 'drawer', say: '四天的次數都知道了，開抽屜' };
}
const pointAt = FX.pointer($('#plSceneBox'), $('#sceneWrap'));
if (pointAt) setInterval(() => pointAt(guideNow()), 200);

// ---------- 手機：房間可左右滑動 ----------
(function sceneScroll() {
  const wrap = $('#sceneWrap'), hintEl = $('#swipeHint');
  const center = () => { if (wrap.scrollWidth > wrap.clientWidth) wrap.scrollLeft = (wrap.scrollWidth - wrap.clientWidth) / 2; };
  addEventListener('load', center);
  let w = innerWidth; addEventListener('resize', () => { if (innerWidth === w) return; w = innerWidth; center(); }); // 只有轉向才置中；網址列收起來也會叫 resize，那時不要把房間捲走
  ['touchmove', 'wheel', 'pointerdown'].forEach((ev) => wrap.addEventListener(ev, () => hintEl.classList.add('gone'), { passive: true }));
})();

// ---------- 啟動 ----------
function restoreScene() {
  // 舊版的 bug 可能讓道具沒拿到，這裡補回來
  const got = (id) => S.inv.includes(id);
  if (S.f.drawerOpen && !S.f.torch && !got('flashlight')) S.inv.push('flashlight');
  if (S.f.tookBattery && !S.f.torch && !got('battery')) S.inv.push('battery');
  if (S.f.boxOpen && !S.f.tubDone && !got('sieve')) S.inv.push('sieve');
  if (S.f.tubDone && !S.done) S.done = true;
  save();
  if (S.f.boxFound) document.getElementById('boxShape').setAttribute('opacity', '1');
  if (S.f.boxOpen && !S.f.tubDone) document.getElementById('tubGlow').classList.add('on');
  $('#timer').textContent = fmt(S.elapsed);
}
restoreScene();
renderInv();
if (S.done) showEnd(); else startScreen();
