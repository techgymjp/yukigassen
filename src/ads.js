// Google AdMob の広告。Android アプリのときだけ動き、Web 版では何もしない。
import { BUILD } from './build.js';
import { suspend, unlock } from './audio.js';

// production は AdMob の「雪合戦」の広告ユニット。空の種類は、本番のビルドで出さない
const UNITS = {
  test: { banner: 'ca-app-pub-3940256099942544/9214589741', inter: 'ca-app-pub-3940256099942544/1033173712', reward: 'ca-app-pub-3940256099942544/5224354917' },   // Google 公式のテスト用
  production: { banner: 'ca-app-pub-6411535997477460/1012501515', inter: 'ca-app-pub-6411535997477460/7386338171', reward: 'ca-app-pub-6411535997477460/7577552048' },
};
const RETRY = 20000;         // 読み込みに失敗したら、少し待ってやり直す
const cap = window.Capacitor, AdMob = cap?.isNativePlatform?.() ? cap.Plugins?.AdMob : null;
const isTesting = BUILD.ads !== 'production', ids = UNITS[isTesting ? 'test' : 'production'];

let ready = false, showing = false, privacy = false;
const slot = { inter: { loaded: false, busy: false, done: null }, reward: { loaded: false, busy: false, done: null } };
async function prepare(kind) {
  const s = slot[kind]; if (!ready || !ids[kind] || s.loaded || s.busy) return;
  s.busy = true;
  try { await AdMob[kind === 'inter' ? 'prepareInterstitial' : 'prepareRewardVideoAd']({ adId: ids[kind], isTesting }); s.loaded = true; } catch { setTimeout(() => prepare(kind), RETRY); }
  s.busy = false;
}
function close(kind, result) {
  const s = slot[kind], done = s.done; if (!done) return;
  s.done = null; showing = false; unlock(); prepare(kind); drawBanner(); done(result);
}
/** 全画面の広告を出し、閉じたら結果を返す。用意できていなければ、待たせずにすぐ返す */
function open(kind) {
  const s = slot[kind]; if (!s.loaded || showing) return Promise.resolve(false);
  s.loaded = false; showing = true; drawBanner(); suspend();
  return new Promise(done => { s.done = done; AdMob[kind === 'inter' ? 'showInterstitial' : 'showRewardVideoAd']().catch(() => close(kind, false)); });
}

// ---- バナー。画面の下に出し、その高さぶんの余白を CSS の --banner-h で空ける ----
let want = false, made = false, visible = false, height = 0;
const space = () => document.documentElement.style.setProperty('--banner-h', (visible ? height : 0) + 'px');
function drawBanner() {
  const on = want && !showing; if (!ready || !ids.banner || on === visible) return;
  visible = on; space();
  if (on && !made) { made = true; AdMob.showBanner({ adId: ids.banner, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting }).catch(() => { made = visible = false; space(); }); }
  else if (made) AdMob[on ? 'resumeBanner' : 'hideBanner']().catch(() => {});
}

async function init() {
  try { await AdMob.initialize({ initializeForTesting: isTesting }); } catch { return; }
  // EU などで必要な同意の確認。確認そのものに失敗したときは、同意のいらない地域とみなして続ける
  try {
    let c = await AdMob.requestConsentInfo();
    if (c.status === 'REQUIRED' && c.isConsentFormAvailable) c = await AdMob.showConsentForm();
    ready = c.canRequestAds !== false; privacy = c.privacyOptionsRequirementStatus === 'REQUIRED';
  } catch { ready = true; }
  let earned = false;
  const on = (name, f) => AdMob.addListener(name, f);
  on('bannerAdSizeChanged', i => { height = i?.height || 0; space(); }); on('bannerAdFailedToLoad', () => { height = 0; space(); });
  on('interstitialAdDismissed', () => close('inter', true)); on('interstitialAdFailedToShow', () => close('inter', false));
  on('onRewardedVideoAdShowed', () => { earned = false; }); on('onRewardedVideoAdReward', () => { earned = true; });
  on('onRewardedVideoAdDismissed', () => close('reward', earned)); on('onRewardedVideoAdFailedToShow', () => close('reward', false));
  prepare('inter'); prepare('reward'); drawBanner();
}
const started = AdMob ? init() : Promise.resolve();

export const Ads = {
  on: !!AdMob, started,
  /** 同意をあとから変えるボタンが要る地域か */
  get privacy() { return privacy; },
  get canReward() { return slot.reward.loaded && !showing; },
  inter: () => open('inter'),
  /** 最後まで見たときだけ true */
  reward: () => open('reward'),
  banner(on) { want = on; drawBanner(); },
  settings: () => AdMob?.showPrivacyOptionsForm().catch(() => {}),
};
