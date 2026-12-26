// ゲームのファイルを www/ にまとめる。アプリに入れるときは --app を付ける。
// Web 版の公開は main の直下から行うので、www/ は公開には使わない。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'www'), app = process.argv.includes('--app');
fs.rmSync(out, { recursive: true, force: true });
for (const f of ['index.html', 'style.css', 'src', 'vendor', ...(app ? ['assets/icon.png'] : ['assets', 'manifest.webmanifest', 'sw.js'])]) fs.cpSync(path.join(root, f), path.join(out, f), { recursive: true });

const ads = process.env.ADMOB_MODE === 'production' ? 'production' : 'test', { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const shown = app ? `v${process.env.VERSION_NAME || version} (build ${process.env.VERSION_CODE || 'dev'})` : '';
fs.writeFileSync(path.join(out, 'src/build.js'), `// ビルドのときに作ったファイル\nexport const BUILD = ${JSON.stringify({ ads, version: shown })};\n`);

// Web 版だけの物は、隠すのではなくアプリから取り除く。@web-only の行と、@web-only-begin から @web-only-end まで
if (app) for (const f of ['index.html', 'src/main.js']) {
  const file = path.join(out, f); let cut = false, n = 0;
  const kept = fs.readFileSync(file, 'utf8').split('\n').filter(l => {
    if (l.includes('@web-only-begin')) cut = true;
    const drop = cut || l.includes('@web-only'); if (l.includes('@web-only-end')) cut = false;
    n += drop; return !drop;
  });
  if (!n || cut) throw new Error(`${f}: @web-only の印がおかしい`);
  fs.writeFileSync(file, kept.join('\n'));
}
if (app && ads === 'production') {
  const src = fs.readFileSync(path.join(root, 'src/ads.js'), 'utf8'), id = fs.readFileSync(path.join(root, 'android/app/src/main/res/values/strings.xml'), 'utf8');
  if (/production:.*''/.test(src)) console.warn('注意: 本番の広告ユニット ID に空の物があります。その広告は出ません');
  if (id.includes('ca-app-pub-3940256099942544~')) console.warn('注意: AdMob のアプリ ID がテスト用のままです。ストアに出す前に差し替えてください');
}
console.log(`www/ を作りました（${app ? 'アプリ用' : 'Web 用'}、広告 ${ads}、${shown || '版の表示なし'}）`);
