// ストア用の画像を作る。 node scripts/store-shots.mjs [ja|en] [1|2|3|4|5] （先に python3 -m http.server 8123）
import { createRequire } from 'node:module';
const { chromium } = createRequire('/')('playwright');
const lang = process.argv[2] || 'ja', only = +process.argv[3] || 0, out = 'docs/store/', URL = 'http://localhost:8123/#debug';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const open = async opt => {
  const p = await (await browser.newContext({ locale: lang, ...opt })).newPage();
  await p.addInitScript(() => { for (const k of ['taught', 'threw', 'ran']) localStorage.setItem('yuki.' + k, '1'); });
  await p.goto(URL); await p.waitForSelector('#title:not([hidden])'); return p;
};
/** 準備の間は粗く描いて速く進め、撮るときだけ細かくする */
const lite = (p, on) => p.evaluate(on => { const v = __game.view; v.maxRatio = v.minRatio = v.ratio = on ? 0.2 : devicePixelRatio; v.resize(); }, on);
const begin = async (p, stage) => { await lite(p, true); await p.evaluate(async s => { __game.stageNo = s; await __game.start('ladder'); }, stage); await p.waitForFunction(() => __game.match.time > 0.1); };
/** 場面を作って止める。list は [番号, x, z, 姿勢, そのほか] */
async function scene(p, stage, left, list, balls = []) {
  await begin(p, stage);
  await p.evaluate(([left, list, balls]) => {
    const m = __game.match; m.step = () => {}; m.left = left; m.balls = balls.map(b => ({ alive: true, ...b }));
    for (const [no, x, z, state, more] of list) { const a = m.actors.find(a => a.no === no); Object.assign(a, { x, z, state, stance: state === 'hide' ? 0 : 1, t: 0.1, ...more }); if (state === 'windup') a.target = m.me; }
  }, [left, list, balls]);
  await p.waitForTimeout(2800); await lite(p, false); await p.waitForTimeout(2500);
}
const size = { viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const SHOTS = {
  1: async () => { const p = await open(size); await scene(p, 0, 48, [[1, 0, 7.75, 'grip', { hold: 1.2 }], [0, -1.9, 7.75, 'hide'], [2, 1.15, 4.95, 'grip', { hold: 0.8 }], [3, 1.05, -4.95, 'windup', { hold: 1 }], [4, -1.15, -4.95, 'hide'], [5, -0.75, -2.15, 'grip', { hold: 0.9 }]]); return [p, `${lang}-1-hold`]; },
  2: async () => { const p = await open(size); await scene(p, 1, 31, [[1, 0, 7.75, 'recover', {}], [0, -1.05, 4.95, 'run', { vx: 0.6, vz: -4, face: 0 }], [2, 1.9, 7.75, 'grip', { hold: 1.4 }], [3, 1.05, -4.95, 'grip', { hold: 0.7 }], [4, -1.15, -4.95, 'grip', { hold: 1 }], [5, -0.75, -2.15, 'grip', { hold: 1.2 }]], [{ x: 0.25, y: 1.75, z: 4.4, r: 0.24 }, { x: -0.5, y: 1.9, z: 1.5, r: 0.17 }]); return [p, `${lang}-2-throw`]; },
  3: async () => { const p = await open(size); await scene(p, 3, 14, [[1, 0.75, 2.15, 'grip', { hold: 1.5 }], [0, -1.05, 4.95, 'grip', { hold: 1 }], [2, 1.9, 7.75, 'hide'], [3, 1.05, -4.95, 'windup', { hold: 1.4 }], [4, -1.15, -4.95, 'grip', { hold: 1 }], [5, 0, -7.75, 'hide']]); return [p, `${lang}-3-night`]; },
  4: async () => {
    const p = await open(size); await begin(p, 0);
    await p.evaluate(() => { const m = __game.match, a = m.me; m.stats.throws = 6; m.stats.hits = 2; m.actors.forEach(f => { f.hold = 0; f.state = 'hide'; }); Object.assign(a, { x: 0, z: -7.9, state: 'dive', stance: 1, t: 0, spot: 'flag', goal: { to: 'flag', x: 0, z: -9.2 }, vx: 0, vz: -3.5, face: 0 }); });
    await p.waitForSelector('#result:not([hidden])', { timeout: 30000 }); await lite(p, false); await p.waitForTimeout(2500); return [p, `${lang}-4-flag`];
  },
  5: async () => {   // フィーチャー グラフィック
    const p = await open({ viewport: { width: 1024, height: 500 } });
    await scene(p, 0, 60, [[1, 0, 7.75, 'grip', { hold: 1.5 }], [0, -1.9, 7.75, 'hide'], [2, 1.15, 4.95, 'grip', { hold: 0.8 }], [3, 1.05, -4.95, 'windup', { hold: 1.4 }], [4, -1.15, -4.95, 'grip', { hold: 1 }], [5, -0.75, -2.15, 'grip', { hold: 1.3 }]]);
    await p.evaluate(() => { for (const id of ['hud', 'pauseBtn', 'mute']) document.getElementById(id).style.display = 'none'; const h = document.createElement('h1'); h.textContent = document.title; h.style.cssText = `position:fixed;left:44px;top:50%;transform:translateY(-50%);max-width:4.8em;text-align:start;font-size:${document.title.length < 5 ? 112 : 74}px`; document.body.append(h); });
    await p.waitForTimeout(300); return [p, `feature-graphic-${lang}`];
  },
};
for (const n of only ? [only] : [1, 2, 3, 4, 5]) { const [p, name] = await SHOTS[n](); await p.screenshot({ path: `${out}${name}.png` }); await p.close(); console.log(name); }
await browser.close();
