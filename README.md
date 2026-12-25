# 雪合戦

雪玉を握っている間が、いちばん危ない。指1本で遊べる3D雪合戦です。

遊ぶ：https://techgymjp.github.io/yukigassen/

いまは試作の段階1（相手1人、壁2枚ずつ、3回当てたら勝ち）です。

## 動かす

ビルドは不要です。

```bash
python3 -m http.server 8123
```

## 中身

| 場所 | 役割 |
|---|---|
| `src/config.js` | 握る時間、玉の速さ、相手の間など、調整する数値すべて |
| `src/sim.js` | 試合の決まりと相手の判断（画面なしで動く） |
| `src/view.js` | 3D表示 |
| `src/audio.js` | 音。読み込み中にすべて作り終える |
| `src/i18n.js` | 20言語の文言 |
| `src/main.js` | 操作、画面の切りかえ、シェア |
| `test/balance.mjs` | 握り方ごとの勝率を比べる |
| `test/ui.mjs` | 画面を実際に操作して確かめる（`touch`、`langs`、`pc`） |

3D表示には [three.js](https://threejs.org/)（MIT）0.180.0 から必要な部分だけを取り出した `vendor/three.slim.js` を使っています。

競技の「雪合戦」とは決まりが違います。公式のゲームではありません。
