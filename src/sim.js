// 画面や音を持たない試合の中身。テストからもそのまま動かせる。
import { CFG } from './config.js';

const lerp = (a, b, t) => a + (b - a) * t;
export const MIN_HOLD = CFG.balls[0].hold;
export const MAX_HOLD = CFG.balls.at(-1).hold;

export function ballStage(h) {
  let s = -1;
  CFG.balls.forEach((b, i) => { if (h >= b.hold - 1e-6) s = i; });
  return s;
}
function mix(h, get) {
  const b = CFG.balls;
  if (h <= b[0].hold) return get(b[0], 0);
  for (let i = 1; i < b.length; i++) {
    if (h <= b[i].hold) return lerp(get(b[i - 1], i - 1), get(b[i], i), (h - b[i - 1].hold) / (b[i].hold - b[i - 1].hold));
  }
  return get(b.at(-1), b.length - 1);
}
export const ballRadius = h => h < MIN_HOLD ? lerp(0.05, CFG.balls[0].radius, h / MIN_HOLD) : mix(h, b => b.radius);

class Actor {
  constructor(side, windup) {
    this.side = side;            // +1 自分、-1 相手
    this.windupTime = windup;
    this.hits = 0; this.throws = 0;
    this.reset();
  }
  reset() { this.state = 'hide'; this.hold = 0; this.stance = 0; this.t = 0; this.aim = 0; this.up = 0; }
  get exposed() { return this.state !== 'hide' && this.state !== 'stun'; }
  grip(on) {
    if (on && this.state === 'hide') { this.state = 'grip'; this.t = 0; }
    else if (!on && this.state === 'grip') { this.state = 'hide'; this.t = 0; }
  }
  /** 投げられたら true。握りが足りなければ false */
  throwBall(aim) {
    if (this.state !== 'hide' && this.state !== 'grip') return false;
    if (this.hold < MIN_HOLD) return false;
    this.state = 'windup'; this.t = 0; this.aim = aim;
    return true;
  }
}

export class Match {
  constructor(rand = Math.random) {
    this.rand = rand;
    this.player = new Actor(1, CFG.playerWindup);
    this.enemy = new Actor(-1, CFG.enemy.windup);
    this.balls = [];
    this.events = [];
    this.pause = 0;
    this.winner = null;
    this.time = 0;
    this.planEnemy(0.6);
  }
  emit(type, data) { this.events.push({ type, ...data }); }
  gauss() { return (this.rand() + this.rand() + this.rand() - 1.5) * 2; } // 標準偏差 1

  planEnemy(extra = 0) {
    const e = CFG.enemy;
    this.ai = { wait: lerp(...e.wait, this.rand()) + extra, target: 0, duck: 0, dodgeAt: null, stock: this.rand() < e.stock, pounce: lerp(...e.pounce, this.rand()) };
    let r = this.rand();
    for (const [hold, p] of e.holds) { this.ai.target = hold; if ((r -= p) < 0) break; }
  }

  step(dt) {
    this.time += dt;
    if (this.pause > 0) {
      this.pause -= dt;
      this.pause = Math.max(0, this.pause);
      if (this.pause === 0 && !this.winner) {
        this.player.reset(); this.enemy.reset(); this.planEnemy();
        this.emit('ready');
      }
    } else if (!this.winner) this.think(dt);
    this.moveActor(this.player, dt);
    this.moveActor(this.enemy, dt);
    for (const b of this.balls) if (b.alive) this.moveBall(b, dt);
    this.balls = this.balls.filter(b => b.alive);
  }

  think(dt) {
    const a = this.ai, me = this.enemy, e = CFG.enemy;
    if (a.dodgeAt !== null && (a.dodgeAt -= dt) <= 0) {
      a.dodgeAt = null;
      if (me.state === 'grip') { me.grip(false); a.duck = 0.75; }
    }
    if (a.duck > 0) { a.duck -= dt; return; }
    const you = this.player;
    const loaded = you.exposed && you.hold >= MIN_HOLD;
    if (me.state === 'hide') {
      // 自分へ飛んでくる玉があるうちは出ない
      if (this.balls.some(b => b.from === you)) return;
      const ready = me.hold >= Math.max(MIN_HOLD, a.target * 0.6);
      if (ready && you.up > a.pounce) a.wait = 0;
      else if (you.up > e.punishAfter) { a.wait = Math.min(a.wait, e.punishWait); a.target = Math.min(a.target, 0.9); }
      if ((a.wait -= dt) > 0) return;
      if (ready) this.enemyThrow(); else me.grip(true);
    } else if (me.state === 'grip') {
      const scared = loaded && me.t > 0.25 && this.rand() < e.scare * dt;
      if (me.hold < a.target && !scared) return;
      if (scared || loaded || a.stock) {
        me.grip(false); a.stock = false; a.wait = lerp(...(scared ? e.scaredWait : e.stockWait), this.rand());
      } else this.enemyThrow();
    }
  }
  enemyThrow() {
    this.enemy.throwBall(0);
    this.emit('windup', { who: this.enemy });
  }

  moveActor(p, dt) {
    p.t += dt;
    p.up = p.exposed ? p.up + dt : 0;
    const goal = p.exposed || p.state === 'stun' ? 1 : 0;
    const d = dt / CFG.stanceTime;
    p.stance = goal > p.stance ? Math.min(goal, p.stance + d) : Math.max(goal, p.stance - d);
    if (p.state === 'grip') {
      const before = ballStage(p.hold);
      p.hold = Math.min(MAX_HOLD, p.hold + dt);
      const now = ballStage(p.hold);
      if (now > before) this.emit('stage', { who: p, stage: now });
    } else if (p.state === 'hide') {
      p.hold = Math.max(0, p.hold - dt * CFG.loosen);
    } else if (p.state === 'windup') {
      // しゃがんだ姿勢から投げるときは、立ち上がるまで待つ
      if (p.t >= p.windupTime && p.stance >= 1) this.release(p);
    } else if (p.state === 'recover' && p.t >= CFG.recover) {
      p.state = 'hide'; p.t = 0;
      if (p === this.enemy) this.planEnemy();
    }
  }

  release(p) {
    const f = CFG.field, h = p.hold, z0 = p.side * (f.z - 0.4), z1 = -p.side * f.z;
    const T = Math.abs(z1 - z0) / mix(h, b => b.speed), s = mix(h, b => b.spread);
    const x0 = 0.4 * p.side, y0 = 1.75;
    const x1 = p.aim + this.gauss() * s, y1 = f.body.aim + this.gauss() * s * 0.6;
    const crumbles = this.rand() < mix(h, b => b.crumble);
    const ball = {
      from: p, stage: ballStage(h), r: ballRadius(h), alive: true, t: 0,
      x: x0, y: y0, z: z0, vx: (x1 - x0) / T, vy: (y1 - y0) / T + CFG.gravity * T / 2, vz: (z1 - z0) / T,
      crumbleAt: crumbles ? T * lerp(0.5, 0.85, this.rand()) : Infinity,
    };
    this.balls.push(ball);
    p.hold = 0; p.throws++; p.state = 'recover'; p.t = 0;
    this.emit('throw', { who: p, ball });
    if (p === this.player && this.rand() < mix(h, (_, i) => CFG.enemy.dodge[i])) this.ai.dodgeAt = CFG.enemy.react;
  }

  moveBall(b, dt) {
    const pz = b.z, f = CFG.field;
    b.t += dt;
    b.x += b.vx * dt; b.z += b.vz * dt;
    b.y += b.vy * dt - CFG.gravity * dt * dt / 2; b.vy -= CFG.gravity * dt;
    const end = type => { b.alive = false; this.emit(type, { ball: b }); };
    if (b.t >= b.crumbleAt) return end('crumble');
    const foe = b.from === this.player ? this.enemy : this.player;
    const crossed = z => (pz - z) * (b.z - z) <= 0;
    // 壁は相手側のものだけを見る（自分の壁ごしに投げるため）
    for (const w of f.walls) {
      if (crossed(foe.side * w.z) && b.y < w.h && Math.abs(b.x - foe.side * w.x) < w.w / 2) return end('wall');
    }
    if (crossed(foe.side * f.z)) {
      const top = lerp(f.body.crouch, f.body.stand, foe.stance);
      if (!this.pause && !this.winner && b.y < top + b.r * 0.5 && Math.abs(b.x) < f.body.halfWidth + b.r) {
        end('hit');
        return this.hit(b, foe);
      }
    }
    if (b.y < b.r) end('ground');
  }

  hit(b, foe) {
    b.from.hits++;
    foe.state = 'stun'; foe.t = 0; foe.hold = 0;
    this.pause = CFG.hitPause;
    const other = b.from;
    if (other.state !== 'hide') { other.state = 'hide'; other.t = 0; }
    other.hold = 0;
    this.emit('score', { who: b.from, foe });
    if (b.from.hits >= CFG.winHits) { this.winner = b.from; this.emit('end', { won: b.from === this.player }); }
  }
}
