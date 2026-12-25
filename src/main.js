import { CFG } from './config.js';
import { Match, MIN_HOLD, MAX_HOLD, ballStage } from './sim.js';
import { View } from './view.js';
import { loadAudio, unlock, suspend, setMuted, play } from './audio.js';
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
  $('langSel').value = l;
}
$('langSel').append(...LANGS.map(l => { const o = document.createElement('option'); o.value = l; o.lang = l; o.textContent = text(l).name; return o; }));
$('langSel').onchange = e => setLang(e.target.value, true);
setLang(lang);

// ---- 画面の切りかえ ----
let screen = 'load', match = new Match(), view, muted = store.get('mute') === '1';
function show(s) {
  screen = s; document.body.dataset.screen = s;
  for (const id of ['title', 'how', 'result']) $(id).hidden = id !== s;
  $('hud').hidden = s !== 'play';
}
function drawMute() { $('mute').classList.toggle('off', muted); $('mute').setAttribute('aria-pressed', String(!muted)); setMuted(muted); }
$('mute').onclick = () => { muted = !muted; store.set('mute', muted ? '1' : '0'); drawMute(); unlock(); play('tap'); };
drawMute();

function pips() {
  for (const [id, a] of [['pipsMe', match.player], ['pipsFoe', match.enemy]]) [...$(id).children].forEach((d, i) => d.classList.toggle('on', i < a.hits));
}
function start() {
  unlock(); play('start');
  match = new Match(); acc = 0; endAt = 0; finger = null; keyHold = false;
  view.bits = []; for (const f of [view.me, view.foe]) { f.setSnow(0); f.cheer = 0; f.hitT = 9; }
  $('splat').className = ''; pips(); show('play');
}
$('start').onclick = start; $('again').onclick = start;
$('howBtn').onclick = () => { unlock(); play('tap'); show('how'); $('how').scrollTop = 0; };
$('howBack').onclick = () => { play('tap'); show('title'); };
$('home').onclick = () => { play('tap'); match = new Match(); view.me.cheer = view.foe.cheer = 0; view.me.setSnow(0); view.foe.setSnow(0); show('title'); };

// ---- シェア ----
const shareText = () => t[match.winner === match.player ? 'shareWin' : 'shareLose'].replace('{s}', `${match.player.hits}-${match.enemy.hits}`) + ' #techgym';
$('share').onclick = async () => {
  play('tap');
  const s = shareText();
  if (navigator.share) {
    try { await navigator.share({ text: s, url: PAGE }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  $('toX').href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(s) + '&url=' + encodeURIComponent(PAGE);
  $('shareText').value = s + '\n' + PAGE; $('copy').textContent = t.copy; $('shareBox').hidden = false;
};
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText($('shareText').value); } catch { $('shareText').select(); document.execCommand('copy'); }
  $('copy').textContent = t.copied;
};

// ---- 操作。押し続けて握り、はじいて投げる ----
let finger = null, keyHold = false;
function tryThrow(aim) {
  if (match.pause > 0 || match.winner) return false;
  if (match.player.throwBall(aim)) { store.set('threw', '1'); return true; }
  return false;
}
function flick(f, now) {
  // 直前0.1秒の動きで判断する
  const from = f.pts.find(p => now - p.t < 100) || f.pts[0], last = f.pts.at(-1);
  const dx = last.x - from.x, dy = from.y - last.y, dist = Math.hypot(dx, dy);
  if (dist < 32 || dy < dist * 0.35) return false;
  // まっすぐ上でも、相手の位置へ向けてでも当たるように、ずれの小さいほうを使う
  const [ex, ey] = view.project(0, 1.2, -CFG.field.z);
  const a = Math.atan2(dx, dy), toFoe = Math.atan2(ex - from.x, Math.max(60, from.y - ey));
  const e1 = a, e2 = a - toFoe, err = Math.abs(e1) < Math.abs(e2) ? e1 : e2;
  const over = Math.sign(err) * Math.max(0, Math.abs(err) - 0.26);
  return { aim: Math.max(-2.5, Math.min(2.5, over * 3)) };
}
const stage = $('stage');
stage.addEventListener('pointerdown', e => {
  if (screen !== 'play' || finger || e.button > 0) return;
  e.preventDefault(); unlock();
  try { stage.setPointerCapture(e.pointerId); } catch { /* 古い端末 */ }
  finger = { id: e.pointerId, pts: [{ x: e.clientX, y: e.clientY, t: performance.now() }], done: false };
});
stage.addEventListener('pointermove', e => {
  if (!finger || e.pointerId !== finger.id || finger.done) return;
  const now = performance.now();
  finger.pts.push({ x: e.clientX, y: e.clientY, t: now }); if (finger.pts.length > 24) finger.pts.shift();
  const f = flick(finger, now);
  if (f && match.player.hold >= MIN_HOLD && tryThrow(f.aim)) finger.done = true;
});
const lift = e => { if (finger && e.pointerId === finger.id) finger = null; };
stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift); stage.addEventListener('lostpointercapture', lift);
for (const n of ['contextmenu', 'selectstart', 'dragstart']) stage.addEventListener(n, e => e.preventDefault());
document.addEventListener('touchmove', e => { if (screen === 'play') e.preventDefault(); }, { passive: false });
addEventListener('keydown', e => {
  if (screen !== 'play') return;
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) { keyHold = true; unlock(); } }
  if (e.code === 'ArrowUp') { e.preventDefault(); if (!e.repeat && tryThrow(0)) keyHold = false; }
});
addEventListener('keyup', e => { if (e.code === 'Space') { if (screen === 'play') e.preventDefault(); keyHold = false; } });
const letGo = () => { finger = null; keyHold = false; };
addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => { letGo(); last = 0; if (document.hidden) suspend(); else unlock(); });

// ---- 試合の出来事を、音と見た目にする ----
let endAt = 0, squeakAt = 0;
function handle(ev) {
  const b = ev.ball, mine = ev.who === match.player;
  if (ev.type === 'stage' && mine) play('tick', { rate: 0.85 + ev.stage * 0.25 });
  if (ev.type === 'windup') play('warn');
  if (ev.type === 'throw') play('throw', { rate: 0.8 + b.stage * 0.25, vol: mine ? 1 : 0.7 });
  if (ev.type === 'wall' || ev.type === 'ground') { play('thud', { vol: 0.7 }); view.burst(b.x, Math.max(0.1, b.y), b.z, 12, 1.8); }
  if (ev.type === 'crumble') { play('crumble'); view.burst(b.x, b.y, b.z, 14, 1.2); }
  if (ev.type === 'hit') { play('paff', { rate: 1.1 - b.stage * 0.1 }); view.burst(b.x, b.y, b.z, 70, 3.2, Math.sign(b.vz) * -0.8); }
  if (ev.type === 'score') {
    const f = ev.foe === match.player ? view.me : view.foe;
    f.hitT = 0; f.setSnow(ev.foe === match.player ? match.enemy.hits : match.player.hits);
    if (f === view.me) { view.shake = 1; $('splat').className = 'on'; navigator.vibrate?.(60); }
    else navigator.vibrate?.(20);
    pips();
  }
  if (ev.type === 'ready') $('splat').className = '';
  if (ev.type === 'end') { endAt = match.time + 1.3; (ev.won ? view.me : view.foe).cheer = 1; play(ev.won ? 'win' : 'lose'); }
}
function finish() {
  endAt = 0; letGo();
  const won = match.winner === match.player;
  $('resultHead').textContent = won ? t.win : t.lose; $('result').classList.toggle('won', won);
  $('score').textContent = `${match.player.hits} - ${match.enemy.hits}`;
  $('nThrown').textContent = match.player.throws; $('nHit').textContent = match.player.hits;
  $('shareBox').hidden = true; $('splat').className = ''; show('result');
}
const ring = $('ring'), hint = $('hint');
let ringKey = '';
function drawRing() {
  const p = match.player, on = p.hold > 0.02 && !match.winner, k = on ? `${Math.round(p.hold / MAX_HOLD * 60)}` : '';
  if (k === ringKey) return;
  ringKey = k; ring.classList.toggle('on', on);
  if (on) { ring.style.setProperty('--p', p.hold / MAX_HOLD); ring.dataset.stage = ballStage(p.hold); }
}

// ---- 毎フレーム ----
const STEP = 1 / 60;
let last = 0, acc = 0, clock = 0, idle = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (!last) { last = now; return; }
  const raw = now - last;
  // 試合の外では動きが少ないので、描く回数を減らして電池と熱をおさえる
  if (screen !== 'play' && raw < 60) return;
  last = now;
  const dt = Math.min(raw / 1000, 0.1); clock += dt;
  if (screen === 'play') {
    view.adapt(raw);
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      if (!match.pause && !match.winner) match.player.grip(!!(finger && !finger.done) || keyHold);
      match.step(STEP);
      for (const ev of match.events) handle(ev);
      match.events.length = 0;
    }
    const p = match.player;
    if (p.state === 'grip' && clock > squeakAt) {
      const k = p.hold / MAX_HOLD; squeakAt = clock + 0.24 - k * 0.05;
      play('squeak', { rate: 0.75 + k * 0.95, vol: 0.75 });
      view.burst(0.45, 1.05, CFG.field.z - 0.35, 2, 0.5);
    }
    drawRing();
    hint.dataset.step = store.get('threw') || match.winner ? '' : p.hold >= 0.8 ? 'flick' : 'hold';
    if (endAt && match.time > endAt) finish();
  }
  view.draw(match, clock, dt);
}

(async () => {
  try {
    view = new View($('c'), !isPC);
  } catch (e) { console.error(e); $('loadMsg').textContent = 'WebGL ✕'; return; }
  await loadAudio(p => { $('bar').style.transform = `scaleX(${p * 0.9})`; });
  // 1回描いて、試合中に準備の引っかかりが出ないようにする
  view.burst(0, -5, 0, 2, 0); view.mark.visible = true; view.flying[0].g.visible = true; view.r.compile(view.scene, view.cam);
  view.draw(match, 0, 0.016); view.bits = [];
  addEventListener('resize', () => { view.resize(); });
  $('bar').style.transform = 'scaleX(1)'; $('load').hidden = true;
  show('title'); requestAnimationFrame(frame);
  if (location.hash === '#debug') window.__game = { get match() { return match; }, view };
})();
