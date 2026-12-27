# 雪合戦

雪玉を握っている間が、いちばん危ない。指1本で遊べる3D雪合戦です。

遊ぶ：https://techgymjp.github.io/yukigassen/

いまは試作の段階4です。3人対3人で、雪玉を握り、壁から壁へ走り、相手の旗を取ります。1試合は最長1分です。

- **勝ち抜き**：晴れた校庭、吹雪の公園、春先の空き地、夜のスキー場の順に進みます
- **今日の雪**：全員が同じ雪と相手で、1日1回だけ挑戦します。日付は日本時間で変わります。途中でやめると、その日は負けとして終わります
- **90個勝負**：両チーム45個ずつ、先に作った玉だけで戦います。旗はなく、当てた数の多いほうが勝ちです
- **1対1**：1台を2人で遊びます。スマホは上下に向かい合い、PCは左右に並びます。3本先に取れば勝ちです

初めて遊ぶときは、握る、投げる、走る、隠れるを順に試す練習が先に始まります。遊び方ページからもう一度練習できます。

ホーム画面に追加すると、アプリのように開けます。一度開けば、電波がなくても遊べます。

## Android アプリ

[Capacitor](https://capacitorjs.com/) でゲームのファイルをアプリに入れているので、電波がなくても遊べます。パッケージ名は `jp.techgym.yukigassen` です（Google Play に一度出すと変えられません）。

動作確認用の APK（テスト広告、デバッグ署名）は、既定のブランチへ push するたびに新しくなります。

- 説明と版：https://github.com/techgymjp/yukigassen/releases/tag/android-latest
- APK を直接：https://github.com/techgymjp/yukigassen/releases/latest/download/yukigassen.apk

<img src="docs/apk-qr.png" alt="APK の画面を開く QR コード" width="180">

ビルドは GitHub Actions（`.github/workflows/android.yml`）が行います。手元の Android Studio で開くときは次のとおりです。

```bash
npm ci
```

```bash
npm run android:sync
```

```bash
npm run android:open
```

### 広告（アプリだけ。Web 版には出ません）

| 広告 | 出す場面 |
|---|---|
| バナー | 題名、遊び方、ポーズ、結果の画面の下。試合中は出さない |
| 全画面 | 遊び始める、題名へ戻る、ポーズから再開する、もう一度遊ぶ、のたび |
| リワード | 勝ち抜きで負けたとき、最後まで見ると同じ試合の続きができる（1試合1回）。使ったことは結果とシェアの文に出る |

広告ユニット ID は `src/ads.js`、AdMob のアプリ ID は `android/app/src/main/res/values/strings.xml` にあります。 Google Play 用の AAB だけが `ADMOB_MODE=production` で本番の広告に切りかわり、ID が空の広告は出ません。

### Google Play へ出す

1. AdMob のアプリと広告ユニット3つの ID を、上の2か所に入れる（設定ずみ）
2. リポジトリの Settings → Secrets and variables → Actions に、`ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD` を登録する
3. Actions の Artifacts にできる `yukigassen-release-aab` を、Play Console の「製品版」に上げる

掲載する文章と画像は `docs/store/` にあります。

## 動かす

Web 版にビルドは不要です。

```bash
python3 -m http.server 8123
```

## 中身

| 場所 | 役割 |
|---|---|
| `src/config.js` | 握る時間、玉の速さ、相手の間など、調整する数値すべて |
| `src/sim.js` | 試合の決まりと相手の判断（画面なしで動く） |
| `src/view.js` | 3D表示。人物、4つの舞台、カメラ、決着の写真 |
| `src/make.js` | 形と模様（雪、校舎、空）を計算で作る道具 |
| `src/audio.js` | 効果音とBGM。読み込み中にすべて作り終える |
| `src/lesson.js` | 最初の練習の進み方と、相手役の動き |
| `src/card.js` | シェア用の画像（決着の写真と結果） |
| `src/daily.js` | 今日の雪の連続日数と記録 |
| `sw.js`、`manifest.webmanifest` | 電波がなくても遊べる仕組みと、ホーム画面への追加 |
| `src/ads.js`、`src/app.js` | アプリだけの広告、戻るボタン、共有メニュー |
| `src/build.js` | 広告の種類と版。アプリを作るときに書きかわる |
| `android/`、`capacitor.config.json` | Android アプリの部分 |
| `scripts/build-web.js` | アプリに入れるファイルを `www/` にまとめる |
| `scripts/store-text.mjs`、`scripts/store-play.mjs` | ストア用の掲載文と画像を20言語で作る |
| `src/i18n.js` | 20言語の文言 |
| `src/main.js` | 操作、画面の切りかえ、シェア |
| `test/balance.mjs` | 勝ち抜き、90個勝負、1対1で、遊び方ごとの勝率を比べる |
| `test/ui.mjs` | 画面を実際に操作して確かめる（`touch`、`flag`、`langs`、`pc`、`stages`、`duel`、`duelpc`、`ninety`、`lesson`、`lessonpc`、`photo`、`days`、`offline`、`pause`、`app`、`wide`）。`app` の前に `npm run build:app` が要る |

3D表示には [three.js](https://threejs.org/)（MIT）0.180.0 から必要な部分だけを取り出した `vendor/three.slim.js` を使っています。

競技の「雪合戦」とは決まりが違います。公式のゲームではありません。

## ライセンス

著作権はテックジム株式会社にあります。許可なく、複製、改変、再配布、公開、販売をすることはできません。テックジムの受講生が学習のために使うことはできます。詳しくは [LICENSE](LICENSE) を見てください。three.js などは、それぞれのライセンスに従います。
