// 初めての人への練習。握る、投げる、走る、隠れるを1つずつ試してもらう。画面を持たず、試合の外から相手役を動かす。
import { CFG } from './config.js';
import { MIN_HOLD } from './sim.js';

export const HOLD = 0, THROW = 1, RUN = 2, HIDE = 3, DONE = 4;
export class Lesson {
  constructor(match) {
    this.m = match; this.step = HOLD; this.foe = match.actors.find(a => a.team < 0); this.home = { x: this.foe.x, z: this.foe.z, spot: this.foe.spot };
    this.shot = null;
  }
  /** 試合を1刻み進めたあとに、起きたことを渡して呼ぶ */
  update(events) {
    const m = this.m, me = m.me, foe = this.foe, L = CFG.lesson;
    for (const e of events) {
      if (e.type === 'out' && e.who === foe && this.step <= THROW) this.step = RUN;
      if (e.type === 'arrive' && e.who === me && this.step === RUN) this.step = HIDE;
      if (e.type === 'throw' && e.who === foe) this.shot = e.ball;
    }
    // 当たった相手役は、少したつと同じ壁へ戻る
    if (foe.state === 'out' && foe.t > L.back) { Object.assign(foe, this.home, { state: 'hide', t: 0, hold: 0, vx: 0, vz: 0 }); this.back = true; }
    if (this.step === HOLD && me.hold >= L.enough) this.step = THROW;
    else if (this.step === THROW && me.hold < MIN_HOLD && me.state === 'hide' && !m.balls.length) this.step = HOLD;
    if (foe.state === 'hide' && foe.t > 0.4 && this.step !== RUN && this.step !== DONE) foe.grip(true);
    if (this.step !== HIDE) return;
    // 自分が握って立ったら、前ぶれを長めに見せて投げてくる。隠れてやりすごせたら終わり
    if (foe.state === 'grip' && me.state === 'grip' && me.hold > 0.5 && foe.hold > 0.5) { foe.hold = Math.min(foe.hold, L.enough); m.throwAt(foe, me); }
    if (this.shot && !this.shot.alive) { const hit = events.some(e => e.type === 'out' && e.who === me); this.shot = null; if (!hit && me.state === 'hide') this.step = DONE; }
  }
}
