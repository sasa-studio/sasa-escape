// 音效：用 WebAudio 即時合成，不用下載音檔。序章與第1章共用。
// 手機要先有一次點擊才能出聲，所以第一次點畫面時才建立 AudioContext。
// 靜音設定存在 localStorage（sasa-sfx-off），頂列的 🔊 按鈕可切換。
(function () {
  const KEY = 'sasa-sfx-off';
  let ctx = null;
  let off = false;
  try { off = localStorage.getItem(KEY) === '1'; } catch { /* 無痕模式 */ }
  const unlock = () => {
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; } }
    if (ctx.state === 'suspended') ctx.resume();
  };
  addEventListener('pointerdown', unlock, { capture: true });

  // 一個音：頻率、開始時間、長度、波形、音量；slide 是結束頻率（滑音）
  function tone(f, at, len, type = 'sine', vol = 0.18, slide = null) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.02);
  }
  const SOUNDS = {
    tick: () => tone(1400, 0, 0.04, 'square', 0.05), // 轉盤、按鈕
    pop: () => { tone(660, 0, 0.08, 'sine', 0.12); tone(990, 0.06, 0.1, 'sine', 0.1); }, // 新訊息
    item: () => { tone(784, 0, 0.1); tone(1175, 0.08, 0.18); }, // 拿到道具
    bad: () => tone(220, 0, 0.22, 'triangle', 0.16, 140), // 不對、打不開
    ok: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.08, 0.22, 'triangle', 0.15)), // 解開一關
    win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.11, i === 5 ? 0.6 : 0.2, 'triangle', 0.16)), // 通關
  };
  const VIBE = { bad: 60, ok: [30, 40, 30], win: [40, 60, 40, 60, 80] };
  window.Sfx = {
    play(name) {
      if (off) return;
      if (VIBE[name] && navigator.vibrate) { try { navigator.vibrate(VIBE[name]); } catch { /* 有些瀏覽器不給震 */ } }
      if (!ctx || ctx.state !== 'running' || !SOUNDS[name]) return;
      try { SOUNDS[name](); } catch { /* 音效失敗不影響遊戲 */ }
    },
    get off() { return off; },
    toggle() {
      off = !off;
      try { localStorage.setItem(KEY, off ? '1' : '0'); } catch { /* 無痕模式 */ }
      if (!off) { unlock(); this.play('pop'); }
      return off;
    },
    // 把一顆按鈕變成靜音開關
    bind(btn) {
      const show = () => { btn.textContent = off ? '🔇' : '🔊'; btn.title = off ? '開啟音效' : '關閉音效'; };
      show(); btn.onclick = () => { this.toggle(); show(); };
    },
  };
})();
