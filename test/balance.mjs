// 遊び方ごとの勝率を比べる。どれか1つだけが強すぎないかを見る。 node test/balance.mjs [回数] [main|ninety|duel]
// 遊び方ごとに別スレッドで並べて動かす。
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { Match, seeded } from '../src/sim.js';
import { CFG } from '../src/config.js';
const N = +process.argv[2] || 600, dt = 1 / 60;

// 人のまね。hold = 握る長さ、go = 走り出す条件（armed: 玉を持つ相手の数）、duck = 前ぶれを見て隠れられる確率
export function play(seed, { hold, go, near }, opt = { stage: 'yard', level: 2 }, duckP = 0.55) {
  const r = seeded(seed), m = new Match(r, opt); let duck = 0, tell = null, seen = 0, think = 0, packing = true; const used = [0, 0, 0];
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
// ---- 90個勝負。aim = 構えてから投げるまで、move = 前へ出るか
export function playNinety(seed, { aim, move, shift }, stage) {
  const r = seeded(seed), m = new Match(r, { stage, level: CFG.ninety.level, mode: 'ninety' }); let duck = 0, tell = null, think = 0;
  while (!m.over) {
    m.events.length = 0; m.step(dt); const p = m.me;
    for (const e of m.events) if (e.type === 'windup' && e.who.team < 0 && e.who.target === p && r() < 0.55) tell = 0.32;
    if (tell !== null && (tell -= dt) <= 0) { tell = null; duck = 0.6; }
    if (duck > 0) { duck -= dt; p.grip(false); continue; }
    if (p.state !== 'hide' && p.state !== 'grip') continue;
    if (move && (think -= dt) <= 0) { think = 0.5; const o = m.options(p).filter(o => o.z < p.z - 1 && o.z > -2).sort((a, b) => a.d - b.d)[0]; if (o && !m.foes(p).some(f => f.exposed) && m.run(p, o)) continue; }
    if (shift && p.still > 5 && !m.foes(p).some(f => f.armed && f.exposed)) { const o = m.options(p).filter(o => o.z > 0).sort((a, b) => a.d - b.d)[0]; if (o && m.run(p, o)) continue; }
    p.grip(true);
    if (p.state === 'grip' && p.hold && p.aim >= aim) { const show = m.foes(p).filter(f => (f.exposed && f.stance > 0.6) || !m.covered(f, p)); if (show[0]) m.throwAt(p, show[0]); }
  }
  return { ...m.over, time: m.time, pts: m.points, mine: m.stats };
}
const ninety = { 'すぐ投げる': { aim: 0.3 }, '半分構える': { aim: 0.6 }, 'しっかり構える': { aim: 1 }, '前へ出て構える': { aim: 0.6, move: true }, 'ときどき壁を移る': { aim: 0.6, shift: true } };

// ---- 1対1。同じ決まりで、遊び方どうしを戦わせる
function hand(a, s, r) {
  let duck = 0, tell = null, think = 0, packing = true, seen = 0;
  return m => {
    for (const e of m.events) if (e.type === 'windup' && e.who !== a && r() < 0.6) tell = 0.25;
    if (tell !== null && (tell -= dt) <= 0) { tell = null; duck = 0.6; }
    if (duck > 0) { duck -= dt; a.grip(false); return; }
    if (a.state !== 'hide' && a.state !== 'grip') { packing = true; return; }
    const f = m.foes(a)[0], show = f && ((f.exposed && f.stance > 0.6) || !m.covered(f, a)); seen = show ? seen + dt : 0;
    if ((think -= dt) <= 0) {
      think = 0.3;
      if (s.go(f?.armed || f?.state === 'grip' ? 1 : 0)) { const o = m.options(a).filter(o => o.to === 'flag' || (a.z - o.z) * a.team > 1).sort((p, q) => (q.to === 'flag') - (p.to === 'flag') || p.d - q.d)[0]; if (o && m.run(a, o)) return; }
    }
    if (f && a.hold >= s.hold * 0.75 && a.hold >= 0.3 && (seen > 0.3 || (s.crack && a.hold >= 1.45))) { m.throwAt(a, f); return; }
    if (a.hold >= s.hold - 0.01) packing = false; else if (a.hold < s.hold * 0.75) packing = true;
    a.grip(packing);
  };
}
const duel = { '動かず粉': strats['動かず粉'], '動かず普通': strats['動かず普通'], '動かず固い': strats['動かず固い'], '壁を崩す': { hold: 1.5, go: never, crack: true }, 'ひたすら走る': { hold: 0.8, go: blind }, '数えて走る': { hold: 1, go: a => a === 0 } };
export function playDuel(seed, x, y, stage) {
  const r = seeded(seed), m = new Match(r, { stage, mode: 'duel' }), A = hand(m.me, x, r), B = hand(m.rival, y, r);
  while (!m.over) { A(m); B(m); m.events.length = 0; m.step(dt); }
  return { ...m.over, time: m.time };
}
const STAGES = ['yard', 'park', 'lot', 'night'], pc = (a, n) => Math.round(a / n * 100) + '%';
if (!isMainThread && workerData?.kind === 'ninety') {
  const n = Math.ceil(N / 3), cells = CFG.ninety.stages.map(stage => { let w = 0, t = 0, a = 0, b = 0, h = 0, c = 0; for (let k = 0; k < n; k++) { const g = playNinety(k + 1, ninety[workerData.name], stage); w += g.team > 0; t += g.time; a += g.pts[1]; b += g.pts[-1]; h += g.mine.hits; c += g.kind === 'time'; } return `${stage} ${pc(w, n)}(${(a / n).toFixed(1)}-${(b / n).toFixed(1)} 自分${(h / n).toFixed(1)} ${Math.round(t / n)}秒 時間切れ${pc(c, n)})`; });
  parentPort.postMessage(`90個 ${workerData.name}: ${cells.join('  ')}`);
} else if (!isMainThread && workerData?.kind === 'duel') {
  let all = 0, t = 0, ahead = 0, none = 0; const n = Math.ceil(N / 6), ks = Object.keys(duel), cells = ks.map(o => { let w = 0; for (let k = 0; k < n; k++) for (const [i, stage] of STAGES.entries()) { const flip = (k + i) % 2, g = flip ? playDuel(k + 1, duel[o], duel[workerData.name], stage) : playDuel(k + 1, duel[workerData.name], duel[o], stage), q = flip ? -g.team : g.team; w += q > 0 ? 1 : q ? 0 : 0.5; none += !g.team; ahead += g.kind === 'ahead'; t += g.time; } all += w; return `${o} ${pc(w, n * 4)}`; }), tot = n * 4 * ks.length;
  parentPort.postMessage(`1対1 ${workerData.name}: 平均${pc(all, tot)} (${Math.round(t / tot)}秒 時間切れ${pc(ahead, tot)} 引き分け${pc(none, tot)})  対 ${cells.join(' ')}`);
} else if (!isMainThread && workerData?.name) {
  const cells = STAGES.map((stage, i) => {
    let w = 0, l = 0, f = 0, t = 0; const u = [0, 0, 0];
    for (let k = 0; k < N; k++) { const g = play(k + 1, strats[workerData.name], { stage, level: workerData.level ?? i }); t += g.time; w += g.team > 0; l += g.team < 0; f += g.team > 0 && g.kind === 'flag'; g.used.forEach((v, j) => { u[j] += v; }); }
    return `${stage} ${Math.round(w / N * 100)}%(旗${Math.round(f / N * 100)} ${Math.round(t / N)}秒 玉${u.map(v => (v / N).toFixed(0)).join('/')})`;
  });
  parentPort.postMessage(`${workerData.name}: ${cells.join('  ')}`);
} else if (process.argv[1]?.endsWith('balance.mjs')) {
  console.log('勝率（旗で勝った割合、平均時間、投げた玉 粉/普通/固い）。舞台ごとの本番の強さで');
  const only = process.argv[3], jobs = [...Object.keys(strats).map(name => ({ kind: 'main', name })), ...Object.keys(ninety).map(name => ({ kind: 'ninety', name })), ...Object.keys(duel).map(name => ({ kind: 'duel', name }))].filter(j => !only || j.kind === only);
  (await Promise.all(jobs.map(job => new Promise((ok, ng) => { new Worker(new URL(import.meta.url), { workerData: job, argv: process.argv.slice(2) }).on('message', ok).on('error', ng); })))).forEach(r => console.log(r));
}
