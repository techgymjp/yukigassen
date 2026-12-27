// Google Play に登録する画像を言語ごとに作る。 node scripts/store-play.mjs ja,en,... （先に python3 -m http.server 8123）
// 実際のゲームをその言語で動かして撮り、見出し（docs/store/text/<言語>.txt）を付ける。出力は docs/store/play/<言語コード>/
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { LANGS, RTL } from '../src/i18n.js';
import { CODES, read } from './store-text.mjs';
const { chromium } = createRequire('/')('playwright');
const langs = process.argv[2] ? process.argv[2].split(',') : LANGS, only = process.argv[3]?.split(',');
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const FONT = `"Noto Sans","Noto Sans CJK JP","Noto Sans Arabic","Noto Sans Devanagari","Noto Sans Bengali","Noto Sans Tamil","Noto Sans Thai",sans-serif`;
const phone = { viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
async function open(lang, opt = phone) {
  const p = await (await browser.newContext({ locale: 'en-US', ...opt })).newPage();
  await p.addInitScript(l => { for (const k of ['taught', 'threw', 'ran']) localStorage.setItem('yuki.' + k, '1'); localStorage.setItem('yuki.lang', l); }, lang);
  await p.goto('http://localhost:8123/#debug'); await p.waitForSelector('#title:not([hidden])');
  if (await p.evaluate(() => document.documentElement.lang) !== lang) throw new Error(lang + ' で開けない'); return p;
}
/** 準備の間は粗く描いて速く進め、撮るときだけ細かくする */
const lite = (p, on) => p.evaluate(on => { const v = __game.view; v.maxRatio = v.minRatio = v.ratio = on ? 0.2 : devicePixelRatio; v.resize(); }, on);
const begin = async (p, mode, stage) => { await lite(p, true); await p.evaluate(async ([m, s]) => { if (m === 'ladder') __game.stageNo = s; const r = Math.random; Math.random = () => 0; try { await __game.start(m); } finally { Math.random = r; } }, [mode, stage]); await p.waitForFunction(() => __game.match.time > 0.1); };
/** 場面を作って止める。list は [番号, x, z, 姿勢, そのほか]。intro は試合の始めに出る案内を出したまま撮る */
async function scene(p, mode, stage, left, list, { balls = [], intro } = {}) {
  await begin(p, mode, stage);
  await p.evaluate(([left, list, balls, intro]) => {
    const m = __game.match; m.step = () => {}; m.left = left; m.balls = balls.map(b => ({ alive: true, ...b }));
    for (const [no, x, z, state, more] of list) { const a = m.actors.find(a => a.no === no); Object.assign(a, { x, z, state, stance: state === 'hide' ? 0 : 1, t: 0.1, ...more }); if (state === 'windup') a.target = m.me; }
    if (intro) document.querySelectorAll('.banner').forEach(e => { e.style.animation = 'none'; e.style.opacity = 1; });
  }, [left, list, balls, intro]);
  await p.waitForTimeout(2800); await lite(p, false); await p.waitForTimeout(2500);
}
const trio = [[1, 0, 7.75, 'grip', { hold: 1.2 }], [0, -1.9, 7.75, 'hide'], [2, 1.15, 4.95, 'grip', { hold: 0.8 }], [3, 1.05, -4.95, 'windup', { hold: 1 }], [4, -1.15, -4.95, 'hide'], [5, -0.75, -2.15, 'grip', { hold: 0.9 }]];
const SHOTS = {
  '1-hold': p => scene(p, 'ladder', 0, 48, trio),
  '2-throw': p => scene(p, 'ladder', 1, 31, [[1, 0, 7.75, 'recover', {}], [0, -1.05, 4.95, 'run', { vx: 0.6, vz: -4, face: 0 }], [2, 1.9, 7.75, 'grip', { hold: 1.4 }], [3, 1.05, -4.95, 'grip', { hold: 0.7 }], [4, -1.15, -4.95, 'grip', { hold: 1 }], [5, -0.75, -2.15, 'grip', { hold: 1.2 }]], { balls: [{ x: 0.25, y: 1.75, z: 4.4, r: 0.24 }, { x: -0.5, y: 1.9, z: 1.5, r: 0.17 }] }),
  '3-stages': p => scene(p, 'ladder', 3, 59, [[1, 0, 7.75, 'grip', { hold: 0.6 }], [0, -1.05, 4.95, 'grip', { hold: 0.5 }], [2, 1.9, 7.75, 'hide'], [3, 1.05, -4.95, 'grip', { hold: 0.5 }], [4, -1.15, -4.95, 'grip', { hold: 0.6 }], [5, 0, -7.75, 'hide']], { intro: true }),
  '4-flag': async p => {
    await begin(p, 'ladder', 0);
    await p.evaluate(() => { const m = __game.match, a = m.me; m.stats.throws = 6; m.stats.hits = 2; m.actors.forEach(f => { f.hold = 0; f.state = 'hide'; }); Object.assign(a, { x: 0, z: -7.9, state: 'dive', stance: 1, t: 0, spot: 'flag', goal: { to: 'flag', x: 0, z: -9.2 }, vx: 0, vz: -3.5, face: 0 }); });
    await p.waitForSelector('#result:not([hidden])', { timeout: 30000 }); await lite(p, false); await p.waitForTimeout(2500);
  },
  '5-duel': async p => { await begin(p, 'duel'); const no = await p.evaluate(() => [__game.match.me.no, __game.match.rival.no]); await scene(p, 'duel', 0, 44, [[no[0], 0, 4.95, 'grip', { hold: 1 }], [no[1], 0, -4.95, 'grip', { hold: 0.8 }]], { intro: true }); },
  '6-ninety': p => scene(p, 'ninety', 0, 88, trio, { intro: true, balls: [{ x: 0.3, y: 1.9, z: 2.4, r: 0.22 }, { x: -0.8, y: 1.7, z: -0.8, r: 0.18 }, { x: 0.9, y: 2, z: 0.6, r: 0.18 }] }),
  '7-title': async p => { await p.waitForTimeout(3000); },
};
const uri = b => 'data:image/png;base64,' + b.toString('base64');
const icon = uri(fs.readFileSync('docs/store/icon-512.png'));
async function compose(w, h, lang, html, path, type) {
  const p = await browser.newPage({ viewport: { width: w, height: h } });
  await p.setContent(`<html lang="${lang}" dir="${RTL.includes(lang) ? 'rtl' : 'ltr'}"><style>*{box-sizing:border-box}:lang(ja){word-break:auto-phrase}:lang(ko){word-break:keep-all}body{margin:0;width:${w}px;height:${h}px;overflow:hidden;font-family:${FONT};font-weight:900;background:linear-gradient(#3f97e0,#a9daf7)}</style><body>${html}</body></html>`);
  await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode())]));
  // 入りきるまで文字を小さくする
  const small = await p.evaluate(() => { let min = 999; for (const e of document.querySelectorAll('[data-fit]')) { let s = parseFloat(getComputedStyle(e).fontSize); while ((e.scrollHeight > +e.dataset.fit || e.scrollWidth > e.clientWidth) && s > 20) e.style.fontSize = (s -= 2) + 'px'; min = Math.min(min, s); } return min; });
  await p.screenshot(type === 'jpeg' ? { path, type, quality: 90 } : { path }); await p.close(); return small;
}
for (const lang of langs) {
  const s = read(lang), dir = `docs/store/play/${CODES[lang]}/`, note = []; fs.mkdirSync(dir + 'screenshots', { recursive: true });
  const names = Object.keys(SHOTS).filter(n => !only || only.includes(n[0]));
  for (const n of names) {
    const p = await open(lang); await SHOTS[n](p); const img = uri(await p.screenshot()); await p.context().close();
    const head = s.heads[+n[0] - 1], out = `${dir}screenshots/${n}.jpg`;
    note.push(await compose(1080, 1920, lang, head ? `<div style="height:290px;padding:0 50px;display:grid;place-items:center"><div data-fit="230" style="width:100%;text-align:center;text-wrap:balance;font-size:84px;line-height:1.25;color:#fff;text-shadow:0 5px 0 #123a63,0 10px 24px #0b2a4a88">${head}</div></div><img src="${img}" style="display:block;width:900px;height:1600px;margin:0 auto;border-radius:36px;border:8px solid #fff;box-shadow:0 16px 50px #0b2a4a80">` : `<img src="${img}" style="width:1080px;height:1920px">`, out, 'jpeg'));
  }
  if (!only || only.includes('f')) {
    const p = await open(lang, { viewport: { width: 1024, height: 500 } }); await scene(p, 'ladder', 0, 60, trio);
    await p.evaluate(() => { for (const id of ['hud', 'pauseBtn', 'mute']) document.getElementById(id).style.display = 'none'; });
    const img = uri(await p.screenshot()); await p.context().close(); const rtl = RTL.includes(lang);
    note.push(await compose(1024, 500, lang, `<img src="${img}" style="position:absolute;inset:0"><div style="position:absolute;inset:0;background:linear-gradient(${rtl ? 270 : 90}deg,#0b3a6be6 0,#0b3a6bb0 45%,#0b3a6b00 75%)"></div><div style="position:absolute;top:0;bottom:0;inset-inline-start:70px;width:500px;display:flex;flex-direction:column;justify-content:center;gap:18px;color:#fff"><img src="${icon}" style="width:104px;height:104px;border-radius:24px;box-shadow:0 6px 18px #0008"><div data-fit="190" style="font-size:78px;line-height:1.18;text-wrap:balance;text-shadow:0 4px 0 #123a63">${await titleOf(lang)}</div><div data-fit="80" style="font-size:30px;line-height:1.3;font-weight:700">${s.heads[0]}</div></div>`, dir + 'feature-graphic.png'));
  }
  console.log(CODES[lang], '文字の大きさ', note.join(' '));
}
async function titleOf(lang) { const { text } = await import('../src/i18n.js'); return text(lang).title; }
await browser.close();
