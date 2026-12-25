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
  ['tap', 0.07, t => tone(560, t) * Math.exp(-t * 50) * 0.4],
  ['start', 0.6, (t, u) => tone(2150 + 90 * tone(28, t), t) * Math.min(1, t * 60) * Math.min(1, (1 - u) * 8) * 0.22],
  ['win', 1.3, notes([[523, 0, .4], [659, .13, .4], [784, .26, .4], [1047, .4, .9]])],
  ['lose', 1.1, notes([[440, 0, .5], [370, .22, .5], [294, .46, .6]])],
];
export async function loadAudio(progress) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC({ latencyHint: 'interactive' });
  out = ctx.createGain(); out.gain.value = muted ? 0 : 0.8; out.connect(ctx.destination);
  for (let i = 0; i < RECIPES.length; i++) {
    make(...RECIPES[i]);
    progress((i + 1) / RECIPES.length);
    await new Promise(r => setTimeout(r));
  }
}
export const audioReady = () => Object.keys(buf).length;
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
