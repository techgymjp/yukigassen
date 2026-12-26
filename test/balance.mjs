// 遊び方ごとの勝率を比べる。どれか1つだけが強すぎないかを見る。 node test/balance.mjs [回数]
// 遊び方ごとに別スレッドで並べて動かす。
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { Match } from '../src/sim.js';
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const N = +process.argv[2] || 600, dt = 1 / 60;

// 人のまね。hold = 握る長さ、go = 走り出す条件（armed: 玉を持つ相手の数）、duck = 前ぶれを見て隠れられる確率
export function play(seed, { hold, go, near }, duckP = 0.55) {
  const r = rng(seed), m = new Match(r); let duck = 0, tell = null, seen = 0, think = 0, packing = true; const used = [0, 0, 0];
  while (!m.over) {
    m.events.length = 0; m.step(dt); const p = m.me;
    for (const e of m.events) {
      if (e.type === 'windup' && e.who.team < 0 && e.who.target === p && r() < duckP) tell = 0.32;
      if (e.type === 'throw' && e.who === p) used[e.ball.stage]++;
      if (e.type === 'switch') { duck = 0.5; tell = null; packing = true; }
    }
    if (tell !== null && (tell -= dt) <= 0) { tell = null; duck = 0.8; }
    if (duck > 0) { duck -= dt; p.grip(false); continue; }
    if (p.state !== 'hide' && p.state !== 'grip') { packing = true; continue; }
    const foes = m.foes(p), show = foes.filter(f => (f.exposed && f.stance > 0.6) || !m.covered(f, p));
    seen = show.length ? seen + dt : 0;
    if ((think -= dt) <= 0) {
      think = 0.3;                              // 判断は0.3秒ごと
      const armed = foes.filter(f => f.armed || f.state === 'grip').length;
      if (go(armed, foes.length)) {
        const o = m.options(p).filter(o => o.to === 'flag' || o.z < p.z - 1).sort((a, b) => (b.to === 'flag') - (a.to === 'flag') || a.d - b.d)[0];
        if (o && m.run(p, o)) continue;
      }
    }
    const d = foes.length ? Math.min(...foes.map(f => Math.hypot(f.x - p.x, f.z - p.z))) : 9, T = near && d < 6 ? 0.35 : hold;
    if (seen > 0.35 && p.hold >= T * 0.75) { show.sort((a, b) => (b.state === 'run') - (a.state === 'run')); m.throwAt(p, show[0]); continue; }
    if (p.hold >= T - 0.01) packing = false; else if (p.hold < T * 0.75) packing = true;
    p.grip(packing);
  }
  return { ...m.over, used, time: m.time };
}
const never = () => false, blind = () => true, count = (a, n) => a === 0, bold = a => a <= 1;
export const strats = {
  '動かず粉': { hold: 0.35, go: never }, '動かず普通': { hold: 0.8, go: never }, '動かず固い': { hold: 1.5, go: never },
  'ひたすら走る': { hold: 0.8, go: blind }, '数えて走る': { hold: 1.4, go: count, near: true }, '大胆に走る': { hold: 1.4, go: bold, near: true },
};
if (!isMainThread && workerData?.name) {
  const s = strats[workerData.name], k = { flag: 0, out: 0, time: 0 }; let w = 0, l = 0, t = 0, u = [0, 0, 0];
  for (let i = 0; i < N; i++) { const g = play(i + 1, s); t += g.time; if (g.team > 0) { w++; k[g.kind]++; } else if (g.team < 0) l++; g.used.forEach((v, j) => { u[j] += v; }); }
  parentPort.postMessage(`${workerData.name}: 勝${(w / N * 100).toFixed(0)}% 負${(l / N * 100).toFixed(0)}% 平均${(t / N).toFixed(0)}秒 勝ち方[旗${k.flag} 全員${k.out} 時間${k.time}] 玉[粉,普,固]=${u.map(v => (v / N).toFixed(1))}`);
} else if (process.argv[1]?.endsWith('balance.mjs')) {
  (await Promise.all(Object.keys(strats).map(name => new Promise((ok, ng) => { new Worker(new URL(import.meta.url), { workerData: { name }, argv: process.argv.slice(2) }).on('message', ok).on('error', ng); })))).forEach(r => console.log(r));
}
