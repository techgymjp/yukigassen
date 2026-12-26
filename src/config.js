// 調整する数値はすべてここ。時間は秒、長さはメートル。
// 奥行きは z。自分の組が +、相手の組が -。相手側の壁は、点対称に自動で作る。
const half = [
  { x: -1.9, z: 7.0, w: 1.45, h: 1.02 }, { x: 0, z: 7.0, w: 1.45, h: 1.02 }, { x: 1.9, z: 7.0, w: 1.45, h: 1.02 },
  { x: -1.05, z: 4.2, w: 1.45, h: 1.02 }, { x: 1.15, z: 4.2, w: 1.45, h: 1.02 },
  { x: 0.75, z: 1.4, w: 1.45, h: 1.02 },
];
export const CFG = {
  time: 60,            // 1試合の長さ
  // 握った時間ごとの性質。間の時間はなめらかにつなぐ。range より遠いと途中で崩れやすい
  balls: [
    { id: 'powder', hold: 0.3, speed: 10, spread: 0.36, range: 6, radius: 0.12 },
    { id: 'normal', hold: 0.8, speed: 14, spread: 0.22, range: 9.5, radius: 0.18 },
    { id: 'hard', hold: 1.5, speed: 22, spread: 0.12, range: 22, radius: 0.25 },
  ],
  loosen: 0.25,        // 隠れている間、1秒でゆるむ量（握り時間に換算）
  gravity: 9.8,
  stanceTime: 0.16,    // 立つ・しゃがむのにかかる時間
  recover: 0.3,        // 投げたあと、立ったままの時間
  playerWindup: 0.12,
  run: { speed: 4.1, flagSpeed: 3.5, max: 6.2, dive: 0.5, diveFrom: 1.3 },
  switchGuard: 0.8,    // 仲間に交代した直後、当たらない時間
  // 自動で動く人。foe = 相手、ally = 仲間
  bots: {
    foe: { windup: 0.43, react: [0.35, 0.75], miss: 0.34, dodge: [0.78, 0.63, 0.48], scare: 2.5, wait: [0.6, 1.8], keep: [0.6, 1.8], move: [4.5, 8], focus: 0.3 },
    ally: { windup: 0.42, react: [0.8, 1.3], miss: 0.6, dodge: [0.78, 0.63, 0.48], scare: 2.5, wait: [1.6, 2.8], keep: [1.2, 2.6], move: [4, 9], focus: 0 },
  },
  holds: [[0.4, 0.25], [0.8, 0.45], [1.5, 0.3]], // 自動で動く人が握る [時間, 割合]
  runBlur: 0.45,       // 走っている人をねらうときの、ずれの増え方
  throwGap: 0.4,      // 同じ組が続けて投げるときの間
  reach: [-4.2, -1.4, 4.2], // 役ごとに前へ出る限界。3人目は旗もねらう
  // 同じ壁に after 秒より長くいる人は、動きを読まれる。投げてもよけられやすく、ねらわれやすい
  read: { after: 6, dodge: 0.35, aim: 0.45, react: 0.6 },
  // 固い玉は、隠れている相手の壁を1段ずつ崩せる
  wall: { rows: 3, breakStage: 2, safe: 0.9 },
  // 勝ち抜きの順。pack 握る速さ、speed 玉の速さ、spread ずれ、range 届く距離、run 走る速さ（どれも倍率）、wind 横風の強さ
  stages: {
    yard: { pack: 1.15, speed: 1, spread: 1, range: 1, run: 1, wind: 0 },
    park: { pack: 1, speed: 1, spread: 1, range: 1, run: 1, wind: 2.6, gust: 6.5 },
    lot: { pack: 1, speed: 0.86, spread: 0.74, range: 0.74, run: 1.05, wind: 0 },
    // 灯りの外にいる人は見つけにくい
    night: { pack: 1, speed: 1, spread: 1, range: 1, run: 1, wind: 0, lamps: [{ x: -0.6, z: 3, r: 3.4 }, { x: 0.6, z: -3, r: 3.4 }], dark: 1.45 },
  },
  // 勝ち抜きで進むほど相手が手ごわくなる。miss は足し算、react は倍率
  levels: [{ miss: 0.3, react: 1.7 }, { miss: 0.2, react: 1.45 }, { miss: 0.12, react: 1.25 }, { miss: 0.05, react: 1.05 }],
  daily: { level: 2 },
  // 1対1（1台を2人で）。wins 本先に取れば勝ち。windup は投げる前ぶれの長さ（固い玉ほど長い）、from は始まる壁、ahead はこれより差があれば前にいるほうの勝ち
  duel: { time: 45, wins: 3, rounds: 7, windup: [0.2, 0.32, 0.6], from: 3, ahead: 0.5 },
  // 90個勝負。玉が重くて届かない空き地は使わない。先に作った玉だけを使い、当てた数を競う。last 両方の山が空になったあとの残り時間、hold 玉の固さ（握り時間に換算）、steady 構えてねらいが定まるまでの時間、
  // blur [構えてすぐ, 定まったあと] のずれの倍率、need 自動の人が投げるときの定まりぐあい、scare 自動の人が相手を見て隠れる割合の倍率、dodge 自動の人がよける割合の倍率、miss 自動の人のねらいのずれの倍率、foe 相手の組のずれの倍率、hurry 自動の人の待ち時間の倍率、back 当たってから戻り始めるまで、guard 戻る間の当たらない時間
  ninety: { stages: ['yard', 'park', 'night'], stock: 45, time: 90, last: 10, level: 0, hold: 1.25, steady: 1.2, blur: [2.6, 0.3], need: [0.6, 1], scare: 0.15, dodge: 0.2, miss: 0.8, foe: 2.4, hurry: 0.35, back: 1.2, guard: 2.2 },
  // 最初の練習。enough 握れたと数える長さ、windup 相手役の前ぶれ、blur ずれの倍率、back 当たった相手役が戻るまで、ready 終わりの言葉を見せる時間
  lesson: { enough: 0.8, windup: 1.1, blur: 0.15, back: 1.4, ready: 1.5 },
  // アプリで広告を見ると、負けた試合の続きを times 回だけできる。time 最低でも残る時間、wait 決めるまで待つ時間
  revive: { times: 1, time: 20, wait: 8 },
  field: {
    flagZ: 9.2, cover: 0.75, side: 4.7,
    body: { halfWidth: 0.4, stand: 1.72, crouch: 0.95, aim: 1.32, low: 0.6 },
    walls: [...half, ...half.map(w => ({ ...w, x: -w.x, z: -w.z }))].map(w => ({ ...w, d: 0.5 })),
  },
};
