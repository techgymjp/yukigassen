# Google Play ストア掲載情報（下書き）

Play Console の「ストアの掲載情報」に貼り付けて使います。既定の言語は日本語にし、「翻訳を管理」から英語（en-US）を足します。
商標の確認が済むまで、アプリ名は仮のものです。

## 画像（このフォルダ）

| 用途 | ファイル | サイズ |
| --- | --- | --- |
| アプリのアイコン | `icon-512.png` | 512 × 512 |
| フィーチャー グラフィック | `feature-graphic-ja.png`、`feature-graphic-en.png` | 1024 × 500 |
| スクリーンショット（日本語） | `ja-1-hold.png` 〜 `ja-4-flag.png` | 1080 × 1920 |
| スクリーンショット（英語） | `en-1-hold.png` 〜 `en-4-flag.png` | 1080 × 1920 |

作り直すときは `python3 -m http.server 8123` を動かしたまま、`node scripts/store-shots.mjs ja` と `node scripts/store-shots.mjs en` を実行します。

---

## 日本語

**アプリ名**（30 文字以内）

```
雪合戦 〜握って投げる3D雪玉バトル〜
```

**簡単な説明**（80 文字以内）

```
雪玉を握っている間が、いちばん危ない。もう少し握るか、もう投げるか。指1本で遊べる3対3の3D雪合戦
```

**詳しい説明**

```
雪玉を握っている間が、いちばん危ない。

長く握るほど、雪玉は固く、速く、まっすぐ飛びます。
でも、握っている間は立ったまま。相手からも丸見えです。
もう少し握るか、もう投げるか。その一瞬が勝負を分けます。

■ 指1本で遊べる
・押している間、雪玉を握る
・相手へはじくと、投げる
・離すと、雪の壁に隠れる
・さっとはじくと、次の壁へ走る
初めての人には、短い練習が付いています。

■ 相手の旗を奪え
・3人対3人、1試合は最長1分
・全員に当てるか、旗を取れば勝ち
・固い雪玉で、相手の壁を崩せる
・同じ壁に長くいると、動きを読まれる

■ 4つの遊び方
・勝ち抜き：晴れた校庭、吹雪の公園、春先の空き地、夜のスキー場
・今日の雪：全員が同じ条件で、1日1回だけの挑戦
・90個勝負：先に作った玉だけで、当てた数を競う
・1対1：1台のスマホをはさんで、2人で向かい合って遊ぶ

■ そのほか
・決着の瞬間を写真にして、友だちに送れる
・電波がなくても遊べる
・20の言語に対応

競技の「雪合戦」とは決まりが違います。公式のゲームではありません。
```

**リリースノート**

```
<ja-JP>
最初の公開です。
</ja-JP>
<en-US>
First release.
</en-US>
```

---

## English (en-US)

**App name** (30 characters max)

```
Snowball Fight: Pack & Throw
```

**Short description** (80 characters max)

```
Pack longer or throw now? A one-finger 3-on-3 snowball fight in 3D.
```

**Full description**

```
You are most at risk while you pack your snowball.

The longer you pack, the harder, faster and straighter it flies.
But you have to stand up to pack, and everyone can see you.
A little longer, or throw it now? That moment decides the match.

■ Play with one finger
- Hold to pack a snowball
- Flick at an opponent to throw
- Let go to hide behind the snow wall
- Flick quickly to run to the next wall
A short practice shows you how the first time you play.

■ Take their flag
- 3 against 3, one minute at most
- Hit everyone or grab the flag to win
- Break their walls with hard snowballs
- Stay behind one wall too long and they will read your moves

■ Four ways to play
- Ladder: a sunny schoolyard, a snowstorm in the park, a slushy lot and a ski slope at night
- Today's Snow: the same snow for everyone, one try a day
- 90 Snowballs: only the balls made beforehand, most hits wins
- 1 on 1: two players face each other over one phone

■ More
- Send friends a photo of the final moment
- Play without a connection
- 20 languages

The rules differ from the competitive sport. This is not an official game.
```

---

## アプリのコンテンツ（申告の内容）

| 項目 | 答え |
| --- | --- |
| プライバシーポリシー | https://techgym.jp/privacy-policy/ |
| アプリのアクセス権 | 制限なし（ログイン不要） |
| 広告 | 含む |
| 広告 ID | 使用する（広告またはマーケティング、アナリティクス） |
| ターゲットユーザー | 13 歳以上 |
| データセーフティ | アプリ自体は個人情報を集めない。AdMob が広告 ID とアプリの操作を、広告とアナリティクスの目的で収集・共有する。通信は暗号化 |
| コンテンツのレーティング | 雪玉を当て合う。血やけが、武器の表現はない |
