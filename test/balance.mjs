// 握り方ごとの勝率を比べる。どれか1つだけが強すぎないかを見る。 node test/balance.mjs
// 握り方ごとに別スレッドで並べて動かす。
import { Worker, isMainThread, workerData } from 'node:worker_threads';
import { Match } from '../src/sim.js';
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const N = +process.argv[2] || 1500, dt = 1 / 60;

// 人のまね。気づくまで0.3秒、前ぶれを見て隠れられるのは確率 duckP
export function play(seed, strat, duckP) {
  const r = rng(seed), m = new Match(r), p = m.player, e = m.enemy;
  const st = { up: false }, used = [0, 0, 0];
  let seen = 0, duck = 0, tell = null, safe = 0;
  while (!m.winner && m.time < 180) {
    m.events.length = 0; m.step(dt);
    for (const ev of m.events) {
      if (ev.type === 'windup' && r() < duckP) tell = 0.3;
      if (ev.type === 'throw' && ev.who === p) used[ev.ball.stage]++;
      if (ev.type === 'throw' && ev.who === e) safe = 2.2;      // 相手の手が空いた
      if (ev.type === 'ready') { duck = 0.25; tell = null; safe = 0; }
    }
    safe -= dt;
    seen = e.exposed ? seen + dt : 0;
    if (tell !== null && (tell -= dt) <= 0) { tell = null; duck = 1; }
    if (m.pause > 0) continue;
    if (duck > 0) { duck -= dt; p.grip(false); continue; }
    if (p.state === 'recover' || p.state === 'windup') continue;
    const { grip, fire } = strat({ p, e, seen: seen > 0.35, safe: safe > 0, st });
    if (fire && p.throwBall((r() - .5) * .15)) continue;
    p.grip(grip);
  }
  return { win: m.winner === p, used, time: m.time };
}
// camp: 構えたまま待つ。stock: 目標まで握ったら隠れ、ゆるんだら握り直す
const camp = T => ({ p, seen }) => ({ grip: true, fire: seen && p.hold >= T - .01 });
const stock = T => ({ p, seen, st }) => {
  if (p.hold >= T - .01) st.up = false; else if (p.hold < T * 0.7) st.up = true;
  return { grip: st.up, fire: seen && p.hold >= T * 0.7 };
};
const snap = T => ({ p, seen }) => ({ grip: seen || p.hold > 0.1 && p.state === 'grip', fire: seen && p.hold >= T - .01 });
export const strats = {
  '構え・普通': camp(0.8), '構え・固い': camp(1.5),
  '隠し・粉': stock(0.45), '隠し・普通': stock(0.8), '隠し・固い': stock(1.5),
  '見てから粉': snap(0.3), '見てから普通': snap(0.8), '見てから固い': snap(1.5),
  // 相手の手が空いたら固く握り、相手が出たら今ある玉で投げる
  '見て決める': ({ p, e, seen, safe }) => ({
    grip: safe ? p.hold < 1.5 : p.hold < 0.6,
    fire: seen && e.state !== 'recover' && p.hold >= 0.4,
  }),
};
const main = process.argv[1]?.endsWith('balance.mjs');
const duckPs = [0.4, 0.8];
if (main && isMainThread) {
  const rows = await Promise.all(duckPs.flatMap(duckP => Object.keys(strats).map(name => new Promise((ok, ng) => {
    new Worker(new URL(import.meta.url), { workerData: { duckP, name }, argv: process.argv.slice(2) }).on('message', ok).on('error', ng);
  }))));
  rows.forEach(r => console.log(r));
} else if (main) {
  const { parentPort } = await import('node:worker_threads');
  const { duckP, name } = workerData;
  let w = 0, u = [0, 0, 0], t = 0;
  for (let i = 0; i < N; i++) { const g = play(i + 1, strats[name], duckP); w += g.win; t += g.time; g.used.forEach((v, k) => u[k] += v); }
  parentPort.postMessage(`隠れ率${duckP} ${name}: 勝率${(w / N * 100).toFixed(0)}% 平均${(t / N).toFixed(0)}秒 玉[粉,普,固]=${u.map(v => (v / N).toFixed(1))}`);
}
