import { CFG } from './config.js';
import { Match, seeded, MIN_HOLD, MAX_HOLD, ballStage } from './sim.js';
import { View } from './view.js';
import { loadAudio, unlock, suspend, setMuted, play, startMusic, mixMusic, blow, tempo, audioState } from './audio.js';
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
const STAGES = Object.keys(CFG.stages);
const saved = () => Math.min(STAGES.length - 1, Math.max(0, +store.get('stage') || 0));
/** 「今日の雪」の日付。世界中で同じ雪になるよう、日本時間で区切る */
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
let mode = 'ladder', stageNo = saved(), day = '', cleared = false;
let screen = 'load', match = new Match(Math.random, { stage: STAGES[stageNo] }), view, muted = store.get('mute') === '1';
function show(s) {
  screen = s; document.body.dataset.screen = s;
  for (const id of ['title', 'how', 'result']) $(id).hidden = id !== s;
  $('hud').hidden = s !== 'play';
  if (s !== 'play') { blow(0); tempo(1); }
  if (s !== 'play') mixMusic(s === 'title' || s === 'how' ? 0.75 : 0.6, 0);
}
function drawMute() { $('mute').classList.toggle('off', muted); $('mute').setAttribute('aria-pressed', String(!muted)); setMuted(muted); }
$('mute').onclick = () => { muted = !muted; store.set('mute', muted ? '1' : '0'); drawMute(); unlock(); play('tap'); };
drawMute();

const touchMusic = () => { unlock(); startMusic(); };
function pips() {
  for (const [id, team] of [['pipsMe', 1], ['pipsFoe', -1]]) { const n = match.side(team).length; [...$(id).children].forEach((d, i) => d.classList.toggle('on', i < n)); }
}
let busy = false;
/** 舞台を組み立てる間は読み込み画面を出す */
async function prepare(stage) {
  if (view.stage === stage) return;
  $('load').hidden = false; $('bar').style.transform = 'scaleX(.35)';
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
  view.setStage(stage); view.draw(match, clock, 0); $('bar').style.transform = 'scaleX(1)'; $('load').hidden = true; last = 0;
}
async function start(m = mode) {
  if (busy) return; busy = true;
  touchMusic(); play('tap'); mode = m;
  let rand = Math.random, stage = STAGES[stageNo], level = stageNo;
  if (mode === 'daily') { day = today(); let h = 2166136261; for (const c of day) h = Math.imul(h ^ c.charCodeAt(0), 16777619); rand = seeded(h); for (let i = 0; i < 5; i++) rand(); stage = STAGES[Math.floor(rand() * STAGES.length)]; level = CFG.daily.level; }
  try {
    const next = new Match(rand, { stage, level });
    await prepare(stage);
    match = next; acc = 0; endAt = 0; photoAt = 0; photo = ''; slow = 1; holdAt = clock + 1.1; letGo();
    view.reset(); $('splat').className = ''; $('hud').classList.remove('danger'); pips();
    $('bannerName').textContent = (mode === 'daily' ? `${t.daily}: ` : `${stageNo + 1}/${STAGES.length} `) + t[stage]; $('bannerTip').textContent = t[stage + 'Tip'];
    const b = $('banner'); b.classList.remove('go'); void b.offsetWidth; b.classList.add('go');
    show('play'); play('start'); tempo({ yard: 1, park: 1.05, lot: 0.97, night: 0.93 }[stage]);
  } finally { busy = false; }
}
/** 今日の結果。すでに遊んでいればその記録、まだなら null */
function dailyDone() { try { const d = JSON.parse(store.get('daily')); return d?.day === today() ? d : null; } catch { return null; } }
$('start').onclick = () => { stageNo = saved(); start('ladder'); };
$('again').onclick = () => start('ladder');
$('daily').onclick = () => { const d = dailyDone(); if (!d) return start('daily'); touchMusic(); play('tap'); mode = 'daily'; showResult(d); };
$('howBtn').onclick = () => { touchMusic(); play('tap'); show('how'); $('how').scrollTop = 0; };
$('howBack').onclick = () => { play('tap'); show('title'); };
$('home').onclick = () => { play('tap'); stageNo = saved(); match = new Match(Math.random, { stage: view.stage }); view.reset(); show('title'); };

// ---- シェア ----
const shareText = () => (result.day ? `${t.daily} ${result.day}\n` : '') + t[['shareLose', 'shareDraw', 'shareWin'][result.team + 1]].replace('{s}', result.score) + ` (${t[result.stage]})` + ' #techgym';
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

// ---- 操作。さっとはじくと走る。握ってからはじくと投げる ----
let finger = null, keyHold = false;
const angle = (a, b) => { const d = Math.abs(a - b) % 6.2832; return d > Math.PI ? 6.2832 - d : d; };
/** 直前0.1秒の動きから、はじいた向き（画面上、上が0）を出す。はじいていなければ null */
function flick(f, now) {
  const from = f.pts.find(p => now - p.t < 100) || f.pts[0], last = f.pts.at(-1), dx = last.x - from.x, dy = from.y - last.y;
  return Math.hypot(dx, dy) < 32 ? null : Math.atan2(dx, dy);
}
const toward = (x, y, z) => { const me = match.me, [ax, ay] = view.project(me.x, 0.9, me.z), [bx, by] = view.project(x, y, z); return Math.atan2(bx - ax, ay - by); };
function runTo(dir) {
  const best = match.options(match.me).map(o => { const behind = o.z > match.me.z + 1; return { o, e: angle(dir, behind ? Math.PI : toward(o.x, 0.4, o.z)), d: o.d }; })
    .filter(c => c.e < 1).map(c => ({ ...c, cost: c.e + c.d * 0.05 - (c.o.to === 'flag' ? 0.45 : 0) })).sort((p, q) => p.cost - q.cost)[0];
  if (best && match.run(match.me, best.o)) { store.set('ran', '1'); return true; }
  return false;
}
function throwTo(dir) {
  const me = match.me;
  // はじいた向きにいちばん近い相手をねらう。立っている相手を少し優先
  const foe = match.foes(me).map(f => ({ f, e: angle(dir, toward(f.x, 1.2, f.z)) })).map(c => ({ ...c, cost: c.e - (c.f.exposed ? 0.22 : 0) })).sort((p, q) => p.cost - q.cost)[0];
  let at = foe?.f;
  if (!foe || foe.e > 0.55) { const a = Math.max(-1.2, Math.min(1.2, dir)); at = { x: me.x + Math.sin(a) * 9, z: me.z - Math.cos(a) * 9 }; }
  if (match.throwAt(me, at)) { store.set('threw', '1'); return true; }
  return false;
}
const stage = $('stage');
stage.addEventListener('pointerdown', e => {
  if (screen !== 'play' || finger || e.button > 0) return;
  e.preventDefault(); unlock();
  try { stage.setPointerCapture(e.pointerId); } catch { /* 古い端末 */ }
  finger = { id: e.pointerId, pts: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }], at: e.timeStamp, done: false };
});
stage.addEventListener('pointermove', e => {
  if (!finger || e.pointerId !== finger.id || finger.done) return;
  const now = e.timeStamp;   // 描画が遅れても、指が動いた本当の時刻で判断する
  finger.pts.push({ x: e.clientX, y: e.clientY, t: now }); if (finger.pts.length > 24) finger.pts.shift();
  const dir = flick(finger, now);
  if (dir === null) return;
  const quick = now - finger.at < 240 || match.me.hold < MIN_HOLD;
  if (quick ? runTo(dir) : Math.abs(dir) < 1.3 && throwTo(dir)) finger.done = true;
});
const lift = e => { if (finger && e.pointerId === finger.id) finger = null; };
stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift); stage.addEventListener('lostpointercapture', lift);
for (const n of ['contextmenu', 'selectstart', 'dragstart']) stage.addEventListener(n, e => e.preventDefault());
document.addEventListener('touchmove', e => { if (screen === 'play') e.preventDefault(); }, { passive: false });
addEventListener('keydown', e => {
  if (screen !== 'play') return;
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) { keyHold = true; unlock(); } }
  const dir = { ArrowUp: 0, ArrowRight: Math.PI / 2, ArrowDown: Math.PI, ArrowLeft: -Math.PI / 2 }[e.code];
  if (dir === undefined) return;
  e.preventDefault(); if (e.repeat) return;
  if (!keyHold) runTo(dir); else if (dir === 0 && throwTo(0)) keyHold = false;
});
addEventListener('keyup', e => { if (e.code === 'Space') { if (screen === 'play') e.preventDefault(); keyHold = false; } });
const letGo = () => { finger = null; keyHold = false; };
addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => { letGo(); last = 0; if (document.hidden) suspend(); else unlock(); });

// ---- 試合の出来事を、音と見た目にする ----
let endAt = 0, squeakAt = 0, stepAt = 0, tickAt = 0, photoAt = 0, photo = '', slow = 1;
const near = p => Math.max(0.25, 1 - Math.abs(p.z - match.me.z) / 16);
function handle(ev) {
  const b = ev.ball, mine = ev.who === match.me;
  if (ev.type === 'stage' && mine) play('tick', { rate: 0.85 + ev.stage * 0.25 });
  if (ev.type === 'windup' && ev.who.team < 0) play('warn', { vol: ev.who.target === match.me ? 1 : 0.35 });
  if (ev.type === 'throw') play('throw', { rate: 0.8 + b.stage * 0.25, vol: mine ? 1 : 0.5 * near(ev.who) + 0.15 });
  if (ev.type === 'wall' || ev.type === 'ground') { play('thud', { vol: 0.7 * near(b) }); view.burst(b.x, Math.max(0.1, b.y), b.z, 12, 1.6); }
  if (ev.type === 'ground') view.print(1, b.x, b.z);
  if (ev.type === 'crack') { play('crack', { vol: Math.max(0.5, near(b)) }); view.setWall(ev.wall, ev.rows); view.burst(b.x, b.y, b.z, 60, 2.2); }
  if (ev.type === 'crumble') { play('crumble', { vol: near(b) }); view.burst(b.x, b.y, b.z, 14, 1.1); }
  if (ev.type === 'hit') { play('paff', { rate: 1.1 - b.stage * 0.1, vol: Math.max(0.6, near(b)) }); view.burst(b.x, b.y, b.z, 70, 2.8, Math.sign(b.vz) * -0.8); }
  if (ev.type === 'out') { const f = view.man(match, ev.who); f.hitT = 0; f.setSnow(3); pips(); if (ev.by === match.me) navigator.vibrate?.(20); }
  if (ev.type === 'switch' || (ev.type === 'end' && ev.kind === 'out' && ev.team < 0)) { view.shake = 1; navigator.vibrate?.(60); $('splat').className = 'on'; setTimeout(() => { $('splat').className = ''; }, 500); letGo(); }
  if (ev.type === 'run' && ev.flag) { play(ev.who.team > 0 ? 'flag' : 'alarm'); $('hud').classList.toggle('danger', ev.who.team < 0); }
  if (ev.type === 'dive') { view.burst(ev.who.x, 0.2, ev.who.z, 30, 1.8); slow = 0.4; }
  if (ev.type === 'end') {
    endAt = clock + 2; $('hud').classList.remove('danger');
    const win = ev.team > 0; play(ev.team ? (win ? 'win' : 'lose') : 'start');
    // 写真に写す人。旗取りなら飛びこんだ人、全員退場なら最後に雪まみれになった人
    subject = ev.who || match.side(ev.team || 1)[0]; photoAt = clock + (ev.kind === 'flag' ? 0.02 : 0.35);
    match.actors.forEach((a, i) => { if (ev.team && a.team === ev.team && a.state !== 'dive') view.men[i].cheer = 1 + i; });
    if (ev.kind === 'flag') view.burst(ev.who.x, 0.25, ev.who.z + Math.sign(ev.who.vz) * 0.7, 60, 2.2);
  }
}
let subject = null;
let result = null;
function finish() {
  endAt = 0; letGo();
  const { team, kind } = match.over, won = team > 0;
  const rec = { team, kind, stage: match.stage, score: `${match.side(1).length}-${match.side(-1).length}`, thrown: match.stats.throws, hit: match.stats.hits, day: mode === 'daily' ? day : '' };
  cleared = false;
  if (mode === 'daily') { store.set('daily', JSON.stringify(rec)); }
  else if (won) { cleared = stageNo === STAGES.length - 1; stageNo = cleared ? 0 : stageNo + 1; store.set('stage', stageNo); }
  showResult(rec);
}
function showResult(rec) {
  result = rec; const { team } = rec, daily = !!rec.day;
  $('resultHead').textContent = team > 0 ? t.win : team < 0 ? t.lose : t.draw; $('result').classList.toggle('won', team > 0);
  $('kind').textContent = !daily && cleared ? t.cleared : { flag: t.flag, out: t.allOut, time: t.timeUp }[rec.kind];
  $('where').textContent = (daily ? `${t.daily} ${rec.day.slice(5).replace('-', '/')} · ` : '') + t[rec.stage];
  $('score').textContent = rec.score.replace('-', ' - ');
  $('nThrown').textContent = rec.thrown; $('nHit').textContent = rec.hit;
  if (!match.over) photo = ''; $('photo').hidden = !photo; if (photo) $('photo').src = photo;
  $('again').hidden = daily; $('again').textContent = !daily && team > 0 && !cleared ? t.next : t.again; $('tomorrow').hidden = !daily;
  $('shareBox').hidden = true; $('splat').className = ''; show('result');
}
const ring = $('ring'), hint = $('hint');
let ringKey = '', clockKey = -1;
function drawHud() {
  const p = match.me, on = p.hold > 0.02 && !match.over, k = on ? `${Math.round(p.hold / MAX_HOLD * 60)}` : '';
  if (k !== ringKey) { ringKey = k; ring.classList.toggle('on', on); if (on) { ring.style.setProperty('--p', p.hold / MAX_HOLD); ring.dataset.stage = ballStage(p.hold); } }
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
  const dt = Math.min(raw / 1000, 0.1); clock += dt;
  if (screen === 'play') {
    view.adapt(raw);
    if (match.over && clock > endAt - 1) slow = 1;
    if (clock > holdAt) acc += dt * slow;      // 舞台の名前が出ている間は始めない
    while (acc >= STEP) {
      acc -= STEP;
      if (!match.over) match.me.grip(!!(finger && !finger.done) || keyHold);
      match.step(STEP);
      for (const ev of match.events) handle(ev);
      match.events.length = 0;
    }
    const p = match.me;
    if (p.state === 'grip' && clock > squeakAt) {
      const k = p.hold / MAX_HOLD; squeakAt = clock + 0.24 - k * 0.05;
      play('squeak', { rate: 0.75 + k * 0.95, vol: 0.75 });
      view.burst(p.x + 0.36, 1.15, p.z - 0.33, 2, 0.5);
    }
    if (p.state === 'run' && clock > stepAt) { stepAt = clock + 0.3; play('steps', { rate: 0.95 + Math.random() * 0.1 }); }
    if (!match.over && match.left < 10 && clock > tickAt) { tickAt = clock + 1; play('tick', { rate: 0.7, vol: 0.7 }); }
    if (!match.over && !match.actors.some(a => a.team < 0 && a.goal?.to === 'flag' && (a.state === 'run' || a.state === 'dive'))) $('hud').classList.remove('danger');
    drawHud();
    blow(match.env.wind ? 0.25 + Math.abs(match.wind) / match.env.wind * 0.75 : 0);
    // 曲は、敵陣へ入る、人数が減る、残り時間が少ない、のどれかで熱くなる
    const heat = Math.min(1, (p.z < 0 ? 0.5 : 0) + (match.side(1).length + match.side(-1).length < 5 ? 0.35 : 0) + (match.left < 20 ? 0.5 : 0) + (p.goal?.to === 'flag' ? 0.5 : 0));
    mixMusic(match.over ? 0.35 : 0.8, match.over ? 0 : heat);
    hint.dataset.step = match.over || p.state === 'run' ? '' : !store.get('threw') ? (p.hold >= 0.8 ? 'flick' : 'hold') : !store.get('ran') ? 'run' : '';
    if (endAt && clock > endAt) return finish();
  }
  if (photoAt && clock >= photoAt) { photoAt = 0; try { photo = view.snap(subject); } catch (e) { console.error(e); } }
  view.draw(match, clock, dt * (screen === 'play' ? slow : 1), { play: screen === 'play', goals: screen === 'play' && match.me.state === 'hide' });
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
  if (location.hash === '#debug') window.__game = { start, get stageNo() { return stageNo; }, set stageNo(n) { stageNo = n; }, get match() { return match; }, view, audioState, store };
})();
