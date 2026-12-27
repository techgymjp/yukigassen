# Google Play ストア掲載情報（20言語）

`techgymjp/play-publisher` の Actions で登録します。既定の言語は日本語（ja-JP）です。

| 物 | 場所 |
| --- | --- |
| 文言の元（名前、簡単な説明、リリースノート、画像の見出し、詳しい説明） | `text/<言語>.txt` |
| 登録する掲載文 | `listings/listings.json`（`node scripts/store-text.mjs` で作る） |
| リリースノート | `release-notes.json`（同上） |
| スクリーンショット（1080 × 1920、7枚）とフィーチャーグラフィック（1024 × 500） | `play/<言語コード>/` |
| アイコン | `play/icon-512.png` |

- 詳しい説明は、どの言語も3000〜4000字。長さは `store-text.mjs` が確かめる
- 舞台や遊び方の名前は `{yard}` などと書き、ゲーム内の言葉（`src/i18n.js`）に置きかえる
- 画像は `python3 -m http.server 8123` を動かしたまま、`node scripts/store-play.mjs ja,en` のように言語を選んで作る（省くと全言語）。Noto フォントが要る（`apt-get install fonts-noto-core fonts-noto-cjk`）
- 「無料」「No.1」などの宣伝の言葉や、競技団体の名前は入れない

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
