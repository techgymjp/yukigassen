// 画面や音を持たない試合の中身。テストからもそのまま動かせる。
import { CFG } from './config.js';

const lerp = (a, b, t) => a + (b - a) * t;
const F = CFG.field, W = F.walls;
export const MIN_HOLD = CFG.balls[0].hold;
export const MAX_HOLD = CFG.balls.at(-1).hold;
export function ballStage(h) { let s = -1; CFG.balls.forEach((b, i) => { if (h >= b.hold - 1e-6) s = i; }); return s; }
function mix(h, get) {
  const b = CFG.balls;
  if (h <= b[0].hold) return get(b[0], 0);
  for (let i = 1; i < b.length; i++) if (h <= b[i].hold) return lerp(get(b[i - 1], i - 1), get(b[i], i), (h - b[i - 1].hold) / (b[i].hold - b[i - 1].hold));
  return get(b.at(-1), b.length - 1);
}
export const ballRadius = h => h < MIN_HOLD ? lerp(0.05, CFG.balls[0].radius, h / MIN_HOLD) : mix(h, b => b.radius);

class Actor {
  constructor(team, role, spot) {
    // no は見た目の並び。自分の組 0-2、相手の組 3-5
    Object.assign(this, { team, role, spot, no: (team > 0 ? 0 : 3) + role, aim: 0, state: 'hide', hold: 0, stance: 0, t: 0, face: 0, guard: 0, vx: 0, vz: 0, human: false, throws: 0, hits: 0, target: null, still: 0 });
    this.x = W[spot].x; this.z = W[spot].z + team * F.cover;
  }
  get alive() { return this.state !== 'out'; }
  /** 当てられる姿勢か */
  get exposed() { return this.alive && this.state !== 'hide'; }
  get armed() { return this.alive && this.hold >= MIN_HOLD; }
  grip(on) {
    if (on && this.state === 'hide') { this.state = 'grip'; this.t = 0; } else if (!on && this.state === 'grip') { this.state = 'hide'; this.t = 0; }
  }
}

/** 決まった数から始まる乱数。「今日の雪」で全員を同じ条件にする */
export const seeded = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

export class Match {
  constructor(rand = Math.random, { stage = 'yard', level = 0, mode = '' } = {}) {
    const duel = mode === 'duel', ninety = mode === 'ninety', lesson = this.lesson = mode === 'lesson';
    this.mode = mode; this.stock = ninety ? { 1: CFG.ninety.stock, [-1]: CFG.ninety.stock } : null; this.points = { 1: 0, [-1]: 0 };
    this.stage = stage; this.env = CFG.stages[stage]; this.level = CFG.levels[level]; this.wind = 0;
    this.walls = W.map(w => ({ ...w, full: w.h, rows: CFG.wall.rows }));
    this.rand = rand; this.balls = []; this.events = []; this.time = 0; this.left = duel ? CFG.duel.time : ninety ? CFG.ninety.time : CFG.time; this.over = null; this.revived = 0;
    this.actors = []; this.lastThrow = { 1: -9, [-1]: -9 };
    this.stats = { throws: 0, hits: 0 };
    for (const team of [1, -1]) {
      const base = W.map((w, i) => i).filter(i => W[i].z * team > 6);
      (duel || lesson ? [1] : [0, 1, 2]).forEach(role => { const a = new Actor(team, role, duel || lesson ? CFG.duel.from + (team > 0 ? 0 : W.length / 2) : base[role]); this.plan(a); a.brain.wait += 0.7 + rand() * 0.6; this.actors.push(a); });
    }
    this.gusts = Array.from({ length: 14 }, () => rand() < 0.5 ? -1 : 1);
    this.me = this.actors.find(a => a.no === 1); this.me.human = true;
    this.rival = duel ? this.actors.find(a => a.no === 4) : null; if (duel) this.rival.human = true;   // 1対1の、向かいの人
  }
  emit(type, data) { this.events.push({ type, ...data }); }
  gauss() { return (this.rand() + this.rand() + this.rand() - 1.5) * 2; } // 標準偏差 1
  u([a, b]) { return lerp(a, b, this.rand()); }
  bot(a) { return a.team > 0 ? CFG.bots.ally : CFG.bots.foe; }
  side(team) { return this.actors.filter(a => a.team === team && a.alive); }
  foes(a) { return this.side(-a.team); }

  /** 走っていける先。壁の番号か 'flag' */
  options(a) {
    if (a.state !== 'hide' && a.state !== 'grip') return [];
    const out = [];
    W.forEach((w, i) => {
      if (this.walls[i].h < CFG.wall.safe || this.actors.some(o => o.alive && o.spot === i)) return;
      const x = w.x, z = w.z + a.team * F.cover, d = Math.hypot(x - a.x, z - a.z);
      if (d <= CFG.run.max) out.push({ to: i, x, z, d });
    });
    if (this.stock || this.lesson) return out; // 90個勝負と練習に旗はない
    const z = -a.team * F.flagZ, d = Math.hypot(a.x, z - a.z);
    if (d <= CFG.run.max) out.push({ to: 'flag', x: 0, z, d });
    return out;
  }
  run(a, o) {
    if (!o || this.over || (a.state !== 'hide' && a.state !== 'grip')) return false;
    const sp = (o.to === 'flag' ? CFG.run.flagSpeed : CFG.run.speed) * this.env.run;
    a.still = 0;
    a.state = 'run'; a.t = 0; a.spot = o.to; a.goal = o; a.vx = (o.x - a.x) / o.d * sp; a.vz = (o.z - a.z) / o.d * sp;
    a.face = Math.atan2(-a.vx, -a.vz);
    this.emit('run', { who: a, flag: o.to === 'flag' });
    return true;
  }
  /** 投げる。at は {x, z} か、ねらう人 */
  throwAt(a, at) {
    if (this.over || a.hold < MIN_HOLD || (a.state !== 'hide' && a.state !== 'grip')) return false;
    a.state = 'windup'; a.t = 0; a.target = at; a.windupTime = this.lesson && !a.human ? CFG.lesson.windup : this.rival ? mix(a.hold, (_, i) => CFG.duel.windup[i]) : a.human ? CFG.playerWindup : this.bot(a).windup;
    a.face = Math.atan2(-(at.x - a.x), -(at.z - a.z));
    this.lastThrow[a.team] = this.time;
    this.emit('windup', { who: a });
    return true;
  }
  /** 相手から見て壁のかげにいるか */
  covered(t, from) { return typeof t.spot === 'number' && this.walls[t.spot].h >= CFG.wall.safe && t.state !== 'run' && (from.z - W[t.spot].z) * (t.z - W[t.spot].z) < 0; }

  read(a) { return a.still > CFG.read.after; }
  lit(a) { return !this.env.lamps || this.env.lamps.some(l => Math.hypot(a.x - l.x, a.z - l.z) < l.r); }
  plan(a) {
    const b = this.bot(a); let r = this.rand(), target = CFG.holds[0][0];
    for (const [h, p] of CFG.holds) { target = h; if ((r -= p) < 0) break; }
    a.brain = { wait: this.u(b.wait), target, duck: 0, dodgeAt: null, seen: 0, react: this.u(b.react), move: a.brain?.move ?? this.u(b.move) * (a.role === 2 ? 0.6 : 1) };
  }

  step(dt) {
    this.time += dt;
    // 横風は、強まったり止んだりをくり返す
    if (this.env.wind) { const k = this.time / this.env.gust + 0.35, i = Math.floor(k); this.wind = this.gusts[i % this.gusts.length] * Math.max(0, Math.sin((k - i) * Math.PI * 1.45)) ** 0.7 * this.env.wind; }
    if (!this.over && !this.lesson) {
      this.left -= dt;
      for (const a of this.actors) if (!a.human && a.alive) this.think(a, dt);
      if (this.left <= 0) { this.left = 0; this.timeUp(); }
      const s = this.stock;
      if (s && !s[1] && !s[-1]) this.left = Math.min(this.left, CFG.ninety.last);   // 最後の玉を持ったまま隠れ続けられないように
      if (s && !s[1] && !s[-1] && !this.balls.length && !this.actors.some(a => a.hold > 0)) this.end(Math.sign(this.points[1] - this.points[-1]), 'balls');
    }
    for (const a of this.actors) this.moveActor(a, dt);
    for (let k = 0; k < 2; k++) for (const b of this.balls) if (b.alive) this.moveBall(b, dt / 2);
    this.balls = this.balls.filter(b => b.alive);
  }
  timeUp() {
    if (this.stock) return this.end(Math.sign(this.points[1] - this.points[-1]), 'time');
    if (this.rival) {                         // 1対1は、より前へ出ているほうの勝ち
      const d = -this.me.z - this.rival.z, team = Math.abs(d) < CFG.duel.ahead ? 0 : Math.sign(d);
      return this.end(team, 'ahead', team < 0 ? this.rival : this.me);
    }
    this.end(Math.sign(this.side(1).length - this.side(-1).length), 'time');
  }
  end(team, kind, who) { if (!this.over) { this.over = { team, kind, who }; this.emit('end', this.over); } }

  get canRevive() { return this.mode === 'ladder' && this.over?.team < 0 && this.revived < CFG.revive.times; }
  /** 負けたあと、同じ試合の続きへ戻る。自分は自陣の壁へ、旗を取った相手は相手の陣へ走って戻る */
  revive() {
    if (!this.canRevive) return false;
    this.over = null; this.revived++; this.balls = []; this.left = Math.max(this.left, CFG.revive.time);
    for (const a of this.actors) if (a.team < 0 && a.goal?.to === 'flag' && (a.state === 'dive' || a.state === 'run')) this.comeBack(a);
    this.me.human = true; this.me.t = 0; if (!this.me.alive) this.comeBack(this.me); else this.me.guard = CFG.switchGuard;
    return true;
  }

  think(a, dt) {
    const m = a.brain, c = this.bot(a), foes = this.foes(a);
    if (m.dodgeAt !== null && (m.dodgeAt -= dt) <= 0) { m.dodgeAt = null; if (a.state === 'grip') { a.grip(false); m.duck = 0.7; } }
    if (a.state !== 'hide' && a.state !== 'grip') return;
    if (m.duck > 0) { m.duck -= dt; return; }
    m.move -= dt;
    const prey = foes.filter(f => f.state === 'run' || f.state === 'dive' || (f.exposed && f.stance > 0.5) || !this.covered(f, a));
    const slow = (a.team < 0 ? this.level.react : 1) * (prey.some(f => this.read(f)) ? CFG.read.react : 1) * (prey.length && !prey.some(f => this.lit(f)) ? this.env.dark : 1);
    m.seen = prey.length ? m.seen + dt / slow : 0;
    if (typeof a.spot === 'number' && this.walls[a.spot].h < CFG.wall.safe) m.move = 0; // 壁が崩れたら移る
    const gap = this.time - this.lastThrow[a.team] > CFG.throwGap;
    if (a.state === 'grip') {
      const aimed = foes.some(f => f.armed && f.exposed && f.state !== 'run');
      if (aimed && a.t > 0.25 && this.rand() < c.scare * (this.stock ? CFG.ninety.scare : 1) * dt) { a.grip(false); m.wait = 0.3 + this.rand() * 0.5; return; }
      if (this.stock) {
        m.need ??= this.u(CFG.ninety.need);
        if (a.aim >= m.need && m.seen > m.react && prey.length && gap) this.fire(a, prey);
        else if (a.t > 2.6 + m.need) { a.grip(false); m.wait = this.u(c.keep); }
      } else if (a.hold >= m.target) { a.grip(false); m.wait = this.u(c.keep); m.react = this.u(c.react); }
      else if (a.armed && m.seen > m.react && prey.some(f => f.state === 'run') && gap) this.fire(a, prey);
      return;
    }
    if (this.balls.some(b => b.target === a)) return;
    if (this.stock) { m.wait -= dt * (1 / CFG.ninety.hurry - 1); if (!a.hold && !this.stock[a.team]) m.wait = 1; }
    m.wait -= dt;
    if (a.hold >= (this.stock ? MIN_HOLD : Math.max(MIN_HOLD, m.target * 0.55))) {
      if (this.stock) { if (m.wait <= 0) a.grip(true); return; }
      if (gap && ((m.seen > m.react) || m.wait <= 0)) return this.fire(a, prey.length ? prey : foes);
    } else if (m.wait <= 0) { a.grip(true); return; }
    // 相手の手が空いていそうなら前へ
    if (m.move <= 0) {
      m.move = 0.4;
      const armed = foes.filter(f => f.armed).length;
      if ((this.walls[a.spot].h < CFG.wall.safe && this.rand() < 0.6) || this.rand() < [0.8, 0.45, 0.2, 0.08][armed]) {
        const lim = CFG.reach[a.role], opt = this.options(a).filter(o => o.to === 'flag' ? a.role === 2 && a.team < 0 && armed < 2 : ((o.z - a.z) * -a.team > 0.5 || this.walls[a.spot].h < CFG.wall.safe) && -a.team * W[o.to].z <= lim && o.d < 4.6);
        if (opt.length) { this.run(a, opt.find(o => o.to === 'flag') || opt[Math.floor(this.rand() * opt.length)]); m.move = this.u(c.move); }
      }
    }
  }
  fire(a, list) {
    const c = this.bot(a), rank = f => (f.state === 'run' || f.state === 'dive' ? 3 : 0) + (this.covered(f, a) ? 0 : 1.5) + (f.exposed ? 1 : 0) + (f.human && this.rand() < c.focus ? 1 : 0) + (this.read(f) ? 1.2 : 0) + this.rand();
    const best = list.map(f => [rank(f), f]).sort((p, q) => q[0] - p[0])[0];
    if (best) this.throwAt(a, best[1]);
  }

  moveActor(a, dt) {
    a.t += dt; a.still += dt; a.guard = Math.max(0, a.guard - dt);
    const goal = a.state === 'hide' ? 0 : 1, d = dt / CFG.stanceTime;
    a.stance = goal > a.stance ? Math.min(goal, a.stance + d) : Math.max(goal, a.stance - d);
    if (this.stock && (a.state === 'grip' || a.state === 'hide')) {
      // 90個勝負。山から1個取り、構えているほどねらいが定まる
      if (a.state === 'hide') { a.aim = 0; a.face = a.team > 0 ? 0 : Math.PI; }
      else if (!a.hold) { if (this.stock[a.team] > 0) { this.stock[a.team]--; a.hold = CFG.ninety.hold; a.aim = 0; this.emit('stage', { who: a, stage: 1 }); } else a.grip(false); }
      else { const was = a.aim; a.aim = Math.min(1, was + dt / CFG.ninety.steady); if (was < 1 && a.aim === 1) this.emit('stage', { who: a, stage: 2 }); }
    } else if (a.state === 'grip') {
      const before = ballStage(a.hold); a.hold = Math.min(MAX_HOLD, a.hold + dt * this.env.pack); const now = ballStage(a.hold);
      if (now > before) this.emit('stage', { who: a, stage: now });
    } else if (a.state === 'hide') { a.hold = Math.max(0, a.hold - dt * CFG.loosen); a.face = a.team > 0 ? 0 : Math.PI; }
    else if (a.state === 'windup') { if (a.t >= a.windupTime && a.stance >= 1) this.release(a); }
    else if (a.state === 'recover') { if (a.t >= CFG.recover) { a.state = 'hide'; a.t = 0; if (!a.human) this.plan(a); } }
    else if (a.state === 'run') {
      a.x += a.vx * dt; a.z += a.vz * dt;
      const left = Math.hypot(a.goal.x - a.x, a.goal.z - a.z);
      if (a.goal.to === 'flag') { if (left < CFG.run.diveFrom) { a.state = 'dive'; a.t = 0; this.emit('dive', { who: a }); } }
      else if (left < 0.08) { a.x = a.goal.x; a.z = a.goal.z; a.state = 'hide'; a.t = 0; a.vx = a.vz = 0; this.emit('arrive', { who: a }); if (!a.human && !a.armed) a.brain.wait = 0.2; }
    } else if (a.state === 'dive') {
      const k = CFG.run.diveFrom / CFG.run.dive * 0.6;
      if (a.t < CFG.run.dive * 1.5) { a.x += Math.sign(a.vx) * Math.min(Math.abs(a.vx), k) * 0.4 * dt; a.z += Math.sign(a.vz) * k * dt; }
      if (a.t >= CFG.run.dive) this.end(a.team, 'flag', a);
    } else if (a.state === 'out' && this.stock) { if (a.t > CFG.ninety.back && !this.over) this.comeBack(a); }
    else if (a.state === 'out' && a.t > 1.5) {
      // 雪まみれのまま、コートの横へ出る
      const gx = Math.sign(a.x || a.role - 0.5) * F.side, gz = a.team * (3 + a.role * 1.3), dx = gx - a.x, dz = gz - a.z, l = Math.hypot(dx, dz);
      if (l > 0.1) { a.vx = dx / l * 2; a.vz = dz / l * 2; a.x += a.vx * dt; a.z += a.vz * dt; a.face = Math.atan2(-dx, -dz); }
      else { a.vx = a.vz = 0; a.face = Math.sign(a.x) * Math.PI / 2; }
    }
  }

  /** 90個勝負では、当たっても自分の陣の空いた壁へ戻る */
  comeBack(a) {
    const free = W.map((w, i) => ({ to: i, x: w.x, z: w.z + a.team * F.cover })).filter(o => o.z * a.team > 0 && !this.actors.some(q => q !== a && q.alive && q.spot === o.to));
    const o = free.sort((p, q) => q.z * a.team - p.z * a.team || Math.abs(p.x - a.x) - Math.abs(q.x - a.x))[0];
    o.d = Math.max(0.1, Math.hypot(o.x - a.x, o.z - a.z)); a.state = 'hide'; this.run(a, o); a.guard = Math.max(CFG.ninety.guard, o.d / (CFG.run.speed * this.env.run) + 0.3);
    if (!a.human) this.plan(a);
  }

  release(a) {
    const N = CFG.ninety, steady = this.stock ? lerp(N.blur[0], N.blur[1], a.aim) : 1;
    const h = a.hold, t = a.target, E = this.env, sp = mix(h, b => b.speed) * E.speed, seenThrough = t instanceof Actor && this.read(t) ? CFG.read.aim : 1, blur = t.state === 'run' && !a.human ? CFG.runBlur : 0, s = (blur + mix(h, b => b.spread) + (a.human ? 0 : (this.bot(a).miss + (a.team < 0 ? this.level.miss : 0)) * (this.stock ? N.miss : 1)) * (this.stock && a.team < 0 ? N.foe : 1)) * steady * (this.lesson ? CFG.lesson.blur : 1) * E.spread * seenThrough;
    const x0 = a.x + 0.34 * Math.cos(a.face), z0 = a.z - 0.34 * Math.sin(a.face), y0 = 1.8;
    let tx = t.x, tz = t.z, ty = F.body.aim;
    if (t instanceof Actor) {
      if (t.state === 'run') {                 // 走る先を読む
        const T = Math.hypot(tx - x0, tz - z0) / sp, k = a.human ? 1 : 0.75 + this.rand() * 0.45, go = Math.min(1, Math.hypot(t.vx, t.vz) * T * k / Math.max(0.01, Math.hypot(t.goal.x - t.x, t.goal.z - t.z)));
        tx = lerp(t.x, t.goal.x, go); tz = lerp(t.z, t.goal.z, go);
      } else if (t.stance < 0.6) {
        const w = typeof t.spot === 'number' ? this.walls[t.spot] : null, front = w && (a.z - w.z) * (t.z - w.z) < 0;
        if (!this.covered(t, a)) ty = front ? Math.max(F.body.low, Math.min(0.88, w.h + 0.17)) : F.body.low;
        else if (ballStage(h) >= CFG.wall.breakStage) { tx = w.x; tz = w.z; ty = w.h - 0.2; }   // 固い玉なら壁をねらって崩す
      }
      if (t.state === 'dive') ty = 0.4;
    }
    const dist = Math.hypot(tx - x0, tz - z0), T = dist / sp, k = Math.max(0.55, Math.min(1.2, dist / 10)), px = -(tz - z0) / dist, pz = (tx - x0) / dist, e = this.gauss() * s * k;
    if (E.wind) { const d = this.wind * 0.18 / ballRadius(h) * T * T / 2; tx -= d * (a.human ? 0.35 : this.rand() * 0.9); }
    tx += px * e; tz += pz * e; ty += this.gauss() * s * k * 0.55;
    const p = Math.max(0, Math.min(0.9, (dist / (mix(h, b => b.range) * E.range) - 1) * 1.1 + 0.05));
    const ball = { from: a, target: t instanceof Actor ? t : null, stage: ballStage(h), r: ballRadius(h), alive: true, t: 0, x: x0, y: y0, z: z0, vx: (tx - x0) / T, vy: (ty - y0) / T + CFG.gravity * T / 2, vz: (tz - z0) / T, crumbleAt: this.rand() < p && !this.lesson ? T * lerp(0.5, 0.9, this.rand()) : Infinity };
    this.balls.push(ball); a.hold = 0; a.aim = 0; a.throws++; a.state = 'recover'; a.t = 0; if (a.human) this.stats.throws++;
    this.emit('throw', { who: a, ball });
    if (ball.target && !ball.target.human && ball.target.brain && this.rand() < mix(h, (_, i) => this.bot(ball.target).dodge[i]) * (this.stock ? N.dodge : 1) + (this.read(a) ? CFG.read.dodge : 0)) ball.target.brain.dodgeAt = 0.27;
  }

  moveBall(b, dt) {
    b.t += dt; const pz = b.z; b.vx += this.wind * 0.18 / b.r * dt;
    b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt - CFG.gravity * dt * dt / 2; b.vy -= CFG.gravity * dt;
    const end = type => { b.alive = false; this.emit(type, { ball: b }); };
    if (b.t >= b.crumbleAt) return end('crumble');
    if (b.y < 1.1) for (const w of this.walls) if (b.y < w.h && Math.abs(b.x - w.x) < w.w / 2 + b.r * 0.4 && (Math.abs(b.z - w.z) < w.d / 2 || (pz - w.z) * (b.z - w.z) < 0)) {
      if (b.stage >= CFG.wall.breakStage && w.rows > 0) { w.rows--; w.h = w.full * w.rows / CFG.wall.rows; this.emit('crack', { wall: this.walls.indexOf(w), rows: w.rows, ball: b }); }
      return end('wall');
    }
    if (!this.over) for (const a of this.actors) {
      if (a.team === b.from.team || !a.alive || a.guard > 0) continue;
      const top = a.state === 'dive' ? 0.75 : lerp(F.body.crouch, F.body.stand, a.stance);
      if (b.y < top + b.r * 0.5 && Math.hypot(b.x - a.x, b.z - a.z) < F.body.halfWidth + b.r) { end('hit'); return this.knock(a, b); }
    }
    if (b.y < b.r) end('ground');
  }

  knock(a, b) {
    if (this.lesson && a.human) { a.state = 'hide'; a.t = 0; a.hold = 0; return this.emit('out', { who: a, by: b.from }); }   // 練習では、当たってもやり直せる
    a.state = 'out'; a.t = 0; a.hold = 0; a.spot = null; a.vx = a.vz = 0; b.from.hits++;
    if (b.from.human) this.stats.hits++;
    if (this.stock) { this.points[b.from.team]++; this.emit('out', { who: a, by: b.from }); return; }
    const rest = this.side(a.team);
    this.emit('out', { who: a, by: b.from }); if (this.lesson) return;
    if (!rest.length) { a.human = false; return this.end(-a.team, 'out', a); }
    if (a.human) {
      a.human = false;
      // いちばん前にいる仲間へ交代
      const n = rest.sort((p, q) => p.z - q.z)[0];
      n.human = true; n.guard = CFG.switchGuard; this.me = n; if (n.state === 'grip') n.grip(false);
      this.emit('switch', { who: n });
    }
  }
}
