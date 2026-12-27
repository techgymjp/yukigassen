import { CFG } from './config.js';
import { Match, seeded, MIN_HOLD, MAX_HOLD, ballStage } from './sim.js';
import { View } from './view.js';
import { Lesson, DONE, RUN, THROW, HIDE } from './lesson.js';
import { makeCard } from './card.js';
import * as Daily from './daily.js';
import { loadAudio, unlock, suspend, setMuted, play, startMusic, mixMusic, blow, tempo, audioState } from './audio.js';
import { Ads } from './ads.js';
import { inApp, onBack, exitApp, shareApp } from './app.js';
import { BUILD } from './build.js';
import { LANGS, RTL, text, detect } from './i18n.js';

const $ = id => document.getElementById(id);
const store = { get: k => { try { return localStorage.getItem('yuki.' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('yuki.' + k, v); } catch { /* 保存できなくても遊べる */ } } };
const PAGE = 'https://techgymjp.github.io/yukigassen/';
const isPC = matchMedia('(hover: hover) and (pointer: fine)').matches;
document.documentElement.classList.toggle('pc', isPC);

// ---- 言語 ----
let lang = detect(store.get('lang')), t = text(lang);
function setLang(l, save) {
  lang = l; t = text(l); if (save) store.set('lang', l);
  const root = document.documentElement; root.lang = l; root.dir = RTL.includes(l) ? 'rtl' : 'ltr';
  document.title = t.title;
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t[e.dataset.t]; });
  document.querySelectorAll('[data-label]').forEach(e => e.setAttribute('aria-label', t[e.dataset.label]));
  $('langSel').value = l; $('policy').href = 'https://techgym.jp/privacy-policy' + (l === 'ja' ? '/' : '-en/');
}
$('langSel').append(...LANGS.map(l => { const o = document.createElement('option'); o.value = l; o.lang = l; o.textContent = text(l).name; return o; }));
$('langSel').onchange = e => setLang(e.target.value, true);
setLang(lang);

// ---- 画面の切りかえ ----
const STAGES = Object.keys(CFG.stages);
const saved = () => Math.min(STAGES.length - 1, Math.max(0, +store.get('stage') || 0));
/** 「今日の雪」の日付。世界中で同じ雪になるよう、日本時間で区切る */
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
let mode = 'ladder', stageNo = saved(), day = '', cleared = false;
let screen = 'load', match = new Match(Math.random, { stage: STAGES[stageNo] }), view, muted = store.get('mute') === '1';
function show(s) {
  screen = s; document.body.dataset.screen = s;
  for (const id of ['title', 'how', 'pause', 'revive', 'result']) $(id).hidden = id !== s;
  $('hud').hidden = s !== 'play' || mode === 'duel'; $('duo').hidden = s !== 'play' || mode !== 'duel';
  if (s !== 'play') { blow(0); tempo(1); }
  if (s !== 'play') mixMusic(s === 'title' || s === 'how' ? 0.75 : 0.6, 0);
  Ads.banner(s !== 'play' && s !== 'revive');   // バナーは試合中には出さない
}
function drawMute() { $('mute').classList.toggle('off', muted); $('mute').setAttribute('aria-pressed', String(!muted)); setMuted(muted); }
$('mute').onclick = () => { muted = !muted; store.set('mute', muted ? '1' : '0'); drawMute(); unlock(); play('tap'); };
drawMute();

/** 全画面の広告をはさんでから進む。Web 版と、広告が用意できていないときは、すぐ進む */
let inAd = false;
function afterAd(go) {
  touchMusic(); if (!Ads.on) return go(); if (inAd) return;
  inAd = true; Ads.inter().finally(() => { inAd = false; touchMusic(); go(); });
}
const touchMusic = () => { unlock(); startMusic(); };
function pips() {
  if (mode === 'duel') return halves.forEach(h => { for (const [e, team] of [[h.mine, h.team], [h.other, -h.team]]) [...e.children].forEach((d, i) => d.classList.toggle('on', i < duel.wins[team])); });
  if (match.stock) for (const [id, team] of [['pipsMe', 1], ['pipsFoe', -1]]) { $(id).querySelector('b').textContent = match.points[team]; const e = $(id).querySelector('.stock'), n = match.stock[team]; e.textContent = n; e.classList.toggle('none', !n); }
  for (const [id, team] of [['pipsMe', 1], ['pipsFoe', -1]]) { const n = match.side(team).length; [...$(id).children].forEach((d, i) => d.classList.toggle('on', i < n)); }
}
// ---- 1対1。画面を2つに分け、それぞれに勝ち数、時間、握りぐあいを出す ----
let duel = { wins: { 1: 0, [-1]: 0 }, round: 0, stage: 'yard' };
const halves = [1, -1].map(team => {
  const e = document.createElement('div'), dots = '<i></i>'.repeat(CFG.duel.wins); e.className = 'half ' + (team > 0 ? 'blue' : 'red');
  e.innerHTML = `<div class="splat"></div><div class="top"><div class="pips" style="background:var(--${team > 0 ? 'blue' : 'red'})">${dots}</div><div class="pips" style="background:var(--${team > 0 ? 'red' : 'blue'})">${dots}</div><div class="clock"></div></div><div class="banner" dir="auto"><b></b><span></span></div><div class="ring"></div>`;
  $('duo').append(e); const [mine, other] = e.querySelectorAll('.pips'), q = s => e.querySelector(s);
  return { team, mine, other, clock: q('.clock'), ring: q('.ring'), banner: q('.banner'), splat: q('.splat') };
});
function banner(e, head, tip) { e.querySelector('b').textContent = head; e.querySelector('span').textContent = tip; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); }
/** 1対1の1本を始める */
function round() {
  duel.round++; match = new Match(Math.random, { stage: duel.stage, mode: 'duel' }); acc = 0; endAt = 0; photoAt = 0; slow = 1; holdAt = clock + 1.1; letGo(); view.reset(); pips();
}
// ---- 最初の練習。1人で遊ぶ種類を初めて選んだときだけ、先にはさむ ----
let lesson = null, lessonNext = 'ladder', readyAt = 0, taughtStep = -1;
const knows = () => store.get('taught') || (store.get('threw') && store.get('ran'));
async function startLesson(next) {
  if (busy) return; busy = true;
  touchMusic(); play('tap'); mode = 'lesson'; lessonNext = next;
  try {
    const m = new Match(Math.random, { stage: 'yard', mode }); await prepare('yard');
    match = m; lesson = new Lesson(m); taughtStep = -1; readyAt = 0; acc = 0; endAt = 0; photoAt = 0; slow = 1; holdAt = clock + 0.3; letGo();
    view.reset(); $('splat').classList.remove('on'); $('banner').classList.remove('go'); $('hud').classList.remove('danger', 'points'); $('hud').classList.add('lesson'); $('teach').hidden = $('skip').hidden = false; show('play');
  } finally { busy = false; }
}
function endLesson() { if (!lesson) return; lesson = null; store.set('taught', '1'); start(lessonNext); }
function drawLesson() {
  const n = lesson.step;
  if (n !== taughtStep) {
    if (n > taughtStep && taughtStep >= 0) play('start', { vol: 0.6 });
    taughtStep = n; $('teachText').textContent = n === DONE ? t.ready : t[(isPC ? 'p' : 't') + ['Hold', 'Throw', 'Run', 'Hide'][n]];
    document.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i < n));
    if (n === DONE) readyAt = clock + CFG.lesson.ready;
  }
  if (readyAt && clock > readyAt) { readyAt = 0; endLesson(); }
}
$('skip').onclick = endLesson;
$('practice').onclick = () => afterAd(() => startLesson('ladder'));
let busy = false;
/** 舞台を組み立てる間は読み込み画面を出す */
async function prepare(stage) {
  if (view.stage === stage) return;
  $('load').hidden = false; $('bar').style.transform = 'scaleX(.35)';
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
  view.setStage(stage); view.draw(match, clock, 0); $('bar').style.transform = 'scaleX(1)'; $('load').hidden = true; last = 0;
}
/** 曲の速さを、舞台に合わせる */
const pace = () => tempo(mode === 'duel' ? 1.05 : { yard: 1, park: 1.05, lot: 0.97, night: 0.93 }[match.stage]);
async function start(m = mode) {
  if (m !== 'duel' && !knows()) return startLesson(m);
  if (busy) return; busy = true; $('hud').classList.remove('lesson'); $('teach').hidden = $('skip').hidden = true;
  touchMusic(); play('tap'); mode = m;
  let rand = Math.random, stage = STAGES[stageNo], level = stageNo;
  if (mode === 'daily') { day = today(); let h = 2166136261; for (const c of day) h = Math.imul(h ^ c.charCodeAt(0), 16777619); rand = seeded(h); for (let i = 0; i < 5; i++) rand(); stage = STAGES[Math.floor(rand() * STAGES.length)]; level = CFG.daily.level; }
  if (mode === 'duel' || mode === 'ninety') { const list = mode === 'duel' ? STAGES : CFG.ninety.stages; stage = list[Math.floor(Math.random() * list.length)]; level = CFG.ninety.level; }
  try {
    const next = new Match(rand, { stage, level, mode });
    await prepare(stage);
    if (mode === 'duel') {
      duel = { wins: { 1: 0, [-1]: 0 }, round: 0, stage }; photo = ''; round(); show('play'); play('start'); pace();
      halves.forEach(h => { h.splat.classList.remove('on'); banner(h.banner, t.duel, t.duelTip); });
      return;
    }
    match = next; acc = 0; endAt = 0; photoAt = 0; photo = ''; slow = 1; holdAt = clock + 1.1; letGo();
    view.reset(); $('splat').classList.remove('on'); $('hud').classList.remove('danger'); $('hud').classList.toggle('points', !!match.stock); pips();
    banner($('banner'), (mode === 'daily' ? `${t.daily}: ` : mode === 'ninety' ? `${t.ninety}: ` : `${stageNo + 1}/${STAGES.length} `) + t[stage], mode === 'ninety' ? t.ninetyTip : t[stage + 'Tip']);
    show('play'); play('start'); pace(); holdDaily();
  } finally { busy = false; }
}
/** 今日の結果。すでに遊んでいればその記録、まだなら null */
function dailyDone() { try { const d = JSON.parse(store.get('daily')); return d?.day === today() ? d : null; } catch { return null; } }
/** これまでの記録。記録を付け始める前に遊んだ分も、その日の結果が残っていれば数える */
function dailyLog() {
  const log = Daily.parse(store.get('days'));
  try { const d = JSON.parse(store.get('daily')); if (d?.day && !(d.day in log.days)) return Daily.add(log, d.day, d.team); } catch { /* 記録なし */ }
  return log;
}
const begin = m => afterAd(() => start(m));
$('start').onclick = () => { stageNo = saved(); begin('ladder'); };
$('again').onclick = () => begin(mode === 'daily' ? 'ladder' : mode);
$('ninety').onclick = () => begin('ninety'); $('duel').onclick = () => begin('duel');
$('daily').onclick = () => { const d = dailyDone(); if (!d) return begin('daily'); touchMusic(); play('tap'); mode = 'daily'; showResult(d); };
$('howBtn').onclick = () => { touchMusic(); play('tap'); show('how'); $('how').scrollTop = 0; };
$('howBack').onclick = () => { play('tap'); afterAd(() => show('title')); };
$('home').onclick = $('quit').onclick = () => { play('tap'); afterAd(() => { mode = 'ladder'; lesson = null; stageNo = saved(); match = new Match(Math.random, { stage: view.stage }); view.reset(); show('title'); }); };

// ---- ポーズ。画面が隠れたときも、試合を止めて待つ ----
function pause() { if (screen !== 'play' || match.over) return; letGo(); $('dailyOnce').hidden = mode !== 'daily'; show('pause'); }
$('pauseBtn').onclick = () => { play('tap'); pause(); };
$('resume').onclick = () => { play('tap'); afterAd(() => { if (screen !== 'pause') return; last = 0; show('play'); pace(); }); };

// ---- 復活（アプリだけ）。勝ち抜きで負けたとき、広告を最後まで見ると同じ試合の続きができる ----
let reviveEnd = 0;
function askRevive() { show('revive'); reviveEnd = performance.now() + CFG.revive.wait * 1000; tickRevive(); }
function tickRevive() {
  if (screen !== 'revive' || !reviveEnd) return;
  const k = (reviveEnd - performance.now()) / CFG.revive.wait / 1000; $('reviveBar').style.transform = `scaleX(${Math.max(0, k)})`;
  if (k <= 0) giveUp(); else requestAnimationFrame(tickRevive);
}
function giveUp() { if (!reviveEnd) return; reviveEnd = 0; settle(); }
$('giveUp').onclick = () => { play('tap'); giveUp(); };
$('reviveAd').onclick = async () => {
  if (!reviveEnd) return; reviveEnd = 0; play('tap');
  if (!await Ads.reward() || !match.revive()) return settle();
  view.revive(match); photo = ''; photoAt = 0; slow = 1; last = 0; holdAt = clock + 0.4; $('splat').classList.remove('on'); pips(); show('play'); pace(); play('start');
};

// ---- アプリだけの物。版の表示、広告の設定、戻るボタン ----
if (inApp) {
  document.documentElement.classList.add('ads'); $('appInfo').hidden = false; $('version').textContent = BUILD.version;
  Ads.started.then(() => { $('adSet').hidden = !Ads.privacy; }); $('adSet').onclick = () => Ads.settings();
  onBack(() => {
    if (inAd || busy) return;
    if (screen === 'play') pause(); else if (screen === 'pause') $('resume').click(); else if (screen === 'how') $('howBack').click(); else if (screen === 'revive') giveUp(); else exitApp();
  });
}

// @web-only-begin
// ---- ホーム画面への追加。案内は遊び方ページだけに出す ----
let askInstall = null;
const isApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isApple = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (isApple && !isApp) $('install').hidden = false;   // iPhone と iPad は自分で追加してもらうので、やり方を出す
addEventListener('beforeinstallprompt', e => { e.preventDefault(); askInstall = e; $('install').hidden = false; });
addEventListener('appinstalled', () => { askInstall = null; $('install').hidden = true; });
$('install').onclick = async () => {
  play('tap');
  if (!askInstall) { $('installTip').hidden = false; $('installTip').scrollIntoView({ block: 'nearest' }); return; }
  const ask = askInstall; askInstall = null; $('install').hidden = true; await ask.prompt();
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn(e));
// @web-only-end

// ---- シェア ----
const shareText = () => result.mode === 'duel' ? `${t.duel}: ${result.team ? t[result.team > 0 ? 'blueWin' : 'redWin'] : t.draw} ${result.score} (${t[result.stage]}) #techgym` : (result.mode === 'ninety' ? `${t.ninety}\n` : '') + (result.day ? `${t.daily} ${result.day}${result.streak > 1 ? ` (${t.streak} ${result.streak})` : ''}\n` : '') + t[['shareLose', 'shareDraw', 'shareWin'][result.team + 1]].replace('{s}', result.score) + ` (${t[result.stage]}${result.revived ? ' · ' + t.revived : ''})` + ' #techgym';
$('share').onclick = async () => {
  play('tap');
  const s = shareText();
  if (inApp && await shareApp(s + '\n' + PAGE, card)) return;
  // 写真を送れる端末では、写真も一緒に送る。url は写真と並べると捨てるアプリがあるので、文に入れる
  if (card && navigator.canShare?.({ files: [card] })) {
    try { await navigator.share({ files: [card], text: s + '\n' + PAGE }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  if (navigator.share) {
    try { await navigator.share({ text: s, url: PAGE }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  $('toX').href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(s) + '&url=' + encodeURIComponent(PAGE);
  $('shareText').value = s + '\n' + PAGE; $('copy').textContent = t.copy; $('savePhoto').hidden = !card; if (card) $('savePhoto').href = cardUrl; $('shareBox').hidden = false; $('shareBox').scrollIntoView({ block: 'nearest' });
};
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText($('shareText').value); } catch { $('shareText').select(); document.execCommand('copy'); }
  $('copy').textContent = t.copied;
};

// ---- 操作。さっとはじくと走る。握ってからはじくと投げる ----
// pads[0] = 自分（青）、pads[1] = 1対1の向かいの人（赤）
const pads = [{ finger: null, key: false, eye: 0 }, { finger: null, key: false, eye: 1 }];
const manOf = pad => pad.eye ? match.rival : match.me;
const flipped = pad => pad.eye === 1 && !isPC;   // 画面の上の人は逆さから見ている
const angle = (a, b) => { const d = Math.abs(a - b) % 6.2832; return d > Math.PI ? 6.2832 - d : d; };
/** 直前0.1秒の動きから、はじいた向き（その人にとっての上が0）を出す。はじいていなければ null */
function flick(pad, now) {
  const f = pad.finger, from = f.pts.find(p => now - p.t < 100) || f.pts[0], last = f.pts.at(-1), k = flipped(pad) ? -1 : 1, dx = (last.x - from.x) * k, dy = (from.y - last.y) * k;
  return Math.hypot(dx, dy) < 32 ? null : Math.atan2(dx, dy);
}
const toward = (pad, x, y, z) => { const me = manOf(pad), [ax, ay] = view.project(me.x, 0.9, me.z, pad.eye), [bx, by] = view.project(x, y, z, pad.eye); return Math.atan2(bx - ax, ay - by); };
function runTo(pad, dir) {
  const me = manOf(pad), best = match.options(me).map(o => { const behind = (o.z - me.z) * me.team > 1; return { o, e: angle(dir, behind ? Math.PI : toward(pad, o.x, 0.4, o.z)), d: o.d }; })
    .filter(c => c.e < 1).map(c => ({ ...c, cost: c.e + c.d * 0.05 - (c.o.to === 'flag' ? 0.45 : 0) })).sort((p, q) => p.cost - q.cost)[0];
  if (best && match.run(me, best.o)) { store.set('ran', '1'); return true; }
  return false;
}
function throwTo(pad, dir, keys) {
  // 相手が1人のときと、向きを細かく選べないキーボードでは、前へ投げれば必ず相手をねらう
  const me = manOf(pad), wide = keys || match.foes(me).length === 1 ? Infinity : 0.55;
  // はじいた向きにいちばん近い相手をねらう。立っている相手を少し優先
  const foe = match.foes(me).map(f => ({ f, e: angle(dir, toward(pad, f.x, 1.2, f.z)) })).map(c => ({ ...c, cost: c.e - (c.f.exposed ? 0.22 : 0) })).sort((p, q) => p.cost - q.cost)[0];
  let at = foe?.f;
  if (!foe || foe.e > wide) { const a = Math.max(-1.2, Math.min(1.2, dir)); at = { x: me.x + Math.sin(a) * 9 * me.team, z: me.z - Math.cos(a) * 9 * me.team }; }
  if (match.throwAt(me, at)) { store.set('threw', '1'); return true; }
  return false;
}
const stage = $('stage');
stage.addEventListener('pointerdown', e => {
  const pad = pads[mode === 'duel' && (isPC ? e.clientX < innerWidth / 2 : e.clientY < innerHeight / 2) ? 1 : 0];
  if (screen !== 'play' || pad.finger || e.button > 0) return;
  e.preventDefault(); unlock();
  try { stage.setPointerCapture(e.pointerId); } catch { /* 古い端末 */ }
  pad.finger = { id: e.pointerId, pts: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }], at: e.timeStamp, done: false };
});
const padOf = e => pads.find(p => p.finger?.id === e.pointerId);
stage.addEventListener('pointermove', e => {
  const pad = padOf(e), f = pad?.finger;
  if (!f || f.done) return;
  const now = e.timeStamp;   // 描画が遅れても、指が動いた本当の時刻で判断する
  f.pts.push({ x: e.clientX, y: e.clientY, t: now }); if (f.pts.length > 24) f.pts.shift();
  const dir = flick(pad, now);
  if (dir === null) return;
  // 練習で投げ方を試している間は、走らせない
  const quick = !(lesson && lesson.step <= THROW) && (now - f.at < 240 || manOf(pad).hold < MIN_HOLD);
  if (quick ? runTo(pad, dir) : Math.abs(dir) < 1.3 && throwTo(pad, dir)) f.done = true;
});
const lift = e => { const pad = padOf(e); if (pad) pad.finger = null; };
stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift); stage.addEventListener('lostpointercapture', lift);
for (const n of ['contextmenu', 'selectstart', 'dragstart']) stage.addEventListener(n, e => e.preventDefault());
document.addEventListener('touchmove', e => { if (screen === 'play') e.preventDefault(); }, { passive: false });
const UP = 0, RIGHT = Math.PI / 2, DOWN = Math.PI, LEFT = -Math.PI / 2;
const ARROWS = { ArrowUp: UP, ArrowRight: RIGHT, ArrowDown: DOWN, ArrowLeft: LEFT }, WASD = { KeyW: UP, KeyD: RIGHT, KeyS: DOWN, KeyA: LEFT };
/** 押したキーが、だれの、どの操作か。1対1では左の赤が WASD とスペース、右の青が矢印と Enter */
function keyOf(code) {
  const two = mode === 'duel';
  if (code === 'Space') return { pad: pads[two ? 1 : 0], grip: true };
  if (two && (code === 'Enter' || code === 'NumpadEnter')) return { pad: pads[0], grip: true };
  if (code in ARROWS) return { pad: pads[0], dir: ARROWS[code] };
  if (two && code in WASD) return { pad: pads[1], dir: WASD[code] };
  return null;
}
addEventListener('keydown', e => {
  if (e.code === 'Escape' && !e.repeat) { if (screen === 'play') pause(); else if (screen === 'pause') $('resume').click(); return; }
  const k = screen === 'play' && keyOf(e.code); if (!k) return;
  e.preventDefault(); if (e.repeat) return;
  if (k.grip) { k.pad.key = true; unlock(); } else if (!k.pad.key) { if (!(lesson && lesson.step <= THROW)) runTo(k.pad, k.dir); } else if (k.dir === UP && throwTo(k.pad, 0, true)) k.pad.key = false;
});
addEventListener('keyup', e => { const k = keyOf(e.code); if (k?.grip) { if (screen === 'play') e.preventDefault(); k.pad.key = false; } });
const letGo = () => pads.forEach(p => { p.finger = null; p.key = false; });
addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => { letGo(); last = 0; if (document.hidden) { pause(); suspend(); } else if (!inAd) unlock(); });

// ---- 試合の出来事を、音と見た目にする ----
let endAt = 0, squeakAt = 0, stepAt = 0, tickAt = 0, photoAt = 0, photo = '', slow = 1;
const near = p => Math.max(0.25, 1 - Math.abs(p.z - match.me.z) / 16);
function handle(ev) {
  const b = ev.ball, mine = !!ev.who?.human && (ev.who === match.me || ev.who === match.rival);
  if (ev.type === 'stage' && mine) play('tick', { rate: 0.85 + ev.stage * 0.25 });
  if (ev.type === 'windup' && (ev.who.team < 0 || match.rival)) play('warn', { vol: ev.who.target === match.me ? 1 : 0.35 });
  if (ev.type === 'out' || (ev.type === 'throw' && mine)) holdDaily();
  if (ev.type === 'throw') play('throw', { rate: 0.8 + b.stage * 0.25, vol: mine ? 1 : 0.5 * near(ev.who) + 0.15 });
  if (ev.type === 'wall' || ev.type === 'ground') { play('thud', { vol: 0.7 * near(b) }); view.burst(b.x, Math.max(0.1, b.y), b.z, 12, 1.6); }
  if (ev.type === 'ground') view.print(1, b.x, b.z);
  if (ev.type === 'crack') { play('crack', { vol: Math.max(0.5, near(b)) }); view.setWall(ev.wall, ev.rows); view.burst(b.x, b.y, b.z, 60, 2.2); }
  if (ev.type === 'crumble') { play('crumble', { vol: near(b) }); view.burst(b.x, b.y, b.z, 14, 1.1); }
  if (ev.type === 'hit') { play('paff', { rate: 1.1 - b.stage * 0.1, vol: Math.max(0.6, near(b)) }); view.burst(b.x, b.y, b.z, 70, 2.8, Math.sign(b.vz) * -0.8); }
  if (ev.type === 'out') { const f = view.man(match, ev.who); f.hitT = 0; f.setSnow(3); pips(); if (ev.by === match.me && !match.rival) navigator.vibrate?.(20); if (match.stock) f.setSnow(3); }
  if (ev.type === 'stage' && match.stock) pips();
  if (ev.type === 'out' && match.rival) { const h = halves.find(h => h.team === ev.who.team); h.splat.classList.add('on'); setTimeout(() => h.splat.classList.remove('on'), 500); navigator.vibrate?.(60); }
  if (!match.rival && (ev.type === 'switch' || (ev.type === 'out' && (match.stock || lesson) && ev.who === match.me) || (ev.type === 'end' && ev.kind === 'out' && ev.team < 0))) { view.shake = 1; navigator.vibrate?.(60); $('splat').classList.add('on'); setTimeout(() => { $('splat').classList.remove('on'); }, 500); letGo(); }
  if (ev.type === 'run' && ev.flag) { play(ev.who.team > 0 && !match.rival ? 'flag' : 'alarm'); $('hud').classList.toggle('danger', ev.who.team < 0); }
  if (ev.type === 'dive') { view.burst(ev.who.x, 0.2, ev.who.z, 30, 1.8); slow = 0.4; }
  if (ev.type === 'end') {
    endAt = clock + 2; $('hud').classList.remove('danger');
    if (match.rival) {
      if (ev.team) duel.wins[ev.team]++;
      duel.done = Math.max(duel.wins[1], duel.wins[-1]) >= CFG.duel.wins || duel.round >= CFG.duel.rounds; pips();
      halves.forEach(h => banner(h.banner, ev.team ? (ev.team === h.team ? t.win : t.lose) : t.draw, { flag: t.flag, ahead: ev.team ? t.ahead : t.timeUp }[ev.kind] || ''));
    }
    const win = ev.team > 0 || (match.rival && ev.team); play(ev.team ? (win ? 'win' : 'lose') : 'start');
    // 写真に写す人。旗取りなら飛びこんだ人、全員退場なら最後に雪まみれになった人
    subject = ev.who || match.side(ev.team || 1)[0] || match.me; if (!match.rival || duel.done) photoAt = clock + (ev.kind === 'flag' ? 0.02 : 0.35);
    match.actors.forEach((a, i) => { if (ev.team && a.team === ev.team && a.alive && a.state !== 'dive') view.men[a.no].cheer = 1 + i; });
    if (ev.kind === 'flag') view.burst(ev.who.x, 0.25, ev.who.z + Math.sign(ev.who.vz) * 0.7, 60, 2.2);
  }
}
let subject = null;
let result = null, card = null, cardUrl = '';
/** シェアを押したらすぐ送れるよう、結果を出したときに画像を作っておく */
async function prepareCard() {
  if (cardUrl) URL.revokeObjectURL(cardUrl); card = null; cardUrl = ''; if (!photo) return;
  const mine = result;
  try { const f = await makeCard({ photo, title: t.title, head: $('resultHead').textContent, score: mine.score, where: $('where').textContent, team: mine.team, rtl: RTL.includes(lang) }); if (result === mine) { card = f; cardUrl = URL.createObjectURL(f); } } catch (e) { console.error(e); }
}
function finish() {
  endAt = 0; letGo();
  if (match.canRevive && Ads.canReward) return askRevive();
  settle();
}
/** 今日の雪の結果を残す。前の日の結果を数えてから書きかえる */
function saveDaily(rec) { store.set('days', JSON.stringify(Daily.add(dailyLog(), day, rec.team))); store.set('daily', JSON.stringify(rec)); }
/** 今の試合の記録。決着の前は「途中で終了」の負けになる */
function record() {
  const { team, kind } = match.over || { team: -1, kind: 'quit' };
  return { mode, team, kind, stage: match.stage, score: match.stock ? `${match.points[1]}-${match.points[-1]}` : `${match.side(1).length}-${match.side(-1).length}`, thrown: match.stats.throws, hit: match.stats.hits, day: mode === 'daily' ? day : '', revived: match.revived };
}
/** 今日の雪は1日1回。途中でやめてもやり直せないよう、始めたときから仮の結果を残しておく */
const holdDaily = () => { if (mode === 'daily' && !match.over) saveDaily(record()); };
/** 勝ち負けを記録して、結果の画面へ */
function settle() {
  if (mode === 'duel') {
    if (!duel.done) { round(); play('start'); return; }
    const w = duel.wins; cleared = false; return showResult({ mode, team: Math.sign(w[1] - w[-1]), kind: match.over.kind, stage: match.stage, score: `${w[1]}-${w[-1]}`, thrown: 0, hit: 0 });
  }
  const rec = record(), won = rec.team > 0;
  cleared = false;
  if (mode === 'daily') saveDaily(rec);
  else if (mode === 'ladder' && won) { cleared = stageNo === STAGES.length - 1; stageNo = cleared ? 0 : stageNo + 1; store.set('stage', stageNo); }
  showResult(rec);
}
function showResult(rec) {
  result = rec; const { team } = rec, daily = !!rec.day, two = rec.mode === 'duel', ladder = !daily && !two && rec.mode !== 'ninety';
  $('resultHead').textContent = two && team ? t[team > 0 ? 'blueWin' : 'redWin'] : team > 0 ? t.win : team < 0 ? t.lose : t.draw; $('counts').hidden = two; $('result').classList.toggle('won', team > 0);
  $('kind').textContent = !daily && cleared ? t.cleared : { flag: t.flag, out: t.allOut, time: t.timeUp, balls: t.ballsOut, ahead: t.ahead, quit: t.stopped }[rec.kind]; $('kind').hidden = two;
  $('where').textContent = (daily ? `${t.daily} ${rec.day.slice(5).replace('-', '/')} · ` : two ? `${t.duel} · ` : rec.mode === 'ninety' ? `${t.ninety} · ` : '') + t[rec.stage] + (rec.revived ? ` · ${t.revived}` : '');
  $('score').textContent = rec.score.replace('-', ' - ');
  $('nThrown').textContent = rec.thrown; $('nHit').textContent = rec.hit;
  if (!match.over) photo = ''; $('photo').hidden = !photo; if (photo) $('photo').src = photo;
  $('again').hidden = daily; $('again').textContent = ladder && team > 0 && !cleared ? t.next : t.again; $('tomorrow').hidden = $('log').hidden = !daily;
  if (daily) {
    const log = dailyLog(), now = Daily.streak(log.days, rec.day); rec.streak = now;
    $('week').replaceChildren(...Daily.week(log.days, rec.day).map(d => { const e = document.createElement('i'); e.textContent = +d.day.slice(8); if (d.team !== null) e.dataset.team = d.team; return e; }));
    $('streakNow').textContent = now; $('streakBest').textContent = Math.max(log.best, now);
  }
  $('shareBox').hidden = true; $('splat').classList.remove('on'); show('result'); prepareCard();
}
const ring = $('ring'), hint = $('hint');
let ringKey = '', clockKey = -1;
function drawDuo() {
  const s = Math.ceil(match.left);
  halves.forEach(h => {
    const p = h.team > 0 ? match.me : match.rival, on = p.hold > 0.02 && !match.over; h.ring.classList.toggle('on', on);
    if (on) { h.ring.style.setProperty('--p', p.hold / MAX_HOLD); h.ring.dataset.stage = ballStage(p.hold); }
    if (h.shown !== s) { h.shown = s; h.clock.textContent = s; h.clock.classList.toggle('hurry', s <= 10); }
  });
}
function drawHud() {
  if (match.rival) return drawDuo();
  // 90個勝負では、玉の固さの代わりに、ねらいの定まりぐあいを出す
  const p = match.me, on = p.hold > 0.02 && !match.over, full = match.stock ? Math.max(0.05, p.aim) : p.hold / MAX_HOLD, k = on ? `${Math.round(full * 60)}` : '';
  if (k !== ringKey) { ringKey = k; ring.classList.toggle('on', on); if (on) { ring.style.setProperty('--p', full); ring.dataset.stage = match.stock ? (p.aim === 1 ? 2 : 1) : ballStage(p.hold); } }
  const s = Math.ceil(match.left);
  if (s !== clockKey) { clockKey = s; $('time').textContent = s; $('time').classList.toggle('hurry', s <= 10); }
}

// ---- 毎フレーム ----
const STEP = 1 / 60;
let last = 0, acc = 0, clock = 0, holdAt = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (!last) { last = now; return; }
  const raw = now - last;
  // 試合の外では動きが少ないので、描く回数を減らして電池と熱をおさえる
  if (screen !== 'play' && raw < 60) return;
  last = now;
  const still = screen === 'pause' || screen === 'revive', dt = still ? 0 : Math.min(raw / 1000, 0.1); clock += dt;   // 止めている間は、試合の時計も景色も進めない
  if (screen === 'play') {
    view.adapt(raw);
    if (match.over && clock > endAt - 1) slow = 1;
    if (clock > holdAt) acc += dt * slow;      // 舞台の名前が出ている間は始めない
    while (acc >= STEP) {
      acc -= STEP;
      if (!match.over) for (const pad of pads) manOf(pad)?.grip(!!(pad.finger && !pad.finger.done) || pad.key);
      match.step(STEP);
      for (const ev of match.events) handle(ev);
      if (lesson) { lesson.update(match.events); if (lesson.back) { lesson.back = false; view.man(match, lesson.foe).setSnow(0); } }
      match.events.length = 0;
    }
    const p = match.me;
    for (const q of match.rival ? [p, match.rival] : [p]) {
      if (q.state === 'grip' && clock > squeakAt && !match.stock) {
        const k = q.hold / MAX_HOLD; squeakAt = clock + 0.24 - k * 0.05;
        play('squeak', { rate: 0.75 + k * 0.95, vol: 0.75 });
        view.burst(q.x + 0.36 * q.team, 1.15, q.z - 0.33 * q.team, 2, 0.5);
      }
      if (q.state === 'run' && clock > stepAt) { stepAt = clock + 0.3; play('steps', { rate: 0.95 + Math.random() * 0.1 }); }
    }
    if (!match.over && match.left < 10 && clock > tickAt) { tickAt = clock + 1; play('tick', { rate: 0.7, vol: 0.7 }); }
    if (!match.over && !match.actors.some(a => a.team < 0 && a.goal?.to === 'flag' && (a.state === 'run' || a.state === 'dive'))) $('hud').classList.remove('danger');
    drawHud(); if (lesson) drawLesson();
    blow(match.env.wind ? 0.25 + Math.abs(match.wind) / match.env.wind * 0.75 : 0);
    // 曲は、敵陣へ入る、人数が減る、残り時間が少ない、のどれかで熱くなる
    const heat = Math.min(1, (p.z < 0 ? 0.5 : 0) + (!match.stock && match.side(1).length + match.side(-1).length < 5 ? 0.35 : 0) + (match.left < 20 ? 0.5 : 0) + (p.goal?.to === 'flag' ? 0.5 : 0));
    mixMusic(match.over ? 0.35 : 0.8, match.over ? 0 : heat);
    const guide = lesson && { [THROW]: 'flick', [RUN]: 'run', [HIDE]: lesson.foe.state === 'windup' || p.state === 'grip' ? '' : 'hold', [DONE]: '' }[lesson.step];
    if (lesson) hint.dataset.step = isPC ? '' : guide ?? 'hold';
    else hint.dataset.step = match.over || match.rival || p.state === 'run' ? '' : !store.get('threw') ? ((match.stock ? p.aim > 0.6 : p.hold >= 0.8) ? 'flick' : 'hold') : !store.get('ran') ? 'run' : '';
    if (endAt && clock > endAt) return finish();
  }
  if (photoAt && clock >= photoAt) { photoAt = 0; try { photo = view.snap(subject); } catch (e) { console.error(e); } }
  view.draw(match, clock, dt * (screen === 'play' ? slow : 1), { play: screen === 'play' || still, goals: screen === 'play' && !(lesson && lesson.step !== RUN), duel: screen === 'play' && mode === 'duel', beside: isPC });
}

(async () => {
  $('bar').style.transform = 'scaleX(.05)';
  await new Promise(r => requestAnimationFrame(() => setTimeout(r)));
  try {
    view = new View($('c'), !isPC); view.setStage(STAGES[stageNo]);
  } catch (e) { console.error(e); $('loadMsg').textContent = 'WebGL ✕'; return; }
  await loadAudio(p => { $('bar').style.transform = `scaleX(${0.1 + p * 0.85})`; });
  // 1回描いて、試合中に準備の引っかかりが出ないようにする
  view.burst(0, -5, 0, 2, 0); view.mark.visible = view.you.visible = view.goals[0].visible = view.flying[0].g.visible = true; view.r.compile(view.scene, view.cam);
  view.draw(match, 0, 0.016); view.bits = [];
  addEventListener('resize', () => { view.resize(); });
  $('bar').style.transform = 'scaleX(1)'; $('load').hidden = true;
  show('title'); requestAnimationFrame(frame);
  /* @web-only */ if (location.hash === '#debug') window.__game = { start, get lesson() { return lesson; }, get card() { return card; }, get duel() { return duel; }, get mode() { return mode; }, get stageNo() { return stageNo; }, set stageNo(n) { stageNo = n; }, get match() { return match; }, view, audioState, store };
})();
