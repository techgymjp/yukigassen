// 実際の画面を動かして確かめる。 node test/ui.mjs [touch|flag|langs|pc] （先に python3 -m http.server 8123）
import { createRequire } from 'node:module';
const { chromium } = createRequire('/')('playwright');
const [mode, out] = [process.argv[2], process.argv[3] || '/tmp'];
const URL = 'http://localhost:8123/';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [], ok = (c, m) => { console.log(c ? 'OK ' : 'NG ', mode, m); if (!c) process.exitCode = 1; };
async function open(opt) {
  const ctx = await browser.newContext(opt), p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await p.goto(URL + '#debug'); await p.waitForSelector('#title:not([hidden])');
  // GPUのない環境でも実時間に近い速さで動くよう、描く細かさだけを落とす
  await p.evaluate(() => { const v = __game.view; v.maxRatio = v.minRatio = v.ratio = 0.3; v.resize(); v.sun.castShadow = false; }); return p;
}
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ja-JP' };
// 指でさっとはじく動き。描画の遅い環境でも、人の指と同じ速さになるようページの中で起こす
const swipe = (p, holdFor = 0) => p.evaluate(async holdFor => {
  const el = document.getElementById('stage'), ev = (n, y) => el.dispatchEvent(new PointerEvent(n, { pointerId: 77, pointerType: 'touch', clientX: 200, clientY: y, bubbles: true, cancelable: true })), wait = ms => new Promise(r => setTimeout(r, ms));
  ev('pointerdown', 640); if (holdFor) for (const end = performance.now() + 5000; performance.now() < end;) { const m = __game.match; if (m.over || (m.me.hold > holdFor && m.foes(m.me).some(f => f.stance > 0.5))) break; await wait(8); }
  for (const y of [610, 560, 500, 440]) { const t = performance.now(); while (performance.now() - t < 9); ev('pointermove', y); } ev('pointerup', 440);
}, holdFor);
if (mode === 'touch') {
  const p = await open(phone), cdp = await p.context().newCDPSession(p);
  await p.evaluate(() => { navigator.share = async d => { window.__shared = d; }; });
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const st = () => p.evaluate(() => { const m = __game.match, a = m.me; return { state: a.state, hold: a.hold, z: a.z, throws: m.stats.throws, over: m.over && { team: m.over.team, kind: m.over.kind }, a: __game.audioState() }; });
  let s = await st(); ok(s.a.sounds >= 14 && s.a.music, '始まる前に音と曲の準備が済んでいる');
  const lv = await p.evaluate(() => { const { A, B } = __game.audioState().buffers, a = A.getChannelData(0), b = B.getChannelData(0); let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] * 0.5 + b[i] * 0.44)); return [m, Math.abs(a[0] - a[a.length - 1]), A.duration]; });
  ok(lv[0] < 1 && lv[1] < 0.1, `曲の音割れなし 最大${lv[0].toFixed(2)} つなぎ目${lv[1].toFixed(3)} ${lv[2].toFixed(1)}秒`);
  await p.tap('#start'); await p.waitForTimeout(150); s = await st(); ok(s.a.playing && s.a.state === 'running', 'BGMが鳴っている');
  await p.screenshot({ path: out + '/play.png' });
  await touch('touchStart', 200, 640); await p.waitForFunction(() => __game.match.me.hold > 0.35, null, { polling: 16, timeout: 5000 }); s = await st(); ok(s.state === 'grip', '押し続けると握る');
  await touch('touchEnd'); await p.waitForTimeout(80); s = await st(); ok(s.state === 'hide' && s.hold > 0.1, '離すと隠れ、玉は残る');
  const z0 = s.z; await swipe(p); await p.waitForTimeout(250); s = await st(); ok(s.state === 'run' && s.z < z0, 'さっとはじくと走る'); await p.screenshot({ path: out + '/run.png' });
  for (const end = Date.now() + 75000; Date.now() < end;) {
    s = await st(); if (s.over) break;
    if (s.state !== 'hide') { await p.waitForTimeout(50); continue; }
    if (await p.evaluate(() => __game.match.options(__game.match.me).some(o => o.to === 'flag'))) { await swipe(p); await p.waitForTimeout(200); continue; }
    await swipe(p, 0.8); await p.waitForTimeout(450);
    if (Math.random() < 0.4) { await swipe(p); }
  }
  s = await st(); ok(s.throws > 0, `握ってはじくと投げる（${s.throws}球）`); ok(s.over, '決着 ' + JSON.stringify(s.over));
  await p.waitForSelector('#result:not([hidden])', { timeout: 8000 }); ok(await p.evaluate(() => document.getElementById('photo').naturalWidth === 640), '決着の写真'); await p.waitForTimeout(150); await p.screenshot({ path: out + '/result.png' });
  await p.tap('#share'); await p.waitForTimeout(100);
  const d = await p.evaluate(() => window.__shared); ok(d?.text.includes('#techgym') && d.url === 'https://techgymjp.github.io/yukigassen/', 'シェア ' + JSON.stringify(d));
  await p.tap('#again'); await p.waitForTimeout(200); s = await st(); ok(!s.over && s.z > 7, 'もう1回');
}
if (mode === 'flag') {
  const p = await open(phone);
  await p.tap('#start'); await p.waitForTimeout(100);
  await p.evaluate(() => { const m = __game.match, a = m.me; a.spot = 9; a.x = 1.05; a.z = -3.45; m.actors.forEach(q => { if (q !== a) q.brain && (q.brain.wait = q.brain.move = q.brain.react = 99); }); }); await p.waitForTimeout(700); await p.screenshot({ path: out + '/near.png' });
  await swipe(p); await p.waitForTimeout(100);
  ok(await p.evaluate(() => __game.match.me.goal?.to === 'flag'), '旗へはじくと旗へ走る');
  await p.waitForSelector('#result:not([hidden])', { timeout: 15000 }); ok(await p.evaluate(() => __game.match.over.kind === 'flag' && __game.match.over.team === 1), '旗取りで勝ち'); await p.waitForTimeout(150); await p.screenshot({ path: out + '/flag.png' });
}
if (mode === 'langs') {
  const p = await open({ ...phone, viewport: { width: 360, height: 640 } });
  ok(!(await p.locator('.pcOnly').isVisible()), 'スマホではPC操作を出さない');
  const langs = await p.$$eval('#langSel option', o => o.map(x => x.value)); ok(langs.length === 20, '20言語');
  for (const l of langs) {
    await p.selectOption('#langSel', l); await p.waitForTimeout(40);
    const bad = await p.evaluate(() => {
      const r = [], chk = (id) => { for (const e of document.querySelectorAll(`#${id} h1,#${id} h2,#${id} button,#${id} p,#${id} dt`)) { if (!e.offsetParent && id !== 'how') continue; const b = e.getBoundingClientRect(); if (e.scrollWidth > e.clientWidth + 1 || b.left < 0 || b.right > innerWidth + 1) r.push(id + ':' + e.textContent.slice(0, 20)); } };
      chk('title'); const h = document.querySelector('h1').getBoundingClientRect(), m = document.querySelector('.menu').getBoundingClientRect(); if (h.bottom > m.top) r.push('題名とボタンが重なる');
      for (const id of ['how', 'result']) { const e = document.getElementById(id); e.hidden = false; if (id === 'result') document.getElementById('resultHead').textContent = '…'; chk(id); e.hidden = true; }
      return r;
    });
    if (bad.length) ok(false, l + ' ' + bad.join(' / '));
    if (['en', 'fr', 'ta', 'ur'].includes(l)) await p.screenshot({ path: `${out}/t-${l}.png` });
  }
  await p.selectOption('#langSel', 'ur'); await p.tap('#howBtn'); await p.waitForTimeout(100); await p.screenshot({ path: out + '/how.png' });
}
if (mode === 'pc') {
  const p = await open({ viewport: { width: 1200, height: 630 }, locale: 'en-US' });
  await p.click('#howBtn'); ok(await p.locator('.pcOnly').isVisible(), 'PCではPC操作を出す'); await p.click('#howBack');
  await p.click('#start'); await p.keyboard.down('Space'); await p.waitForFunction(() => __game.match.me.hold > 0.6, null, { timeout: 9000 });
  await p.screenshot({ path: out + '/pc.png' }); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => __game.match.stats.throws === 1), 'キーボードで投げる'); await p.keyboard.up('Space');
  await p.waitForFunction(() => __game.match.me.state === 'hide', null, { timeout: 5000 }); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(60);
  ok(await p.evaluate(() => __game.match.me.state === 'run'), '矢印キーで走る');
  await p.evaluate(() => { navigator.share = undefined; const m = __game.match, foes = m.actors.filter(a => a.team < 0 && a.alive); foes.forEach(f => m.knock(f, { from: m.me })); return m.over; });
  await p.waitForSelector('#result:not([hidden])', { timeout: 9000 }); await p.click('#share');
  ok((await p.inputValue('#shareText')).includes('#techgym\nhttps://techgymjp.github.io/yukigassen/'), '共有機能がないとき'); await p.screenshot({ path: out + '/pcres.png' });
}
ok(!errors.length, 'エラーなし ' + errors.join(' | '));
await browser.close();
