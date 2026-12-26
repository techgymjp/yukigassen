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
  holds: [[0.4, 0.25], [0.8, 0.45], [1.3, 0.3]], // 自動で動く人が握る [時間, 割合]
  runBlur: 0.45,       // 走っている人をねらうときの、ずれの増え方
  throwGap: 0.4,      // 同じ組が続けて投げるときの間
  reach: [-4.2, -1.4, 4.2], // 役ごとに前へ出る限界。3人目は旗もねらう
  field: {
    flagZ: 9.2, cover: 0.75, side: 4.7,
    body: { halfWidth: 0.4, stand: 1.72, crouch: 0.95, aim: 1.32, low: 0.6 },
    walls: [...half, ...half.map(w => ({ ...w, x: -w.x, z: -w.z }))].map(w => ({ ...w, d: 0.5 })),
  },
};
