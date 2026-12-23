import type { Sfx } from '../core/challenge.ts';
import { saves } from './saves.ts';

interface Tone { wave: OscillatorType; from: number; to?: number; at?: number; length: number; gain: number }

const chord = (notes: readonly number[], gap: number, length: number, gain: number, wave: OscillatorType = 'triangle'): Tone[] =>
  notes.map((from, i) => ({ wave, from, at: i * gap, length, gain }));

const TONES: Record<Sfx, readonly Tone[]> = {
  tap: [{ wave: 'triangle', from: 660, to: 520, length: 0.05, gain: 0.18 }],
  pop: [{ wave: 'sine', from: 320, to: 820, length: 0.09, gain: 0.32 }],
  thud: [{ wave: 'sine', from: 135, to: 46, length: 0.2, gain: 0.75 }],
  ding: [{ wave: 'sine', from: 1175, length: 0.5, gain: 0.24 }, { wave: 'sine', from: 2350, length: 0.25, gain: 0.08 }],
  whoosh: [],
  fail: [{ wave: 'triangle', from: 330, to: 294, length: 0.22, gain: 0.3 }, { wave: 'triangle', from: 247, to: 165, at: 0.17, length: 0.4, gain: 0.32 }],
  win: [...chord([523, 659, 784, 1047], 0.085, 0.34, 0.26), ...chord([1568, 2093], 0.09, 0.5, 0.07, 'sine').map((t) => ({ ...t, at: t.at! + 0.34 }))],
  level: [...chord([392, 523, 659, 784, 1047, 1319], 0.1, 0.42, 0.24), ...chord([523, 659, 784, 1047], 0, 1.3, 0.13).map((t) => ({ ...t, at: 0.66 }))],
};
/** Filtered noise: [seconds, from Hz, to Hz, gain]. */
const NOISE: Partial<Record<Sfx, readonly [number, number, number, number]>> = {
  tap: [0.02, 3200, 2200, 0.12],
  thud: [0.07, 420, 160, 0.4],
  whoosh: [0.4, 380, 1900, 0.35],
};
const SAME_GAP_MS = 45; // a sound asked for every step must not pile up

let audio: AudioContext | undefined;
let out: AudioNode;
let hiss: AudioBuffer;
const last: Partial<Record<Sfx, number>> = {};

/** Browsers allow sound only after the player has done something. */
function wake(): void {
  if (!audio) {
    audio = new AudioContext();
    const limiter = audio.createDynamicsCompressor();
    const master = audio.createGain();
    master.gain.value = 0.55;
    out = master;
    master.connect(limiter).connect(audio.destination);
    hiss = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate);
    const samples = hiss.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  if (audio.state === 'suspended') void audio.resume();
}
if (typeof AudioContext !== 'undefined') for (const type of ['pointerup', 'keydown']) addEventListener(type, wake, { capture: true, passive: true });

function envelope(start: number, length: number, gain: number): GainNode {
  const g = audio!.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, start + length);
  g.connect(out);
  return g;
}

export function playSound(name: Sfx, volume = 1): void {
  if (!audio || audio.state !== 'running' || saves.muted || volume <= 0) return;
  const now = performance.now();
  if (now - (last[name] ?? -Infinity) < SAME_GAP_MS) return;
  last[name] = now;
  const level = Math.min(1.5, volume), t0 = audio.currentTime + 0.005;
  for (const { wave, from, to = from, at = 0, length, gain } of TONES[name]) {
    const osc = audio.createOscillator(), start = t0 + at;
    osc.type = wave;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + length);
    osc.connect(envelope(start, length, gain * level));
    osc.start(start);
    osc.stop(start + length + 0.02);
  }
  const noise = NOISE[name];
  if (!noise) return;
  const [length, from, to, gain] = noise;
  const source = audio.createBufferSource(), filter = audio.createBiquadFilter();
  source.buffer = hiss;
  filter.type = 'bandpass';
  filter.Q.value = 0.8;
  filter.frequency.setValueAtTime(from, t0);
  filter.frequency.exponentialRampToValueAtTime(to, t0 + length);
  source.connect(filter).connect(envelope(t0, length, gain * level));
  source.start(t0);
  source.stop(t0 + length + 0.02);
}
