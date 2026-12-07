// Generative audio (no asset files): ocean ambience, a slow modal pad, UI sound effects, and speech narration.
let ctx = null, master = null, musicGain = null, sfxGain = null, ambience = null, pad = null;
const prefs = () => JSON.parse(localStorage.getItem('saltmarsh.prefs') || '{}');

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  ctx = new AC(); master = ctx.createGain(); master.connect(ctx.destination);
  musicGain = ctx.createGain(); sfxGain = ctx.createGain(); musicGain.connect(master); sfxGain.connect(master);
  applyVolumes(); return ctx;
}
export function unlock() { const c = ensure(); if (c?.state === 'suspended') c.resume(); startMusic(); }
export function applyVolumes() {
  if (!ctx) return; const p = prefs();
  musicGain.gain.value = (p.music ?? 30) / 100 * 0.5; sfxGain.gain.value = (p.sfx ?? 70) / 100;
  if ((p.music ?? 30) === 0) stopMusic(); else startMusic();
}
function noiseBuffer(sec = 2) { const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate); const d = b.getChannelData(0); let last = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } return b; }
function startMusic() {
  if (!ctx || ambience || (prefs().music ?? 30) === 0) return;
  // Ocean: brown noise through a lowpass with slow swells
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer(4); src.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
  const swell = ctx.createGain(); swell.gain.value = 0.35; const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09; const lfoG = ctx.createGain(); lfoG.gain.value = 0.25; lfo.connect(lfoG); lfoG.connect(swell.gain);
  src.connect(lp); lp.connect(swell); swell.connect(musicGain); src.start(); lfo.start(); ambience = { src, lfo };
  // Pad: slow D-dorian chords
  const chords = [[146.8, 220, 261.6], [130.8, 196, 246.9], [174.6, 220, 261.6], [146.8, 174.6, 220]]; let i = 0;
  const voices = [0, 1, 2].map(() => { const o = ctx.createOscillator(); o.type = 'triangle'; const g = ctx.createGain(); g.gain.value = 0.0; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; o.connect(f); f.connect(g); g.connect(musicGain); o.start(); return { o, g }; });
  const step = () => { const ch = chords[i++ % chords.length]; const t = ctx.currentTime; voices.forEach((v, k) => { v.o.frequency.setTargetAtTime(ch[k], t, 1.2); v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0.05, t, 1.5); }); };
  step(); pad = { voices, timer: setInterval(step, 9000) };
}
function stopMusic() { if (ambience) { try { ambience.src.stop(); ambience.lfo.stop(); } catch {} ambience = null; } if (pad) { clearInterval(pad.timer); pad.voices.forEach(v => { try { v.o.stop(); } catch {} }); pad = null; } }

function tone(freq, dur = 0.2, type = 'sine', vol = 0.3, when = 0) { if (!ensure()) return; const t = ctx.currentTime + when; const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(sfxGain); o.start(t); o.stop(t + dur + 0.05); }
function click(when = 0, vol = 0.5, f = 2500) { if (!ensure()) return; const t = ctx.currentTime + when; const s = ctx.createBufferSource(); s.buffer = noiseBuffer(0.06); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f + Math.random() * 1500; const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); s.connect(bp); bp.connect(g); g.connect(sfxGain); s.start(t); }
export const sfx = {
  dice() { for (let i = 0; i < 7; i++) click(i * 0.07 + Math.random() * 0.03, 0.6 - i * 0.06); },
  crit() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.22, i * 0.09)); },
  fumble() { tone(220, 0.4, 'sawtooth', 0.12); tone(160, 0.6, 'sawtooth', 0.12, 0.15); },
  hit() { tone(110, 0.18, 'square', 0.18); click(0, 0.5, 400); },
  heal() { [392, 523, 659].forEach((f, i) => tone(f, 0.35, 'sine', 0.18, i * 0.08)); },
  bell() { tone(880, 0.6, 'sine', 0.15); tone(1320, 0.5, 'sine', 0.06, 0.02); },
  quest() { [392, 494, 587, 784].forEach((f, i) => tone(f, 0.4, 'triangle', 0.16, i * 0.12)); },
  levelup() { [262, 330, 392, 523, 659, 784].forEach((f, i) => tone(f, 0.5, 'triangle', 0.18, i * 0.1)); },
  turn() { tone(660, 0.15, 'triangle', 0.2); tone(990, 0.2, 'triangle', 0.15, 0.12); },
  tap() { click(0, 0.25, 3200); },
};

// ---- Text-to-speech narration via the browser's built-in voices (free, on-device)
export function voices() { return window.speechSynthesis ? speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang)) : []; }
export function speak(text) {
  const p = prefs(); if (!p.tts || !window.speechSynthesis) return;
  const clean = String(text).replace(/[*_#>]/g, '').replace(/\s+/g, ' ').trim(); if (!clean) return;
  const u = new SpeechSynthesisUtterance(clean); const v = voices().find(x => x.name === p.voice); if (v) u.voice = v;
  u.rate = p.ttsRate || 1; u.pitch = 0.95; speechSynthesis.speak(u);
}
export function stopSpeaking() { window.speechSynthesis?.cancel(); }
