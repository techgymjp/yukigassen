// 音はすべて計算で作る。読み込み画面のあいだに波形を作り終え、試合中は鳴らすだけ。
let ctx, out, muted = false;
const buf = {};
const RATE = 22050;
function make(name, sec, fn) {
  const n = Math.floor(sec * RATE), b = ctx.createBuffer(1, n, RATE), d = b.getChannelData(0);
  let lp = 0;
  const low = (x, k) => (lp += (x - lp) * k);
  for (let i = 0; i < n; i++) d[i] = fn(i / RATE, i / n, low);
  buf[name] = b;
}
const noise = () => Math.random() * 2 - 1;
const tone = (f, t) => Math.sin(6.2832 * f * t);
const notes = list => t => list.reduce((s, [f, at, len]) => {
  const u = t - at; return u < 0 || u > len ? s : s + (tone(f, u) + tone(f * 2, u) * 0.3) * Math.exp(-u * 5) * Math.min(1, u * 200) * 0.35;
}, 0);
const RECIPES = [
  // 雪を握る「ギュッ」：細かく震える音
  ['squeak', 0.17, (t, u, low) => { const a = Math.sin(Math.PI * u) ** 0.7; return low((noise() * 0.7 + (tone(410 + 260 * u, t) > 0 ? 0.35 : -0.35)) * (0.55 + 0.45 * tone(68, t)), 0.35) * a; }],
  ['throw', 0.32, (t, u, low) => low(noise(), 0.1 + 0.5 * Math.sin(Math.PI * u)) * Math.sin(Math.PI * u) ** 2 * 0.9],
  ['paff', 0.55, (t, u, low) => low(noise(), 0.35 * (1 - u) ** 2 + 0.02) * Math.exp(-t * 9) * 1.8 + tone(95 - 60 * u, t) * Math.exp(-t * 16) * 0.6],
  ['thud', 0.25, (t, u, low) => low(noise(), 0.16) * Math.exp(-t * 18) * 1.6],
  ['crumble', 0.3, (t, u, low) => low(noise() * (Math.random() < 0.3 ? 1 : 0.15), 0.5) * Math.exp(-t * 9)],
  ['tick', 0.09, t => tone(1250, t) * Math.exp(-t * 45) * 0.45],
  ['warn', 0.16, t => (tone(740, t) + tone(1110, t) * 0.4) * Math.exp(-t * 17) * 0.45],
  ['steps', 0.3, (t, u, low) => low(noise(), 0.3) * (Math.exp(-t * 22) + 0.8 * Math.max(0, t > 0.15 ? Math.exp(-(t - 0.15) * 22) : 0)) * 0.9],
  ['alarm', 0.5, t => (Math.floor(t * 8) % 2 ? tone(880, t) : tone(660, t)) * Math.min(1, (0.5 - t) * 12) * 0.3],
  ['flag', 0.7, notes([[784, 0, .2], [988, .09, .2], [1175, .18, .5]])],
  ['crack', 0.6, (t, u, low) => low(noise(), 0.3 * (1 - u) + 0.03) * Math.exp(-t * 8) * 1.7 + (Math.random() < 0.004 * (1 - u) ? noise() * 0.6 : 0)],
  ['tap', 0.07, t => tone(560, t) * Math.exp(-t * 50) * 0.4],
  ['start', 0.6, (t, u) => tone(2150 + 90 * tone(28, t), t) * Math.min(1, t * 60) * Math.min(1, (1 - u) * 8) * 0.22],
  ['win', 1.3, notes([[523, 0, .4], [659, .13, .4], [784, .26, .4], [1047, .4, .9]])],
  ['lose', 1.1, notes([[440, 0, .5], [370, .22, .5], [294, .46, .6]])],
];
// ---- BGM ----
// 冬の校庭の、軽く弾む曲。土台と、試合が熱くなると重なる太鼓の2枚を、同時に回す。
const BEAT = 60 / 138, BARS = 16, LOOP = Math.round(BARS * 4 * BEAT * RATE);
const hz = n => 440 * 2 ** ((n - 69) / 12);
const CHORDS = [[50, 'M'], [57, 'M'], [59, 'm'], [55, 'M'], [50, 'M'], [57, 'M'], [55, 'M'], [57, 'M'], [59, 'm'], [54, 'm'], [55, 'M'], [50, 'M'], [52, 'm'], [57, 'M'], [50, 'M'], [57, 'M']];
// 旋律。[小節, 拍, 音, 長さ]
const TUNE = [
  [0, 0, 78, 1], [0, 1, 81, .5], [0, 1.5, 78, .5], [0, 2, 74, 1], [0, 3, 76, .5], [0, 3.5, 78, .5], [1, 0, 76, 1.5], [1, 1.5, 73, .5], [1, 2, 69, 1.5],
  [2, 0, 74, 1], [2, 1, 78, .5], [2, 1.5, 74, .5], [2, 2, 71, 1], [2, 3, 73, .5], [2, 3.5, 74, .5], [3, 0, 71, 1], [3, 1, 74, 1], [3, 2, 79, 1.5],
  [4, 0, 78, 1], [4, 1, 81, .5], [4, 1.5, 83, .5], [4, 2, 86, 1], [4, 3, 83, .5], [4, 3.5, 81, .5], [5, 0, 81, 1.5], [5, 1.5, 78, .5], [5, 2, 76, 1.5],
  [6, 0, 79, .5], [6, .5, 78, .5], [6, 1, 76, .5], [6, 1.5, 74, .5], [6, 2, 71, 1], [6, 3, 74, 1], [7, 0, 76, 2], [7, 2.5, 81, .5], [7, 3, 81, 1],
  [8, 0, 83, 1.5], [8, 1.5, 81, .5], [8, 2, 78, 1], [8, 3, 74, 1], [9, 0, 81, 1.5], [9, 1.5, 78, .5], [9, 2, 73, 1.5], [10, 0, 79, 1], [10, 1, 78, .5], [10, 1.5, 76, .5], [10, 2, 74, 1], [10, 3, 71, 1], [11, 0, 78, 1.5], [11, 1.5, 76, .5], [11, 2, 74, 1.5],
  [12, 0, 76, .5], [12, .5, 79, .5], [12, 1, 83, 1], [12, 2, 79, .5], [12, 2.5, 83, .5], [12, 3, 88, 1], [13, 0, 85, 1], [13, 1, 81, 1], [13, 2, 76, 1], [13, 3, 79, 1], [14, 0, 78, .5], [14, .5, 81, .5], [14, 1, 86, 2], [15, 0, 85, .5], [15, .5, 81, .5], [15, 1, 76, 1], [15, 2, 69, .5], [15, 2.5, 73, .5], [15, 3, 76, .5], [15, 3.5, 79, .5],
];
/** 1音ずつ書きこむ。終わりの余韻は先頭へ回し、つなぎ目を消す */
function put(d, at, sec, vol, fn) {
  const s = Math.round(at * BEAT * RATE), n = Math.round(sec * RATE);
  for (let i = 0; i < n; i++) d[(s + i) % LOOP] += fn(i / RATE) * vol * Math.min(1, i / 60, (n - i) / 200);
}
const bell = f => t => (Math.sin(6.2832 * f * t) + 0.32 * Math.sin(6.2832 * f * 3.01 * t) * Math.exp(-t * 9) + 0.12 * Math.sin(6.2832 * f * 5.4 * t) * Math.exp(-t * 20)) * Math.exp(-t * 4.2);
const pluck = f => t => { const w = 6.2832 * f * t; return (Math.sin(w) + 0.5 * Math.sin(2 * w) + 0.25 * Math.sin(3 * w)) * Math.exp(-t * 11); };
const bass = f => t => { const w = 6.2832 * f * t; return (Math.sin(w) + 0.35 * Math.sin(2 * w)) * Math.exp(-t * 4); };
const music = {};
async function makeMusic(progress) {
  const A = ctx.createBuffer(1, LOOP, RATE), B = ctx.createBuffer(1, LOOP, RATE), a = A.getChannelData(0), b = B.getChannelData(0);
  for (let bar = 0; bar < BARS; bar++) {
    const [root, q] = CHORDS[bar], at = bar * 4, tri = [0, q === 'm' ? 3 : 4, 7];
    for (const [m, beat, n, len] of TUNE) if (m === bar) { put(a, at + beat, Math.max(0.7, len * BEAT + 0.4), 0.17, bell(hz(n))); if (bar >= 8) put(a, at + beat, 0.4, 0.05, pluck(hz(n - 12))); }
    for (let k = 0; k < 4; k++) {
      put(a, at + k, 0.5, 0.2, bass(hz(root - 12 + (k % 2 ? 7 : 0))));
      for (const i of tri) put(a, at + k + 0.5, 0.28, 0.055, pluck(hz(root + 12 + i)));
      for (const o of [0, 0.5]) { let lp = 0; put(a, at + k + o, 0.09, o ? 0.045 : 0.075, t => { const x = noise(), y = x - lp; lp = x; return y * Math.exp(-t * 45) + 0.4 * tone(5200, t) * Math.exp(-t * 60); }); }  // 鈴
      // 重ねる太鼓と、刻む低音
      put(b, at + k, 0.25, 0.42, t => Math.sin(6.2832 * (52 * t + 3.2 * (1 - Math.exp(-t * 28)))) * Math.exp(-t * 14));
      if (k % 2) put(b, at + k, 0.18, 0.2, t => noise() * Math.exp(-t * 24) + tone(190, t) * Math.exp(-t * 30) * 0.6);
      for (let e = 0; e < 4; e++) put(b, at + k + e / 4, 0.12, e === 2 ? 0.1 : 0.06, pluck(hz(root + (e === 3 ? 12 : 0))));
      if (bar % 4 === 3 && k === 3) for (let e = 0; e < 4; e++) put(b, at + 3 + e / 4, 0.1, 0.1 + e * 0.04, t => noise() * Math.exp(-t * 30));
    }
    progress((bar + 1) / BARS); await new Promise(r => setTimeout(r));
  }
  music.A = A; music.B = B;
}
/** 最初に触れたあとで呼ぶ。2枚を同時に鳴らし始め、強さだけを変える */
export function startMusic() {
  if (!ctx || !music.A || music.on) return;
  music.on = true; const at = ctx.currentTime + 0.05;
  for (const k of ['A', 'B', 'W']) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = music[k]; s.loop = true; g.gain.value = 0; s.connect(g).connect(out); s.start(at); music['g' + k] = g; music['s' + k] = s; }
}
let lastA = -1, lastB = -1;
/** base = 土台、heat = 太鼓。0〜1 */
export function mixMusic(base, heat) {
  if (!music.on || (base === lastA && heat === lastB)) return;
  lastA = base; lastB = heat;
  music.gA.gain.setTargetAtTime(base * 0.62, ctx.currentTime, 0.25); music.gB.gain.setTargetAtTime(heat * 0.55, ctx.currentTime, 0.35);
}
/** 吹雪の風。同じ雑音を回し、強さと高さだけを変える */
function makeWind() {
  const n = RATE * 4, b = ctx.createBuffer(1, n, RATE), d = b.getChannelData(0), over = RATE / 2, raw = new Float32Array(n + over); let l = 0, m = 0;
  for (let i = 0; i < raw.length; i++) { l += (noise() - l) * 0.09; m += (l - m) * 0.3; raw[i] = (l - m * 0.5) * 2.4; }
  for (let i = 0; i < n; i++) { const k = i < over ? i / over : 1; d[i] = raw[i] * Math.sqrt(k) + (i < over ? raw[n + i] * Math.sqrt(1 - k) : 0); }
  music.W = b;
}
let lastW = 0;
/** 0〜1 */
export function blow(x) {
  x = Math.round(x * 20) / 20; if (!music.on || x === lastW) return; lastW = x;
  music.gW.gain.setTargetAtTime(x * 0.75, ctx.currentTime, 0.3); music.sW.playbackRate.setTargetAtTime(0.7 + x * 0.6, ctx.currentTime, 0.4);
}
/** 舞台ごとに曲の速さを少し変える */
export function tempo(k) { if (music.on) for (const n of ['A', 'B']) music['s' + n].playbackRate.setTargetAtTime(k, ctx.currentTime, 0.2); }
export async function loadAudio(progress) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC({ latencyHint: 'interactive' });
  out = ctx.createGain(); out.gain.value = muted ? 0 : 0.8; out.connect(ctx.destination);
  for (let i = 0; i < RECIPES.length; i++) {
    make(...RECIPES[i]);
    progress((i + 1) / RECIPES.length * 0.3);
    await new Promise(r => setTimeout(r));
  }
  makeWind();
  await makeMusic(p => progress(0.3 + p * 0.7));
}
export const audioState = () => ({ sounds: Object.keys(buf).length, music: !!(music.A && music.B), playing: !!music.on, state: ctx?.state, buffers: music });
// 端末の決まりで、最初に触れた瞬間に音を有効にする
export function unlock() { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); }
export function suspend() { ctx?.suspend().catch(() => {}); }
export function setMuted(m) { muted = m; if (out) out.gain.value = m ? 0 : 0.8; }
export function play(name, { rate = 1, vol = 1 } = {}) {
  if (!ctx || muted || ctx.state !== 'running' || !buf[name]) return;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = buf[name]; s.playbackRate.value = rate; g.gain.value = vol;
  s.connect(g).connect(out); s.start();
}
