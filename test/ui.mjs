// 実際の画面を動かして確かめる。 node test/ui.mjs [touch|flag|langs|pc|stages|duel|duelpc|ninety|lesson|lessonpc|photo|days|offline|pause|app|wide] （先に python3 -m http.server 8123）
import { createRequire } from 'node:module';
const { chromium } = createRequire('/')('playwright');
const [mode, out] = [process.argv[2], process.argv[3] || '/tmp'];
const URL = 'http://localhost:8123/';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [], ok = (c, m) => { console.log(c ? 'OK ' : 'NG ', mode, m); if (!c) process.exitCode = 1; };
async function open(opt, fresh) {
  const ctx = await browser.newContext(opt), p = await ctx.newPage();
  if (!fresh) await p.addInitScript(() => localStorage.setItem('yuki.taught', '1'));   // 練習をすませた人として始める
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
  await p.waitForSelector('#result:not([hidden])', { timeout: 8000 }); ok(await p.evaluate(() => document.getElementById('photo').naturalWidth === 1080), '決着の写真'); await p.waitForTimeout(150); await p.screenshot({ path: out + '/result.png' });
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
  ok(await until(p, () => __game.match.rival.throws === 1), '上の人が握ってからはじくと投げる'); ok(await p.evaluate(() => __game.match.rival.target === __game.match.me), '前へ投げれば相手をねらう');
  const win = async team => { await until(p, () => !__game.match.over && document.body.dataset.screen === 'play'); await p.evaluate(team => { const m = __game.match, [w, l] = team > 0 ? [m.me, m.rival] : [m.rival, m.me]; m.knock(l, { from: w }); }, team); await p.waitForTimeout(250); };
  await win(1); await p.screenshot({ path: out + '/round.png' }); await until(p, () => __game.duel.round === 2); await win(-1); await until(p, () => __game.duel.round === 3); await win(-1); await until(p, () => __game.duel.round === 4); await win(-1);
  await p.waitForSelector('#result:not([hidden])', { timeout: 9000 }); ok(await p.evaluate(() => document.getElementById('score').textContent === '1 - 3' && document.getElementById('resultHead').textContent === '赤の勝ち！' && document.getElementById('photo').naturalWidth === 1080), '3本先取で赤の勝ち、写真も出る'); await p.waitForTimeout(150); await p.screenshot({ path: out + '/duelres.png' });
  await p.evaluate(() => { navigator.share = async d => { window.__shared = d; }; }); await p.tap('#share'); await p.waitForTimeout(100); const d = await p.evaluate(() => window.__shared); ok(d.text.includes('1対1') && d.text.includes('#techgym'), 'シェア ' + d.text);
  await begin(p, '#again'); ok(await p.evaluate(() => __game.duel.round === 1 && __game.duel.wins[-1] === 0), 'もう1回は1対1を最初から');
  // 時間切れは前にいるほう
  await p.evaluate(() => { const m = __game.match; m.me.z = 2; m.left = 0.05; }); ok(await until(p, () => __game.duel.wins[1] === 1 && __game.match.over?.kind === 'ahead'), '時間切れは前にいる青の1本');
  ok(await p.evaluate(() => localStorage.getItem('yuki.stage') === null), '勝ち抜きの進みは変わらない');
}
if (mode === 'duelpc') {
  const p = await open({ viewport: { width: 1200, height: 630 }, locale: 'en-US' }); await begin(p, '#duel');
  await p.keyboard.down('Space'); await p.keyboard.down('Enter'); ok(await until(p, () => __game.match.me.hold > 0.5 && __game.match.rival.hold > 0.5), 'スペースとEnterで2人が同時に握る'); ok(await p.evaluate(() => document.querySelector('.half.red').getBoundingClientRect().right <= 601), '赤の表示が左'); await p.screenshot({ path: out + '/duelpc.png' });
  await p.keyboard.press('KeyW'); ok(await until(p, () => __game.match.rival.throws === 1), 'Wで赤が投げる'); ok(await p.evaluate(() => __game.match.rival.target === __game.match.me), '斜め前の相手をねらう'); await p.keyboard.up('Space'); await p.keyboard.up('Enter');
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
const say = p => p.evaluate(() => document.getElementById('teachText').textContent), at = (p, n) => until(p, n => __game.lesson?.step === n, n);
if (mode === 'lesson') {
  const p = await open(phone, true); await p.tap('#daily'); ok(await until(p, () => __game.mode === 'lesson' && !document.getElementById('teach').hidden), '初めてなら、先に練習が始まる'); await p.waitForTimeout(600);
  ok(!(await say(p)).includes('スペース'), 'スマホではキーの説明を出さない');
  await swipe(p); await p.waitForTimeout(150); ok(await p.evaluate(() => __game.match.me.state !== 'run' && __game.lesson.step === 0), '投げる練習の間は走らない'); await p.screenshot({ path: out + '/l0.png' });
  await swipe(p, 0.85); ok(await at(p, 2), '握ってはじくと、必ず当たって次へ'); await p.waitForTimeout(700); await p.screenshot({ path: out + '/l2.png' });
  await swipe(p); ok(await at(p, 3), 'はじいて走ると次へ');
  const ev = n => p.evaluate(n => document.getElementById('stage').dispatchEvent(new PointerEvent(n, { pointerId: 5, clientX: 200, clientY: 640, bubbles: true })), n);
  await ev('pointerdown'); ok(await until(p, () => document.getElementById('splat').classList.contains('on')), '握り続けると当たる'); ok(await p.evaluate(() => __game.lesson.step === 3 && !__game.match.over), '当たってもやり直せる'); await ev('pointerup');
  await p.waitForTimeout(700); await ev('pointerdown'); ok(await until(p, () => __game.lesson.foe.state === 'windup'), 'もう一度投げてくる'); await p.screenshot({ path: out + '/l3.png' }); await ev('pointerup');
  ok(await at(p, 4), '「！」で離すと終わり'); ok(await until(p, () => __game.mode === 'daily' && document.getElementById('teach').hidden && !__game.lesson), 'そのまま、選んだ「今日の雪」へ進む');
  await p.reload(); await p.waitForSelector('#title:not([hidden])'); await p.tap('#start'); ok(await until(p, () => __game.mode === 'ladder' && document.body.dataset.screen === 'play'), '2回目からは練習なし');
}
if (mode === 'lessonpc') {
  const p = await open({ viewport: { width: 1200, height: 630 }, locale: 'en-US' }, true); await p.click('#start'); await until(p, () => !!__game.lesson); await p.waitForTimeout(500);
  await p.keyboard.down('Space'); await at(p, 1); await p.keyboard.press('ArrowUp'); ok(await at(p, 2), 'PCも、スペースと↑で投げて次へ'); await p.keyboard.up('Space');
  await until(p, () => __game.match.me.state === 'hide'); await p.keyboard.press('ArrowUp'); ok(await at(p, 3), '↑で走って次へ'); await p.screenshot({ path: out + '/lpc.png' });
  await p.click('#skip'); ok(await until(p, () => __game.mode === 'ladder' && !__game.lesson), 'とばすと本番へ');
  await p.evaluate(() => { document.documentElement.style.setProperty('--x', 1); }); await p.setViewportSize({ width: 360, height: 640 });
  const bad = await p.evaluate(async () => { const { LANGS, text } = await import('./src/i18n.js'), r = [], el = document.getElementById('teach'); el.hidden = false; for (const l of LANGS) for (const k of ['tHold', 'tThrow', 'tRun', 'tHide', 'pHide']) { document.getElementById('teachText').textContent = text(l)[k]; if (el.scrollWidth > el.clientWidth + 1 || el.offsetHeight > 190) r.push(l + k + el.offsetHeight); } return r; }); ok(!bad.length, '20言語とも練習の文が収まる ' + bad);
}
if (mode === 'photo') {
  const p = await open(phone), finish = async sel => { await begin(p, sel); await p.evaluate(() => { const m = __game.match; m.actors.filter(a => a.team < 0 && a.alive).forEach(f => m.knock(f, { from: m.me })); }); await p.waitForSelector('#result:not([hidden])', { timeout: 15000 }); ok(await until(p, () => !!__game.card), 'シェア用の画像ができる'); };
  const save = async name => { const b = await p.evaluate(async () => { const r = new FileReader(); r.readAsDataURL(__game.card); await new Promise(q => { r.onload = q; }); return r.result.split(',')[1]; }); (await import('node:fs')).writeFileSync(`${out}/${name}.jpg`, Buffer.from(b, 'base64')); };
  await finish('#start'); await save('card-ja');
  await p.evaluate(() => { navigator.canShare = d => !!d.files; navigator.share = async d => { window.__shared = { text: d.text, type: d.files[0].type, size: d.files[0].size }; }; }); await p.tap('#share'); await p.waitForTimeout(100);
  const d = await p.evaluate(() => window.__shared); ok(d.type === 'image/jpeg' && d.size > 20000 && d.text.includes('#techgym') && d.text.includes('https://techgymjp.github.io/yukigassen/'), '写真と文を一緒に送る ' + JSON.stringify(d));
  await p.evaluate(() => { navigator.canShare = undefined; navigator.share = undefined; }); await p.tap('#share'); ok(await p.evaluate(() => { const a = document.getElementById('savePhoto'); return !a.hidden && a.href.startsWith('blob:') && a.download === 'yukigassen.jpg'; }), '送れない端末では写真を保存できる'); await p.screenshot({ path: out + '/save.png' });
  await p.tap('#home'); await p.selectOption('#langSel', 'ar'); await finish('#start'); await save('card-ar');
}
if (mode === 'days') {
  const D = await import('../src/daily.js'), mk = o => ({ days: o, best: 0 });
  ok(D.streak({ '2026-12-30': 1, '2026-12-31': -1, '2027-01-01': 0 }, '2027-01-01') === 3 && D.streak({ '2028-02-28': 1, '2028-02-29': 1, '2028-03-01': 1 }, '2028-03-01') === 3, '年末年始とうるう日をまたいで数える');
  ok(D.add(mk({ '2026-12-20': 1 }), '2026-12-22', 1).best === 1 && D.parse('{こわれた').best === 0 && D.parse('null').best === 0, '1日あくと1から。こわれた記録でも動く');
  const p = await open(phone), today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), days = { [D.shift(today, -5)]: 1, [D.shift(today, -3)]: -1, [D.shift(today, -2)]: 0 };
  // 昨日の分は、記録を付け始める前の形で残っている
  await p.evaluate(([d, y]) => { localStorage.setItem('yuki.days', JSON.stringify({ days: d, best: 2 })); localStorage.setItem('yuki.daily', JSON.stringify({ day: y, team: 1, kind: 'out', stage: 'yard', score: '3-0', thrown: 1, hit: 1 })); }, [days, D.shift(today, -1)]);
  await begin(p, '#daily'); await p.evaluate(() => { const m = __game.match; m.actors.filter(a => a.team < 0 && a.alive).forEach(f => m.knock(f, { from: m.me })); }); await p.waitForSelector('#result:not([hidden])', { timeout: 15000 });
  const see = () => p.evaluate(() => [document.getElementById('streakNow').textContent, document.getElementById('streakBest').textContent, [...document.querySelectorAll('#week i')].map(e => e.dataset.team ?? '-').join()].join(' ')); let v = await see(); ok(v === '4 4 -,1,-,-1,0,1,1', '連続4日、最高4日、直近7日の印 ' + v); await p.waitForTimeout(200); await p.screenshot({ path: out + '/days.png' });
  await p.evaluate(() => { navigator.share = async d => { window.__shared = d; }; navigator.canShare = undefined; }); await p.tap('#share'); await p.waitForTimeout(100); ok((await p.evaluate(() => window.__shared.text)).includes('連続日数 4'), 'シェアに連続日数が入る');
  await p.reload(); await p.waitForSelector('#title:not([hidden])'); await p.tap('#daily'); await p.waitForSelector('#result:not([hidden])'); v = await see(); ok(v.startsWith('4 4'), '開き直しても残る ' + v);
  // 途中で読み込み直しても、題名へ戻っても、その日はやり直せない
  for (const leave of ['読み込み直し', '題名へ戻る']) {
    const q = await open(phone), g = f => q.evaluate(f); await begin(q, '#daily'); await q.waitForFunction(() => __game.match.time > 0.2); await g(() => { const m = __game.match; m.knock(m.actors.find(a => a.team < 0), { from: m.me }); }); await q.waitForTimeout(200);
    if (leave === '題名へ戻る') { await q.tap('#pauseBtn'); ok(await q.locator('#dailyOnce').isVisible(), 'ポーズに注意書きが出る'); await q.screenshot({ path: out + '/once.png' }); await q.tap('#quit'); } else { await q.reload(); }
    await q.waitForSelector('#title:not([hidden])'); await q.tap('#daily'); await q.waitForSelector('#result:not([hidden])'); const w = await g(() => ['kind', 'score', 'streakNow'].map(id => document.getElementById(id).textContent).join()); ok(w === '途中で終了,3 - 2,1', `${leave}と、途中で終了になる ${w}`); await q.context().close();
  }
  await p.setViewportSize({ width: 360, height: 640 }); const bad = await p.evaluate(async () => { const { LANGS, text } = await import('./src/i18n.js'), r = [], e = document.getElementById('log'); for (const l of LANGS) { const t = text(l); e.querySelectorAll('[data-t]').forEach(x => { x.textContent = t[x.dataset.t]; }); if (e.scrollWidth > e.clientWidth + 1 || e.offsetHeight > 100) r.push(l); } return r; }); ok(!bad.length, '20言語とも記録が収まる ' + bad);
}
if (mode === 'offline') {
  const p = await open(phone); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
  const m = await p.evaluate(async () => { const j = await (await fetch('manifest.webmanifest')).json(), r = []; for (const i of j.icons) { const b = await createImageBitmap(await (await fetch(i.src)).blob()); r.push(`${b.width}x${b.height}` === i.sizes); } return [j.display, r.every(Boolean)]; }); ok(m[0] === 'standalone' && m[1], 'アプリの情報とアイコンの大きさが合う');
  await p.context().setOffline(true); await p.reload(); await p.waitForSelector('#title:not([hidden])', { timeout: 30000 }); ok(await p.evaluate(() => fetch('README.md?' + Math.random()).then(() => false, () => true)), '通信は本当に切れている'); await p.waitForTimeout(100); if (errors.length === 1 && errors[0].includes('ERR_FAILED')) errors.length = 0;   // わざと失敗させた1件
  ok(await p.evaluate(() => __game.audioState().sounds >= 14), '電波がなくても開いて、音も用意できる');
  await begin(p, '#start'); ok(await p.evaluate(() => __game.match.time > 0), '電波がなくても試合ができる'); await p.context().setOffline(false);
  await p.reload(); await p.waitForSelector('#title:not([hidden])');
  await p.tap('#howBtn'); await p.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = async () => { window.__asked = true; }; dispatchEvent(e); }); await p.tap('#install'); ok(await p.evaluate(() => window.__asked && document.getElementById('install').hidden), '遊び方ページからホーム画面に追加できる');
  const q = await open({ ...phone, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }); await q.tap('#howBtn'); await q.tap('#install'); ok(await q.locator('#installTip').isVisible(), 'iPhoneではやり方を出す'); await q.screenshot({ path: out + '/ios.png' });
}
if (mode === 'wide') {
  // 横向きと小さい画面で、押すものが画面の外や音ボタンの下に行かないか
  const p = await open(phone), sizes = [[568, 320], [640, 360], [667, 375], [844, 390], [932, 430], [320, 568], [360, 640], [390, 844]];
  await begin(p, '#start'); await p.evaluate(() => { const m = __game.match; m.actors.filter(a => a.team < 0 && a.alive).forEach(f => m.knock(f, { from: m.me })); }); await p.waitForSelector('#result:not([hidden])', { timeout: 15000 });
  const cut = [], title = [], how = [];
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height }); await p.waitForTimeout(120);
    const r = await p.evaluate(async () => {
      const { LANGS, text } = await import('./src/i18n.js'), $ = id => document.getElementById(id), sel = $('langSel'), R = e => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom, out = { cut: [], title: [], how: [] }, only = id => ['title', 'how', 'result'].forEach(o => { $(o).hidden = o !== id; });
      for (const l of LANGS) {
        sel.value = l; sel.dispatchEvent(new Event('change'));
        only('result'); $('again').textContent = text(l).next;
        for (const daily of [false, true]) { $('again').hidden = daily; $('log').hidden = $('tomorrow').hidden = !daily; if (daily && !$('week').children.length) $('week').innerHTML = '<i>1</i>'.repeat(7); for (const id of ['share', 'home', 'again']) { const q = R($(id)); if (q.width && (q.bottom > innerHeight || q.top < 0 || q.right > innerWidth || q.left < 0)) out.cut.push(`${l}${daily ? '日' : ''}:${id}`); } const inside = [$('photo'), $('again'), $('week')].filter(e => R(e).width).map(R); for (const e of document.querySelectorAll('#result h2, #result p, #result dl div, #score')) if (R(e).width) { const g = document.createRange(); g.selectNodeContents(e); inside.push(...g.getClientRects()); } if (inside.some(q => hit(q, R($('mute'))))) out.cut.push(`${l}${daily ? '日' : ''}:音`); }
        only('title'); const range = document.createRange(); range.selectNodeContents(document.querySelector('h1')); if ([...range.getClientRects()].some(q => hit(q, R($('mute'))) || q.left < 0 || q.right > innerWidth)) out.title.push(l); for (const b of document.querySelectorAll('.menu button, .menu .lang')) if (R(b).bottom > innerHeight) { out.title.push(l + ':' + b.id); break; }
        only('how'); const box = $('how'), top = R(box).top + box.clientTop; for (let y = 0; y < box.scrollHeight - box.clientHeight; y += 60) { box.scrollTop = y; const m = R($('mute')); if ([...document.querySelectorAll('.sheet p, .sheet h2')].some(e => { const g = document.createRange(); g.selectNodeContents(e); return [...g.getClientRects()].some(q => q.bottom > top + 1 && q.width && hit({ left: q.left, right: q.right, top: Math.max(top, q.top), bottom: q.bottom }, m)); })) { out.how.push(l); break; } }
      } only('result'); return out; });
    if (r.cut.length) cut.push(`${width}x${height} ${r.cut.join()}`); if (r.title.length) title.push(`${width}x${height} ${r.title.join()}`); if (r.how.length) how.push(`${width}x${height} ${r.how.join()}`);
  }
  ok(!cut.length, '結果のボタンが最初から見える ' + cut.join(' / ')); ok(!title.length, '題名とボタンが音ボタンに重ならず収まる ' + title.join(' / ')); ok(!how.length, '遊び方の文字が音ボタンに重ならない ' + how.join(' / '));
  await p.setViewportSize({ width: 667, height: 375 }); await p.evaluate(() => { const s = document.getElementById('langSel'); s.value = 'ja'; s.dispatchEvent(new Event('change')); document.getElementById('again').hidden = false; document.getElementById('log').hidden = document.getElementById('tomorrow').hidden = true; }); await p.waitForTimeout(500); await p.screenshot({ path: out + '/result.png' });
  await p.evaluate(() => { const s = document.getElementById('langSel'); s.value = 'de'; s.dispatchEvent(new Event('change')); }); await p.tap('#home'); await p.waitForTimeout(300); await p.screenshot({ path: out + '/title.png' });
  await p.setViewportSize({ width: 390, height: 844 }); await p.tap('#howBtn'); await p.evaluate(() => { document.getElementById('how').scrollTop = 130; }); await p.waitForTimeout(200); await p.screenshot({ path: out + '/how.png' });
}
if (mode === 'pause') {
  const p = await open(phone), g = f => p.evaluate(f); await begin(p, '#start'); await p.waitForFunction(() => __game.match.time > 0.2);
  ok(await p.locator('#pauseBtn').isVisible() && !await p.locator('#mute').isVisible(), '試合中は右上がポーズになる');
  await p.tap('#pauseBtn'); const t0 = await g(() => __game.match.time); await p.waitForTimeout(700); ok(await p.locator('#pause').isVisible() && await g(() => __game.match.time) === t0, 'ポーズ中は試合が進まない'); await p.screenshot({ path: out + '/pause.png' });
  await p.tap('#resume'); await p.waitForFunction(t => __game.match.time > t, t0); ok(true, 'つづきから始まる');
  await g(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); ok(await p.locator('#pause').isVisible(), '別のアプリへ移ると止まる');
  await g(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await p.tap('#quit'); ok(await p.locator('#title').isVisible(), 'タイトルへ戻れる');
  ok(await g(() => document.getElementById('appInfo').hidden), 'Web版にアプリ用の表示は出ない');
}
if (mode === 'app') {
  // 端末の機能と広告の偽物を入れて、アプリの中と同じ動きをさせる
  const fake = () => {
    const L = {}, log = window.__log = []; window.__earn = true; window.__ids = []; const fire = (n, d) => (L[n] || []).forEach(f => f(d)), add = (n, f) => { (L[n] ??= []).push(f); }; window.__back = () => fire('backButton');
    const full = (name, shut) => async () => { log.push(name); setTimeout(() => { if (name === 'reward') { fire('onRewardedVideoAdShowed'); if (window.__earn) fire('onRewardedVideoAdReward'); } fire(shut); }, 60); };
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {
      App: { addListener: add, exitApp: () => log.push('exit') }, Share: { share: async d => { window.__shared = d; } }, Filesystem: { writeFile: async d => { window.__file = d; return { uri: 'file:///cache/' + d.path }; } },
      AdMob: { addListener: add, initialize: async () => {}, requestConsentInfo: async () => ({ status: 'NOT_REQUIRED', canRequestAds: true, privacyOptionsRequirementStatus: 'REQUIRED' }), prepareInterstitial: async d => { window.__ids.push(d); }, prepareRewardVideoAd: async d => { window.__ids.push(d); },
        showInterstitial: full('inter', 'interstitialAdDismissed'), showRewardVideoAd: full('reward', 'onRewardedVideoAdDismissed'), showBanner: async d => { window.__ids.push(d); log.push('banner+'); fire('bannerAdSizeChanged', { height: 60 }); }, resumeBanner: async () => log.push('banner+'), hideBanner: async () => log.push('banner-'), showPrivacyOptionsForm: async () => log.push('privacy') } } };
  };
  const c0 = await browser.newContext(phone); await c0.close();
  const launch = async (url, before) => { const ctx = await browser.newContext({ ...phone, viewport: { width: 360, height: 640 } }), p = await ctx.newPage(); await p.addInitScript(() => localStorage.setItem('yuki.taught', '1')); await p.addInitScript(fake); if (before) await before(p); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text())); await p.goto(url); await p.waitForSelector('#title:not([hidden])'); return p; };
  const p = await launch(URL + '#debug'); await p.evaluate(() => { const v = __game.view; v.maxRatio = v.minRatio = v.ratio = 0.3; v.resize(); v.sun.castShadow = false; });
  const log = async () => p.evaluate(() => __log.splice(0).join(' ')), see = id => p.waitForSelector(`#${id}:not([hidden])`, { timeout: 15000 }), back = () => p.evaluate(() => __back());
  ok(await log() === 'banner+', '題名の画面にバナー');
  await p.tap('#howBtn'); ok(await p.locator('#policy').isVisible() && await p.locator('#adSet').isVisible() && await log() === '', '遊び方ページに方針と広告の設定。開くときは全画面広告なし'); await back(); await see('title'); ok((await log()).includes('inter'), '遊び方から戻るときに全画面広告');
  await p.tap('#start'); await see('hud'); let l = await log(); ok(/inter/.test(l) && l.endsWith('banner-'), '始めるときに全画面広告。試合中はバナーなし ' + l);
  await p.waitForFunction(() => __game.match.time > 0); await back(); await see('pause'); ok(await log() === 'banner+', '戻るボタンでポーズ。バナーあり'); await p.tap('#resume'); await see('hud'); ok((await log()).includes('inter'), '再開で全画面広告');
  const lose = () => p.evaluate(() => { const m = __game.match, f = m.actors.find(a => a.team < 0 && a.alive); for (let i = 0; i < 9 && !m.over; i++) m.knock(m.me, { from: f }); });
  await lose(); await see('revive'); await p.waitForTimeout(100); await p.screenshot({ path: out + '/revive.png' }); await log(); await p.tap('#reviveAd'); await see('hud'); ok((await log()).includes('reward'), '負けたあと、広告を見ると続きができる');
  let m = await p.evaluate(() => { const m = __game.match; return [!m.over, m.me.alive, m.me.human, m.revived, m.left >= 19, m.side(1).length, m.side(-1).length].join(); }); ok(m === 'true,true,true,1,true,1,3', '起き上がるのは自分だけ。相手はそのまま ' + m);
  await p.waitForFunction(() => __game.match.me.state === 'hide', null, { timeout: 15000 }); await p.waitForFunction(() => __game.match.me.guard === 0, null, { timeout: 15000 });
  await lose(); await see('result'); ok((await p.textContent('#where')).includes('復活1回') && !(await log()).includes('reward'), '2回目は復活なし。結果に復活1回と出る'); await p.waitForTimeout(300); await p.screenshot({ path: out + '/result.png' });
  await p.waitForFunction(() => !!__game.card); await p.tap('#share'); await p.waitForFunction(() => !!window.__shared); m = await p.evaluate(() => [__shared.files[0], /復活1回/.test(__shared.text), /#techgym/.test(__shared.text), /https:\/\/techgymjp/.test(__shared.text), __file.directory, atob(__file.data).slice(6, 10)].join()); ok(m === 'file:///cache/yukigassen.jpg,true,true,true,CACHE,JFIF', '共有メニューに写真と文を渡す ' + m);
  await p.tap('#again'); await see('hud'); ok((await log()).includes('inter'), 'もう一度で全画面広告'); await p.waitForFunction(() => __game.match.time > 0); await p.evaluate(() => { window.__earn = false; }); await lose(); await see('revive'); await p.tap('#reviveAd'); await see('result'); ok(!await p.evaluate(() => __game.match.revived), '広告を途中で閉じたら復活しない');
  // 旗を取られて負けたときも、旗が戻って続く
  await p.evaluate(() => { window.__earn = true; }); await p.tap('#again'); await see('hud'); await p.waitForFunction(() => __game.match.time > 0); await p.evaluate(() => { const m = __game.match, f = m.actors.find(a => a.team < 0); f.x = 0; f.z = 8.2; f.state = 'dive'; f.t = 9; f.spot = 'flag'; f.goal = { to: 'flag', x: 0, z: 9.2 }; f.vz = 1; }); await see('revive'); await p.tap('#reviveAd'); await see('hud'); await p.waitForTimeout(400); ok(await p.evaluate(() => !__game.match.over && !__game.match.actors.some(a => a.state === 'dive')), '旗を取られたあとも続きができる');
  await back(); await see('pause'); await log(); await p.tap('#quit'); await see('title'); ok((await log()).includes('inter'), 'ポーズから題名へ戻るときに全画面広告'); await p.waitForTimeout(100); await p.screenshot({ path: out + '/title.png' }); await back(); ok((await log()).includes('exit'), '題名で戻るボタンを押すと終わる');
  const bad = await p.evaluate(async () => {
    const { LANGS, text } = await import('./src/i18n.js'), $ = id => document.getElementById(id), sel = $('langSel'), r = [], limit = innerHeight - 60;
    for (const l of LANGS) { sel.value = l; sel.dispatchEvent(new Event('change')); for (const id of ['title', 'pause', 'revive']) { for (const o of ['title', 'pause', 'revive', 'how', 'result']) $(o).hidden = o !== id; for (const b of $(id).querySelectorAll('button, h1, h2, .lang')) { const q = b.getBoundingClientRect(); if (q.width && (q.bottom > limit || q.top < 0 || q.left < 0 || q.right > innerWidth || b.scrollWidth > b.clientWidth + 1)) r.push(`${l}:${id}:${b.id || b.tagName}`); } } } return r; });
  ok(!bad.length, '低い画面とバナーでも、20言語のボタンが隠れない ' + bad);
  const q = await launch(URL + '#debug', p => p.route('**/src/build.js', r => r.fulfill({ contentType: 'text/javascript', body: "export const BUILD = { ads: 'production', version: 'v' };" }))); await q.tap('#start'); await q.waitForSelector('#hud:not([hidden])'); const used = await q.evaluate(() => __ids); ok(new Set(used.map(u => u.adId)).size === 3 && used.every(u => u.adId.startsWith('ca-app-pub-6411535997477460/') && u.isTesting === false), '本番では3種類とも本番の広告IDを使う'); ok((await p.evaluate(() => __ids)).every(u => u.adId.startsWith('ca-app-pub-3940256099942544/') && u.isTesting), '確認用ではテスト広告だけを使う');
  const w = await launch(URL + 'www/#debug'); await w.tap('#start'); await w.waitForSelector('#hud:not([hidden])'); ok(await w.evaluate(async () => !window.__game && !document.getElementById('install') && !(await navigator.serviceWorker.getRegistration('/www/'))), 'アプリ用のファイルにWeb版だけの物が入っていない');
}
ok(!errors.length, 'エラーなし ' + errors.join(' | '));
await browser.close();
