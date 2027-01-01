// 音效與背景音樂：全部用 WebAudio 即時合成，不用下載音檔。序章與各季各章共用。
// 旋律、和弦都是本專案自己寫的（授權紀錄見 docs/音樂授權紀錄.md），沒有用到任何外部音樂或音色檔。
// 手機要先有一次點擊才能出聲，所以第一次點畫面（或按鍵）時才建立 AudioContext、開始放背景音樂。
// 設定存在 localStorage：sasa-sfx-off（全部靜音）、sasa-vol-music、sasa-vol-sfx（0～100）。
// 頂列的喇叭按鈕打開聲音設定小面板（音樂音量、音效音量、全部靜音）。
(function () {
  const KEY = 'sasa-sfx-off', KEY_MUSIC = 'sasa-vol-music', KEY_SFX = 'sasa-vol-sfx';
  const load = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } };
  const store = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 無痕模式 */ } };
  const clamp = (v) => Math.max(0, Math.min(100, Math.round(+v) || 0));
  let off = load(KEY, '0') === '1';
  let volMusic = clamp(load(KEY_MUSIC, 60)), volSfx = clamp(load(KEY_SFX, 100));
  // 一個人玩（solo.html）：兩個角色各在一個 iframe，外層把 iframe 取名 solo0、solo1。
  // 背景音樂與通關樂句只由 solo0 放（不然會疊成兩份）；沒輪到的那一格由外層呼叫 Sfx.hush(true)，暫時不出音效也不震動。
  const SOLO = (() => { try { return window.parent !== window && /^solo[01]$/.test(window.name) ? window.name : ''; } catch { return ''; } })();
  let hushed = false;

  // 混音：音效一條、音樂一條，各自調音量，再一起進喇叭
  let ctx = null, sfxBus = null, musicBus = null;
  const level = (v, scale) => (off ? 0 : (v / 100) * scale);
  function applyVolume(fade = 0.15) {
    if (!ctx) return;
    const t = ctx.currentTime;
    sfxBus.gain.setTargetAtTime(level(volSfx, 1), t, fade / 3);
    musicBus.gain.setTargetAtTime(level(volMusic, 0.7) * (ducked ? 0 : 1), t, fade / 3);
  }
  const unlock = () => {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
      sfxBus = ctx.createGain(); musicBus = ctx.createGain();
      sfxBus.connect(ctx.destination); musicBus.connect(ctx.destination);
      musicBus.gain.value = 0; applyVolume(1.5); // 背景音樂慢慢淡入
    }
    if (ctx.state !== 'running') ctx.resume(); // iPhone 接完電話、切 App 回來時是 interrupted，不是 suspended
    Music.start();
  };
  addEventListener('pointerdown', unlock, { capture: true });
  ['pointerup', 'touchend', 'keydown'].forEach((ev) => addEventListener(ev, unlock, { capture: true })); // iPhone 有時只認放開的那一下

  // 一個音：頻率、開始時間、長度、波形、音量；slide 是結束頻率（滑音）；out 是接到哪一條（預設音效）
  function tone(f, at, len, type = 'sine', vol = 0.18, slide = null, out = sfxBus, abs = false) {
    const t = abs ? at : ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
  }
  // 濾過的白噪音：用來做木頭、紙、金屬的聲音（音樂裡的時鐘滴答也用它）
  function noise(at, len, freq, vol, out = sfxBus, abs = false) {
    const t = abs ? at : ctx.currentTime + at, n = Math.max(1, Math.floor(ctx.sampleRate * len)), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f).connect(g).connect(out); src.start(t);
  }
  const SOUNDS = {
    tick: () => tone(1400, 0, 0.04, 'square', 0.05), // 轉盤、按鈕
    pop: () => { tone(660, 0, 0.08, 'sine', 0.12); tone(990, 0.06, 0.1, 'sine', 0.1); }, // 新訊息
    item: () => { tone(784, 0, 0.1); tone(1175, 0.08, 0.18); }, // 拿到道具
    bad: () => tone(220, 0, 0.22, 'triangle', 0.16, 140), // 不對、打不開
    ok: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.08, 0.22, 'triangle', 0.15)), // 解開一關
    win: () => Music.clear(), // 通關：放這一季的通關樂句（背景音樂先停，樂句完再淡回來）
    // 以下是 3D 原型（ch1-3d）加的：抽屜、鎖、紙、鏡頭切換
    slide: () => noise(0, 0.28, 900, 0.16), // 拉抽屜
    rattle: () => [0, 0.07, 0.14].forEach((t) => noise(t, 0.05, 2200, 0.12)), // 鎖著，喀喀兩聲
    clack: () => { noise(0, 0.05, 3000, 0.2); tone(180, 0.04, 0.12, 'square', 0.08, 90); }, // 鎖打開
    paper: () => noise(0, 0.18, 4000, 0.08), // 拿起紙
    whoosh: () => noise(0, 0.25, 600, 0.05), // 換視角（很輕）
    stamp: () => { noise(0, 0.07, 700, 0.2); tone(150, 0, 0.14, 'sine', 0.2, 70); }, // 過關蓋章（common/feel.js）：悶悶的一聲「咚」
  };

  // ===================== 背景音樂 =====================
  // 每首曲子 8 小節循環，4/4 拍；旋律用「八分音符一格」記：音名＝下一個音、- ＝延長、. ＝休止。
  // 一輪完整旋律、一輪只剩和弦與低音（讓玩家喘口氣、專心解謎），交替播放。
  const midi = (name) => { // 'C#5' → MIDI 編號
    const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
    return 12 * (+m[3] + 1) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  };
  const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const chord = (s) => s.split(' ').map(midi);

  // 樂器（都很輕，不搶音效）。平常接音樂那一條；通關樂句時暫時接音效那一條
  let instOut = null;
  const out = () => instOut || musicBus;
  const INST = {
    // 音樂盒：正弦波＋高八度泛音，叮一聲慢慢消失
    box(n, t, len, v = 0.11) { tone(hz(n), t, Math.max(len, 0.9), 'sine', v, null, out(), true); tone(hz(n) * 2, t, 0.35, 'sine', v * 0.35, null, out(), true); },
    // 撥弦：三角波短音
    pluck(n, t, len, v = 0.09) { tone(hz(n), t, Math.min(len, 0.5) + 0.12, 'triangle', v, null, out(), true); },
    // 鐘：基音＋不和諧泛音（2.76 倍），像小鐘琴
    bell(n, t, len, v = 0.08) { tone(hz(n), t, 1.4, 'sine', v, null, out(), true); tone(hz(n) * 2.76, t, 0.5, 'sine', v * 0.3, null, out(), true); },
    // 笛子：正弦波＋顫音，慢慢進來
    flute(n, t, len, v = 0.07) {
      const o = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      o.type = 'sine'; o.frequency.value = hz(n); lfo.frequency.value = 5; lg.gain.value = hz(n) * 0.006;
      lfo.connect(lg).connect(o.frequency);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.12);
      g.gain.setValueAtTime(v, t + Math.max(0.13, len - 0.1)); g.gain.linearRampToValueAtTime(0.0001, t + len + 0.25);
      o.connect(g).connect(out()); o.start(t); lfo.start(t); o.stop(t + len + 0.3); lfo.stop(t + len + 0.3);
    },
    // 和弦墊底：兩個微微走音的三角波，過低通濾波，慢慢進慢慢出
    pad(notes, t, len, v = 0.022) {
      const f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'lowpass'; f.frequency.value = 1100;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.4);
      g.gain.setValueAtTime(v, t + len - 0.3); g.gain.linearRampToValueAtTime(0.0001, t + len + 0.2);
      f.connect(g).connect(out());
      notes.forEach((n) => [-4, 4].forEach((cents) => {
        const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(n); o.detune.value = cents;
        o.connect(f); o.start(t); o.stop(t + len + 0.3);
      }));
    },
    bass(n, t, len, v = 0.1) { tone(hz(n), t, len, 'triangle', v, null, out(), true); },
    clock(hi, t) { noise(t, 0.03, hi ? 3200 : 2400, 0.035, out(), true); }, // 時鐘滴答
  };

  // 各季主題曲（原創）。chords 每小節一組（兩組＝前後各半小節）；bass 是每格（八分音符）要不要彈低音：R 根音、5 五度、8 高八度、. 不彈
  const SONGS = {
    // 序章「沙沙的房間」：C 大調音樂盒，像午後的小房間
    prologue: {
      bpm: 88, lead: 'box',
      chords: ['C4 E4 G4', 'A3 C4 E4', 'F3 A3 C4', 'G3 B3 D4', 'C4 E4 G4', 'E3 G3 B3', ['F3 A3 C4', 'G3 B3 D4'], 'C4 E4 G4'],
      bass: 'R . . . 5 . . .',
      melody: [
        'E5 - G5 . C6 - G5 .', 'A5 - G5 E5 C5 - . .', 'F5 - A5 . C6 - A5 .', 'G5 - - - D5 . . .',
        'E5 - G5 . C6 - D6 .', 'B5 - G5 . E5 - . .', 'A5 - C6 . B5 - D6 .', 'C6 - - - - . . .',
      ],
    },
  };
  // 各季通關樂句（原創，2～3 秒）：[第幾格(八分音符), 音名, 長度(格)]，最後一個和弦拉長
  const CLEARS = {
    prologue: { bpm: 120, lead: 'box', notes: [[0, 'C5', 1], [1, 'E5', 1], [2, 'G5', 1], [3, 'C6', 4]], end: 'C4 E4 G4 C5' },
  };
  const CLEAR_VOL = { box: 0.16, pluck: 0.15, flute: 0.12, bell: 0.14 }; // 樂句比背景旋律大聲一點，跟原本通關音效差不多
  // 這一頁放哪一首：序章（根目錄）放序章那首。
  let seasonOf = () => 'prologue';
  // 把旋律字串展開成 [第幾格, MIDI, 長度(格)]
  function parseBar(s) {
    const out = [], tok = s.trim().split(/\s+/);
    tok.forEach((x, i) => {
      if (x === '-' || x === '.') return;
      let len = 1; while (tok[i + len] === '-') len++;
      out.push([i, midi(x), len]);
    });
    return out;
  }
  const BASS_STEP = { R: 0, 5: 7, 8: 12 };

  let ducked = false, resumeTimer = 0;
  const Music = {
    season: seasonOf(location.pathname),
    song: null, step: 0, next: 0, timer: 0, lastClear: -99,
    start() {
      if (!ctx || this.timer || !this.season || ducked || document.hidden || SOLO === 'solo1') return;
      this.song = this.song || prep(SONGS[this.season]);
      this.next = ctx.currentTime + 0.1;
      this.timer = setInterval(() => this.tick(), 90);
      this.tick();
    },
    stop() { clearInterval(this.timer); this.timer = 0; },
    // 排程：每次往後排 0.3 秒內要響的音（WebAudio 時間準，setInterval 只管排）
    tick() {
      if (ctx.state !== 'running') return;
      const s = this.song, eighth = 60 / s.bpm / 2;
      if (this.next < ctx.currentTime) this.next = ctx.currentTime + 0.05; // 分頁被節流後跳過落掉的音
      while (this.next < ctx.currentTime + 0.3) {
        if (level(volMusic, 1) > 0) { try { this.play(s, this.step, this.next, eighth); } catch { /* 音樂失敗不影響遊戲 */ } }
        this.step++; this.next += eighth;
      }
    },
    play(s, step, t, eighth) {
      const bars = s.melody.length, pos = step % 8, bar = Math.floor(step / 8) % bars, round = Math.floor(step / 8 / bars);
      const ch = s.chords[bar], split = Array.isArray(ch[0]); // split：這小節前後半各一個和弦
      if (pos === 0 || (pos === 4 && split)) INST.pad(split ? ch[pos === 0 ? 0 : 1] : ch, t, (split ? 4 : 8) * eighth);
      const b = s.bass[pos];
      if (b !== '.') {
        const root = (split ? ch[pos < 4 ? 0 : 1] : ch)[0] - 12;
        let gap = 1; while (gap < 8 && s.bass[(pos + gap) % 8] === '.') gap++; // 低音延長到下一個低音前
        INST.bass(root + BASS_STEP[b], t, gap > 1 ? gap * eighth * 0.95 : eighth * 1.6);
      }
      if (s.clock === 'offbeat' && pos % 2 === 1) INST.clock(pos % 4 === 1, t);
      if (s.clock === 'beat' && pos % 2 === 0) INST.clock(pos % 4 === 0, t);
      if (round % 2 === 0) s.melody[bar].forEach(([p, n, len]) => { if (p === pos) INST[s.lead](n, t, len * eighth); });
    },
    // 通關樂句：背景音樂淡出，放樂句（走音效那一條），樂句完幾秒後背景音樂淡回來
    clear() {
      // 章節的通關處理和通關畫面（common/polish.js）可能前後各叫一次 win：幾秒內只放一次
      if (ctx.currentTime - this.lastClear < 5) return;
      this.lastClear = ctx.currentTime;
      // 3D 版（ch1-3d）沒有背景音樂，但它是第一季第 1 章，放第一季的樂句
      const c = CLEARS[this.season || (/\/ch1-3d\//.test(location.pathname) ? 's1' : 'prologue')], eighth = 60 / c.bpm / 2, t0 = ctx.currentTime + 0.05;
      ducked = true; applyVolume(0.3); this.stop();
      const last = Math.max(...c.notes.map(([p, , len]) => p + len)), endAt = t0 + c.notes[c.notes.length - 1][0] * eighth;
      instOut = sfxBus; // 樂句算通關音效：跟著音效音量走
      try {
        c.notes.forEach(([p, n, len]) => INST[c.lead](midi(n), t0 + p * eighth, len * eighth, CLEAR_VOL[c.lead]));
        INST.pad(chord(c.end), endAt, 2.2, 0.03);
      } finally { instOut = null; }
      clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => { ducked = false; this.song = this.song || prep(SONGS[this.season]); this.step = 0; this.start(); applyVolume(3); }, (last * eighth + 6) * 1000);
    },
  };
  function prep(s) {
    return s && { ...s, melody: s.melody.map(parseBar), bass: s.bass.split(' '), chords: s.chords.map((c) => (Array.isArray(c) ? c.map(chord) : chord(c))) };
  }
  // 切到別的分頁或手機鎖屏：音樂停，回來再接著放
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) return Music.stop(); if (ctx.state !== 'running') ctx.resume().catch(() => {}); Music.start(); });

  const VIBE = { bad: 60, ok: [30, 40, 30], win: [40, 60, 40, 60, 80], slide: 12, rattle: [15, 30, 15], clack: 25 };
  let buzz = true; // 震動開關（3D 原型的設定面板可以關）

  // 聲音設定小面板（第一次打開時才建立）
  let panel = null, boundBtn = null;
  const ICON = (k) => `<i class="uic uic-${k}" aria-hidden="true"></i>`; // common/icons.css
  const showBtn = () => { if (boundBtn) { boundBtn.innerHTML = ICON(off ? 'mute' : 'sound'); boundBtn.title = '聲音設定'; boundBtn.setAttribute('aria-label', off ? '聲音設定（現在靜音）' : '聲音設定'); boundBtn.setAttribute('aria-expanded', panel && !panel.hidden ? 'true' : 'false'); } };
  function buildPanel() {
    const css = document.createElement('style');
    css.textContent = `
#sndPanel { position: fixed; z-index: 60; width: 230px; background: #fff8e8; color: #3a2e2a; border: 3px solid #3a2e2a; border-radius: 14px; padding: 10px 12px; box-shadow: 0 6px 18px rgba(0,0,0,.35); font-size: 15px; }
#sndPanel b { display: block; margin-bottom: 6px; }
#sndPanel label { display: flex; align-items: center; gap: 8px; margin: 6px 0; }
#sndPanel label span { width: 3em; flex: none; }
#sndPanel input[type=range] { flex: 1; accent-color: #c98a14; min-width: 0; }
#sndPanel output { width: 2.2em; text-align: right; font-variant-numeric: tabular-nums; opacity: .8; }
#sndPanel .mute { width: 100%; margin-top: 6px; background: #ffd54a; border: 3px solid #3a2e2a; border-radius: 12px; padding: 4px 10px; color: #3a2e2a; font-weight: 700; }
#sndPanel.off label { opacity: .45; }`;
    document.head.appendChild(css);
    panel = document.createElement('div');
    panel.id = 'sndPanel'; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', '聲音設定');
    panel.innerHTML = `<b>聲音設定</b>
      <label><span>音樂</span><input type="range" min="0" max="100" step="5" id="sndMusic" aria-label="背景音樂音量"><output id="sndMusicV"></output></label>
      <label><span>音效</span><input type="range" min="0" max="100" step="5" id="sndSfx" aria-label="音效音量"><output id="sndSfxV"></output></label>
      <button type="button" class="mute" id="sndMute"></button>`;
    document.body.appendChild(panel);
    const $m = panel.querySelector('#sndMusic'), $s = panel.querySelector('#sndSfx');
    $m.oninput = () => { Sfx.musicVolume = $m.value; sync(); };
    $s.oninput = () => { Sfx.sfxVolume = $s.value; sync(); };
    $s.onchange = () => Sfx.play('pop'); // 放開滑桿時試聽一下
    panel.querySelector('#sndMute').onclick = () => { Sfx.toggle(); sync(); };
    // 點面板外面就關
    addEventListener('pointerdown', (e) => { if (!panel.hidden && !panel.contains(e.target) && !boundBtn.contains(e.target)) close(); }, true);
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) close(); });
  }
  function sync() {
    if (!panel) return showBtn();
    panel.querySelector('#sndMusic').value = volMusic; panel.querySelector('#sndMusicV').textContent = volMusic;
    panel.querySelector('#sndSfx').value = volSfx; panel.querySelector('#sndSfxV').textContent = volSfx;
    panel.querySelector('#sndMute').innerHTML = off ? ICON('sound') + ' 開啟聲音' : ICON('mute') + ' 全部靜音';
    panel.classList.toggle('off', off);
    showBtn();
  }
  function open() {
    if (!panel) buildPanel();
    panel.hidden = false; sync();
    const r = boundBtn.getBoundingClientRect(), w = panel.offsetWidth;
    panel.style.top = `${Math.round(r.bottom + 6)}px`;
    panel.style.left = `${Math.round(Math.max(8, Math.min(innerWidth - w - 8, r.right - w)))}px`;
  }
  function close() { if (panel) panel.hidden = true; showBtn(); }

  // 別的分頁（或一個人玩的另一格）改了聲音設定：這邊跟著改
  addEventListener('storage', (e) => {
    if (e.key !== null && e.key !== KEY && e.key !== KEY_MUSIC && e.key !== KEY_SFX) return;
    off = load(KEY, '0') === '1'; volMusic = clamp(load(KEY_MUSIC, 60)); volSfx = clamp(load(KEY_SFX, 100));
    applyVolume(); sync();
  });

  window.Sfx = {
    play(name) {
      if (off) return;
      // 一個人玩：通關樂句只由放背景音樂的那一格（solo0）放一次；其他音效只有輪到的那一格出聲
      if (SOLO && name === 'win') { if (SOLO !== 'solo0') return; } else if (hushed) return;
      // 還沒碰過畫面就震動會被瀏覽器擋下來、在 console 記一筆錯誤（例如重新整理後直接看到通關畫面），所以先看有沒有碰過
      if (buzz && VIBE[name] && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) { try { navigator.vibrate(VIBE[name]); } catch { /* 有些瀏覽器不給震 */ } }
      if (!ctx || ctx.state !== 'running' || !SOUNDS[name]) return;
      try { SOUNDS[name](); } catch { /* 音效失敗不影響遊戲 */ }
    },
    // 說話聲（common/feel.js 對話逐字時用）：很輕、很短的一聲。pitch 是頻率（Hz），每個角色固定一個音高，每一聲再微微飄一點才不會像機器。
    // 跟其他音效一樣受靜音與 hush 控制；不震動。低音在手機喇叭上比較小聲，所以音量稍微補一點。
    talk(pitch) {
      if (off || hushed || !ctx || ctx.state !== 'running') return;
      const f = Math.max(140, Math.min(1400, +pitch || 440)) * (0.97 + Math.random() * 0.06);
      try { tone(f, 0, 0.05, 'triangle', 0.028 + 0.018 * Math.max(0, Math.min(1, (520 - f) / 300)), f * 0.92); } catch { /* 音效失敗不影響遊戲 */ }
    },
    get off() { return off; },
    // 一個人玩用：hush(true) 暫時不出音效（不存進設定）；unlock() 讓外層的「開始」按鈕幫這一格解鎖聲音
    hush(on) { hushed = !!on; },
    get hushed() { return hushed; },
    get solo() { return SOLO; },
    unlock,
    set haptics(on) { buzz = !!on; },
    get ctx() { return ctx; }, // 給 3D 原型的環境音用
    get season() { return Music.season; }, // 目前放哪一季的音樂（測試用；null＝不放）
    get playing() { return !!Music.timer; },
    get musicVolume() { return volMusic; },
    set musicVolume(v) { volMusic = clamp(v); store(KEY_MUSIC, volMusic); applyVolume(); },
    get sfxVolume() { return volSfx; },
    set sfxVolume(v) { volSfx = clamp(v); store(KEY_SFX, volSfx); applyVolume(); },
    // 全部靜音開關（音效＋音樂）
    toggle() {
      off = !off;
      store(KEY, off ? '1' : '0');
      applyVolume();
      if (!off) { unlock(); this.play('pop'); }
      sync();
      return off;
    },
    // 把頂列按鈕變成聲音設定開關
    bind(btn) {
      boundBtn = btn; btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-label', '聲音設定');
      showBtn();
      btn.onclick = () => { if (panel && !panel.hidden) close(); else open(); };
    },
  };
})();
