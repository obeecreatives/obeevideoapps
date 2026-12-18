import { SfxType } from '../types/editor';

let sharedLiveCtx: AudioContext | null = null;
const noiseBufferCache = new WeakMap<AudioContext, AudioBuffer>();

function getOrCreateLiveAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedLiveCtx || sharedLiveCtx.state === 'closed') {
    sharedLiveCtx = new AudioCtx();
  }
  if (sharedLiveCtx.state === 'suspended') {
    sharedLiveCtx.resume().catch(() => {});
  }
  return sharedLiveCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const existing = noiseBufferCache.get(ctx);
  if (existing) return existing;

  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.floor(sampleRate * 1.0);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  // Warm pink-tinted noise so filtered sweeps sound cinematic rather than harsh static
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.95 * b2 + white * 0.048;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.45));
  }

  noiseBufferCache.set(ctx, buffer);
  return buffer;
}

function createSoftClipCurve(amount = 24): Float32Array<ArrayBuffer> {
  const n = 256;
  const buffer = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((Math.PI + amount) * x) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

/**
 * Schedules a synthesized cinematic transition SFX on any Web Audio context & destination.
 * Works identically for live preview (ctx.destination) and HD video export (MediaStreamAudioDestinationNode).
 */
export function scheduleSfx(
  ctx: AudioContext,
  destination: AudioNode,
  type: SfxType,
  whenSec: number,
  volume = 0.75
): void {
  if (!type || type === 'none') return;
  const safeVol = Math.max(0.02, Math.min(1.0, volume));
  const t0 = Math.max(ctx.currentTime, whenSec);

  const master = ctx.createGain();
  master.gain.setValueAtTime(safeVol, t0);
  master.connect(destination);

  if (type === 'whoosh') {
    const dur = 0.36;
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(1.75, t0);
    bp.frequency.setValueAtTime(260, t0);
    bp.frequency.exponentialRampToValueAtTime(2400, t0 + dur * 0.42);
    bp.frequency.exponentialRampToValueAtTime(340, t0 + dur);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, t0);
    nGain.gain.linearRampToValueAtTime(0.85, t0 + dur * 0.36);
    nGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(master);

    // Subtle low air body so the whoosh feels weighty
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(155, t0);
    bodyOsc.frequency.exponentialRampToValueAtTime(58, t0 + dur * 0.85);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.001, t0);
    bodyGain.gain.linearRampToValueAtTime(0.28, t0 + dur * 0.25);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur * 0.9);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(master);

    noise.start(t0);
    noise.stop(t0 + dur + 0.02);
    bodyOsc.start(t0);
    bodyOsc.stop(t0 + dur + 0.02);
    return;
  }

  if (type === 'pop') {
    const dur = 0.14;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, t0);
    osc.frequency.exponentialRampToValueAtTime(148, t0 + 0.085);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(0.72, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

    osc.connect(gain);
    gain.connect(master);

    // Crisp micro-click harmonic transient
    const clickOsc = ctx.createOscillator();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(1750, t0);
    clickOsc.frequency.exponentialRampToValueAtTime(860, t0 + 0.028);

    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.001, t0);
    clickGain.gain.linearRampToValueAtTime(0.24, t0 + 0.004);
    clickGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.035);

    clickOsc.connect(clickGain);
    clickGain.connect(master);

    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
    clickOsc.start(t0);
    clickOsc.stop(t0 + 0.045);
    return;
  }

  if (type === 'riser') {
    const dur = 0.42;
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx);

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.Q.setValueAtTime(2.6, t0);
    hp.frequency.setValueAtTime(320, t0);
    hp.frequency.exponentialRampToValueAtTime(4400, t0 + dur * 0.92);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, t0);
    nGain.gain.exponentialRampToValueAtTime(0.62, t0 + dur * 0.85);
    nGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

    noise.connect(hp);
    hp.connect(nGain);
    nGain.connect(master);

    // Rising tonal shimmer
    const tone = ctx.createOscillator();
    tone.type = 'sawtooth';
    tone.frequency.setValueAtTime(190, t0);
    tone.frequency.exponentialRampToValueAtTime(620, t0 + dur * 0.9);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, t0);
    lp.frequency.exponentialRampToValueAtTime(2600, t0 + dur * 0.9);

    const tGain = ctx.createGain();
    tGain.gain.setValueAtTime(0.001, t0);
    tGain.gain.linearRampToValueAtTime(0.24, t0 + dur * 0.82);
    tGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

    tone.connect(lp);
    lp.connect(tGain);
    tGain.connect(master);

    noise.start(t0);
    noise.stop(t0 + dur + 0.02);
    tone.start(t0);
    tone.stop(t0 + dur + 0.02);
    return;
  }

  if (type === 'bass-drop') {
    const dur = 0.48;
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(135, t0);
    sub.frequency.exponentialRampToValueAtTime(36, t0 + 0.34);

    const shaper = ctx.createWaveShaper();
    shaper.curve = createSoftClipCurve(18);
    shaper.oversample = '2x';

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.001, t0);
    subGain.gain.linearRampToValueAtTime(0.88, t0 + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

    sub.connect(shaper);
    shaper.connect(subGain);
    subGain.connect(master);

    // Punchy digital transient for glitch / impact cut
    const punch = ctx.createBufferSource();
    punch.buffer = getNoiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1800, t0);
    lp.frequency.exponentialRampToValueAtTime(240, t0 + 0.075);

    const pGain = ctx.createGain();
    pGain.gain.setValueAtTime(0.001, t0);
    pGain.gain.linearRampToValueAtTime(0.5, t0 + 0.005);
    pGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.085);

    punch.connect(lp);
    lp.connect(pGain);
    pGain.connect(master);

    sub.start(t0);
    sub.stop(t0 + dur + 0.02);
    punch.start(t0);
    punch.stop(t0 + 0.1);
  }
}

/**
 * Triggers a synthesized SFX immediately on the browser's live audio output.
 */
export function playSfxLive(type: SfxType, volume = 0.75): void {
  if (!type || type === 'none') return;
  const ctx = getOrCreateLiveAudioContext();
  if (!ctx) return;
  scheduleSfx(ctx, ctx.destination, type, ctx.currentTime + 0.005, volume);
}
