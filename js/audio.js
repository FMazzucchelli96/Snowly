// Suoni sintetizzati: nessun file audio.
globalThis.SFX = (() => {
  let ac, out, noise; const last = {}; let on = true;
  const start = () => { if (ac) return ac.resume(); try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; } out = ac.createGain(); out.gain.value = on ? .35 : 0; out.connect(ac.destination); const b = noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; };
  const hit = (f, q, dur, vol, type = 'bandpass') => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime; s.buffer = noise; s.loop = true; b.type = type; b.frequency.value = f * (.85 + Math.random() * .3); b.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(b).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur); };
  const tone = (f, dur, vol, type = 'sawtooth', at = 0, to = f) => { const o = ac.createOscillator(), b = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(to, t + dur); b.type = 'lowpass'; b.frequency.value = 900; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .06); g.gain.linearRampToValueAtTime(0, t + dur); o.connect(b).connect(g).connect(out); o.start(t); o.stop(t + dur); };
  const S = {
    melee: [70, () => hit(2800, 9, .13, .5)], arrow: [110, () => hit(1500, 2, .16, .25)], rock: [200, () => hit(220, 1, .35, .7, 'lowpass')], boom: [300, () => { hit(120, .7, 1.4, 1.5, 'lowpass'); tone(60, 1.2, .5, 'sine', 0, 30); }],
    horn: [1500, () => { tone(147, .7, .3); tone(220, 1.3, .32, 'sawtooth', .5); }], alarm: [6000, () => { tone(196, .5, .3); tone(165, .8, .3, 'sawtooth', .45); }], cast: [200, () => { tone(330, .7, .2, 'triangle', 0, 660); tone(495, .8, .15, 'triangle', .1, 990); }],
    ok: [60, () => tone(260, .09, .16, 'triangle')], no: [150, () => tone(120, .18, .25, 'square')], ready: [300, () => { tone(392, .25, .2, 'triangle'); tone(523, .4, .2, 'triangle', .14); }], fall: [250, () => hit(160, .8, .9, 1, 'lowpass')],
  };
  return { start, play(k) { if (!ac || !on) return; const n = performance.now(); if (n - (last[k] || 0) < S[k][0]) return; last[k] = n; S[k][1](); }, toggle() { on = !on; if (out) out.gain.value = on ? .35 : 0; return on; } };
})();
