// A soft paper "shff" made from filtered noise, plus a tiny haptic tick. Both are optional and fail silently.
let ctx = null;
export function pageTurnSound() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = ctx || new AC(); if (ctx.state === 'suspended') ctx.resume?.();
    const len = Math.floor(ctx.sampleRate * 0.24), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) { const x = i / len; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - x, 2.4) * Math.sin(Math.PI * Math.min(1, x * 6)) * 0.55; }
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.6;
    const g = ctx.createGain(); g.gain.value = 0.32;
    src.connect(f); f.connect(g); g.connect(ctx.destination); src.start();
  } catch { /* no audio: fine */ }
}
export const haptic = () => { try { navigator.vibrate?.(6); } catch { /* ignore */ } };
