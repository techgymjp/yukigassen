// 実際の画面を動かして確かめる。 node test/ui.mjs [touch|flag|langs|pc|stages|duel|duelpc|ninety] （先に python3 -m http.server 8123）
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
  ev('pointerdown', 640); if (holdFor) for (const end = performance.now() + 5000; performance.now() < end;) { const m = __game.match; if (m.over || ((m.stock ? m.me.aim > 0.5 : m.me.hold > holdFor) && m.foes(m.me).some(f => f.stance > 0.5))) break; await wait(8); }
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
if (mode === 'stages') {
  const p = await open(phone), res = () => p.waitForSelector('#result:not([hidden])', { timeout: 15000 });
  const begin = async sel => { await p.tap(sel); await p.waitForFunction(() => document.body.dataset.screen === 'play' && document.getElementById('load').hidden && !__game.match.over, null, { timeout: 20000 }); };
  const finish = team => p.evaluate(team => { const m = __game.match; m.actors.filter(a => a.team !== team && a.alive).forEach(f => m.knock(f, { from: m.actors.find(a => a.team === team) })); }, team);
  const names = [], mem = [];
  for (let i = 0; i < 4; i++) {
    await begin(i ? '#again' : '#start'); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/stage${i}.png` });
    names.push(await p.evaluate(() => __game.match.stage + ':' + (__game.view.stage === __game.match.stage))); mem.push(await p.evaluate(() => __game.view.r.info.memory.geometries));
    if (i === 1) { await finish(-1); await res(); ok(await p.evaluate(() => localStorage.getItem('yuki.stage')) === '1', '負けても同じ舞台からやり直せる'); await begin('#again'); }
    if (i === 0) {
      await p.waitForTimeout(1200);
      const w = await p.evaluate(() => { const m = __game.match, foe = m.actors[4], w = m.walls[foe.spot], me = m.me; m.actors.forEach(a => { if (a.brain) a.brain.wait = a.brain.move = 99; }); const h = w.h; m.flying ??= []; me.x = w.x; me.z = 3; me.stance = 1; foe.state = 'hide'; foe.stance = 0; me.hold = 1.5; m.throwAt(me, foe); return { i: foe.spot, h }; });
      await p.waitForTimeout(1500); const h = await p.evaluate(i => [__game.match.walls[i].h, __game.view.wallRows[i]], w.i); ok(h[0] < w.h && h[1] === 2, `固い玉で壁が崩れる ${w.h}→${h[0].toFixed(2)}`);
    }
    await finish(1); await res(); await p.waitForTimeout(100);
  }
  ok(names.join() === 'yard:true,park:true,lot:true,night:true', '4つの舞台を順に進む ' + names); ok(Math.max(...mem) - Math.min(...mem) < 8, '前の舞台の物が残らない ' + mem);
  ok(await p.evaluate(() => document.getElementById('kind').textContent.includes('制覇') && localStorage.getItem('yuki.stage') === '0'), '4つ勝つと制覇'); await p.screenshot({ path: out + '/cleared.png' });
  await p.tap('#home'); await begin('#daily'); const look = () => p.evaluate(() => { const m = __game.match; return JSON.stringify([m.stage, m.gusts, m.actors.map(a => a.brain && [a.brain.wait, a.brain.move, a.brain.miss])]); });
  const a = await look(); await p.evaluate(() => __game.start('daily')); const b = await look(); ok(a === b, '今日の雪は何度作っても同じ条件');
  await finish(1); await res(); ok(await p.evaluate(() => document.getElementById('again').hidden && !document.getElementById('tomorrow').hidden), '今日の雪はやり直せない'); await p.waitForTimeout(100); await p.screenshot({ path: out + '/daily.png' });
  await p.tap('#home'); await p.tap('#daily'); await res(); ok(await p.evaluate(() => document.body.dataset.screen === 'result'), '2回目は今日の結果を見せる');
  await p.evaluate(() => { navigator.share = async d => { window.__shared = d; }; }); await p.tap('#share'); await p.waitForTimeout(100); const d = await p.evaluate(() => window.__shared.text); ok(d.includes('今日の雪') && d.includes('#techgym'), 'シェア ' + d.replace('\n', ' / '));
  await p.setViewportSize({ width: 360, height: 640 }); await p.tap('#home');
  const { LANGS, text } = await p.evaluate(async () => { const m = await import('./src/i18n.js'); return { LANGS: m.LANGS, text: Object.fromEntries(m.LANGS.map(l => [l, m.text(l)])) }; });
  for (const l of LANGS) { const bad = await p.evaluate(([l, t]) => {
    const r = [], hud = document.getElementById('hud'), b = document.getElementById('banner'); document.documentElement.lang = l; hud.hidden = false;
    for (const k of ['yard', 'park', 'lot', 'night']) { bannerName.textContent = `${t.daily}: ${t[k]}`; bannerTip.textContent = t[k + 'Tip']; if (b.scrollWidth > b.clientWidth + 1 || b.offsetHeight > 190) r.push(k + b.offsetHeight); } hud.hidden = true; return r; }, [l, text[l]]); if (bad.length) ok(false, l + ' 舞台名 ' + bad); }
}
const begin = async (p, sel) => { await p.click(sel); await p.waitForFunction(() => document.body.dataset.screen === 'play' && document.getElementById('load').hidden && !__game.match.over, null, { timeout: 20000 }); await p.waitForTimeout(1300); };
const until = (p, f, a) => p.waitForFunction(f, a, { timeout: 15000, polling: 16 }).then(() => true, () => false);
if (mode === 'duel') {
  const p = await open(phone); await begin(p, '#duel');
  ok(await p.evaluate(() => __game.match.actors.length === 2 && document.getElementById('hud').hidden && !document.getElementById('duo').hidden), '2人だけで、画面が上下に分かれる');
  ok(await p.evaluate(() => document.querySelector('.half.red').getBoundingClientRect().bottom <= 423 && document.querySelector('.half.blue').getBoundingClientRect().top >= 421), '赤の表示が上、青の表示が下');
  // 2人の指を同時に。上の人は上下左右が逆
  const ev = (n, id, x, y) => p.evaluate(([n, id, x, y]) => document.getElementById('stage').dispatchEvent(new PointerEvent(n, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true })), [n, id, x, y]);
  await ev('pointerdown', 11, 200, 700); await ev('pointerdown', 22, 200, 150);
  ok(await until(p, () => __game.match.me.hold > 0.5 && __game.match.rival.hold > 0.5), '2人が同時に握れる'); await p.screenshot({ path: out + '/duel.png' });
  await ev('pointerup', 11, 200, 700); await p.waitForTimeout(120); ok(await p.evaluate(() => __game.match.me.state === 'hide' && __game.match.rival.state === 'grip'), '片方が離しても、もう片方は握ったまま'); await ev('pointerup', 22, 200, 150); await p.waitForTimeout(150);
  const flick = (id, y0, dy) => p.evaluate(([id, y0, dy]) => { const el = document.getElementById('stage'), ev = (n, y) => el.dispatchEvent(new PointerEvent(n, { pointerId: id, pointerType: 'touch', clientX: 195, clientY: y, bubbles: true, cancelable: true })); ev('pointerdown', y0); for (let i = 1; i < 5; i++) { const t = performance.now(); while (performance.now() - t < 9); ev('pointermove', y0 + dy * i); } ev('pointerup', y0 + dy * 4); }, [id, y0, dy]);
  const z = await p.evaluate(() => [__game.match.me.z, __game.match.rival.z]); await flick(11, 700, -30); await flick(22, 150, 30); await p.waitForTimeout(150);
  const z2 = await p.evaluate(() => [__game.match.me.z, __game.match.rival.z, __game.match.me.state, __game.match.rival.state]); ok(z2[0] < z[0] && z2[1] > z[1], 'それぞれ自分から見て前へはじくと、前へ走る ' + z2);
  await until(p, () => __game.match.me.state === 'hide' && __game.match.rival.state === 'hide');
  await p.evaluate(() => { const m = __game.match; m.rival.hold = 1; }); await p.evaluate(() => { const el = document.getElementById('stage'); el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 22, clientX: 200, clientY: 100, bubbles: true })); }); await p.waitForTimeout(420);
  await p.evaluate(() => { const el = document.getElementById('stage'), ev = (n, y) => el.dispatchEvent(new PointerEvent(n, { pointerId: 22, clientX: 200, clientY: y, bubbles: true })); for (const y of [130, 180, 240]) { const t = performance.now(); while (performance.now() - t < 9); ev('pointermove', y); } ev('pointerup', 240); });
  ok(await until(p, () => __game.match.rival.throws === 1), '上の人が握ってからはじくと投げる');
  const win = async team => { await until(p, () => !__game.match.over && document.body.dataset.screen === 'play'); await p.evaluate(team => { const m = __game.match, [w, l] = team > 0 ? [m.me, m.rival] : [m.rival, m.me]; m.knock(l, { from: w }); }, team); await p.waitForTimeout(250); };
  await win(1); await p.screenshot({ path: out + '/round.png' }); await until(p, () => __game.duel.round === 2); await win(-1); await until(p, () => __game.duel.round === 3); await win(-1); await until(p, () => __game.duel.round === 4); await win(-1);
  await p.waitForSelector('#result:not([hidden])', { timeout: 9000 }); ok(await p.evaluate(() => document.getElementById('score').textContent === '1 - 3' && document.getElementById('resultHead').textContent === '赤の勝ち！' && document.getElementById('photo').naturalWidth === 640), '3本先取で赤の勝ち、写真も出る'); await p.waitForTimeout(150); await p.screenshot({ path: out + '/duelres.png' });
  await p.evaluate(() => { navigator.share = async d => { window.__shared = d; }; }); await p.tap('#share'); await p.waitForTimeout(100); const d = await p.evaluate(() => window.__shared); ok(d.text.includes('1対1') && d.text.includes('#techgym'), 'シェア ' + d.text);
  await begin(p, '#again'); ok(await p.evaluate(() => __game.duel.round === 1 && __game.duel.wins[-1] === 0), 'もう1回は1対1を最初から');
  // 時間切れは前にいるほう
  await p.evaluate(() => { const m = __game.match; m.me.z = 2; m.left = 0.05; }); ok(await until(p, () => __game.duel.wins[1] === 1 && __game.match.over?.kind === 'ahead'), '時間切れは前にいる青の1本');
  ok(await p.evaluate(() => localStorage.getItem('yuki.stage') === null), '勝ち抜きの進みは変わらない');
}
if (mode === 'duelpc') {
  const p = await open({ viewport: { width: 1200, height: 630 }, locale: 'en-US' }); await begin(p, '#duel');
  await p.keyboard.down('Space'); await p.keyboard.down('Enter'); ok(await until(p, () => __game.match.me.hold > 0.5 && __game.match.rival.hold > 0.5), 'スペースとEnterで2人が同時に握る'); ok(await p.evaluate(() => document.querySelector('.half.red').getBoundingClientRect().right <= 601), '赤の表示が左'); await p.screenshot({ path: out + '/duelpc.png' });
  await p.keyboard.press('KeyW'); ok(await until(p, () => __game.match.rival.throws === 1), 'Wで赤が投げる'); await p.keyboard.up('Space'); await p.keyboard.up('Enter');
  await until(p, () => __game.match.me.state === 'hide' && !__game.match.over); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(60); ok(await p.evaluate(() => ['run', 'out'].includes(__game.match.me.state)), '矢印で青が走る');
}
if (mode === 'ninety') {
  const p = await open(phone); await begin(p, '#ninety');
  ok(await p.evaluate(() => __game.match.stock[1] <= 45 && document.querySelector('#pipsMe .stock').offsetWidth > 0 && __game.view.flags.every(f => !f.g.visible)), '残りの玉を出し、旗は出さない');
  const from = await p.evaluate(() => __game.match.me.throws); for (let i = 0; i < 6; i++) { await swipe(p, 0.8); await p.waitForTimeout(500); if (i === 1) await p.screenshot({ path: out + '/ninety.png' }); } ok(await p.evaluate(n => __game.match.me.throws >= n + 2, from), '構えてからはじくと投げる');
  await until(p, () => __game.match.me.state !== 'out'); await p.evaluate(() => { const m = __game.match; m.me.guard = 0; m.knock(m.me, { from: m.actors[4] }); }); ok(await until(p, () => __game.match.me.state === 'hide'), '当たっても戻ってくる'); ok(await p.evaluate(() => __game.match.me.no === 1), '別の人に交代しない');
  await p.evaluate(() => { const m = __game.match; m.stock[1] = Math.min(2, m.stock[1]); m.stock[-1] = Math.min(2, m.stock[-1]); m.points[1] += 40; }); await p.waitForSelector('#result:not([hidden])', { timeout: 60000 });
  const r = await p.evaluate(() => [__game.match.over.kind, document.getElementById('score').textContent, document.getElementById('resultHead').textContent, document.getElementById('kind').textContent]); ok(['balls', 'time'].includes(r[0]) && r[2] === '勝ち！', '投げきると、当てた数で決まる ' + r); await p.waitForTimeout(150); await p.screenshot({ path: out + '/ninetyres.png' });
  await begin(p, '#again'); ok(await p.evaluate(() => __game.mode === 'ninety' && localStorage.getItem('yuki.stage') === null), 'もう1回も90個勝負');
}
ok(!errors.length, 'エラーなし ' + errors.join(' | '));
await browser.close();
