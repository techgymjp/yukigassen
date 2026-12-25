// 実際の画面を動かして確かめる。 node test/ui.mjs [touch|langs|pc] （先に python3 -m http.server 8123）
import { createRequire } from 'node:module';
const { chromium } = createRequire('/')('playwright');
const [mode, out] = [process.argv[2], process.argv[3] || '/tmp'];
const URL = 'http://localhost:8123/';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [], ok = (c, m) => { console.log(c ? 'OK ' : 'NG ', mode, m); if (!c) process.exitCode = 1; };
async function open(opt) {
  const ctx = await browser.newContext(opt), p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await p.goto(URL + '#debug'); await p.waitForSelector('#title:not([hidden])'); return p;
}
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ja-JP' };
if (mode === 'touch') {
  const p = await open(phone), cdp = await p.context().newCDPSession(p);
  await p.evaluate(() => { navigator.share = async d => { window.__shared = d; }; });
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const st = () => p.evaluate(() => { const m = __game.match, s = a => ({ state: a.state, hold: a.hold, hits: a.hits, throws: a.throws }); return { me: s(m.player), foe: s(m.enemy), over: !!m.winner, pause: m.pause }; });
  await p.tap('#start'); await p.waitForTimeout(100);
  await touch('touchStart', 200, 640); await p.waitForTimeout(500);
  let s = await st(); ok(s.me.state === 'grip', '押し続けると握る');
  await touch('touchEnd'); await p.waitForTimeout(80); s = await st(); ok(s.me.state === 'hide' && s.me.hold > 0.1, '離すと隠れ、玉は残る');
  let snowy = false;
  for (const end = Date.now() + 45000; Date.now() < end;) {
    s = await st(); if (s.over) break;
    if (s.pause) { if (!snowy) { snowy = true; await p.screenshot({ path: out + '/hit.png' }); } await p.waitForTimeout(100); continue; }
    await touch('touchStart', 200, 640);
    await p.waitForFunction(() => { const m = __game.match; return m.pause || m.winner || m.player.hold > 0.7 && m.enemy.stance > 0.5; }, null, { polling: 16, timeout: 6000 }).catch(() => {});
    for (const y of [600, 540, 470, 400]) await touch('touchMove', 202, y);
    await touch('touchEnd'); await p.waitForTimeout(450);
  }
  s = await st(); ok(s.me.throws > 0, `はじくと投げる（${s.me.throws}球）`); ok(s.over, `決着 ${s.me.hits}-${s.foe.hits}`);
  await p.waitForSelector('#result:not([hidden])', { timeout: 6000 }); await p.screenshot({ path: out + '/result.png' });
  await p.tap('#share'); await p.waitForTimeout(100);
  const d = await p.evaluate(() => window.__shared); ok(d?.text.includes('#techgym') && d.url === 'https://techgymjp.github.io/yukigassen/', 'シェア ' + JSON.stringify(d));
  await p.tap('#again'); await p.waitForTimeout(200); s = await st(); ok(!s.over && s.me.hits === 0, 'もう1回');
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
  await p.click('#start'); await p.keyboard.down('Space'); await p.waitForFunction(() => __game.match.player.hold > 0.6 || __game.match.pause, null, { timeout: 9000 });
  await p.screenshot({ path: out + '/pc.png' }); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(500);
  ok(await p.evaluate(() => __game.match.player.throws === 1), 'キーボードで投げる'); await p.keyboard.up('Space');
  await p.evaluate(() => { navigator.share = undefined; const m = __game.match; m.pause = 0; m.hit({ from: m.player }, m.enemy); m.player.hits = 3; m.winner = m.player; m.emit('end', { won: true }); });
  await p.waitForSelector('#result:not([hidden])', { timeout: 9000 }); await p.click('#share');
  ok((await p.inputValue('#shareText')).includes('#techgym\nhttps://techgymjp.github.io/yukigassen/'), '共有機能がないとき'); await p.screenshot({ path: out + '/pcres.png' });
}
ok(!errors.length, 'エラーなし ' + errors.join(' | '));
await browser.close();
