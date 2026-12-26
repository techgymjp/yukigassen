// 3D表示。動かない物は材質ごとに1つの形へまとめ、描く回数をおさえる。
import * as T from '../vendor/three.slim.js';
import { CFG } from './config.js';
import { ballRadius } from './sim.js';
import { setDetail, torus, capsule, rnd, lerp, noise, merge, skin, softBox, lump, lathe, snowNormal, courtNormal, skyTexture, hillsTexture, schoolTexture, softDot, canvas, thaw, mudTexture, markTexture } from './make.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const cyl = (a, b, h, n = 10) => new T.CylinderGeometry(a, b, h, n);
const box = (w, h, d) => new T.BoxGeometry(w, h, d);
const PI = Math.PI, F = CFG.field;
const TEAM = {
  blue: { coat: '#1c4f9e', coat2: '#15396f', trim: '#e9b62c', pants: '#23272f', helmet: '#1f5fc4' },
  red: { coat: '#b3221f', coat2: '#7d1716', trim: '#e8e4dc', pants: '#2b2c30', helmet: '#c82a24' },
};
const COURT = { w: 13, d: 22 };

/** 雪の地面の高さ。持ち場は平らにし、離れるほど起伏をつける */
function groundY(x, z) {
  const far = Math.max(0, Math.min(1, (Math.max(Math.abs(x) - 3, Math.abs(z) - 10)) / 6));
  return far * far * (noise(x * 0.35 + 40, z * 0.35 + 40) * 0.9 + noise(x * 1.1 + 9, z * 1.1 + 9) * 0.18);
}

const W = '#f4f8fd';
/** 壁。崩せるように、段ごとの頂点の範囲も返す */
function wallParts(light) {
  const p = [], heaps = [], ranges = []; let at = 0;
  // 壁。ブロックを積み、角はくずれて丸い
  for (const w of F.walls) {
    const rows = w.h > 0.9 ? 3 : 2, bh = w.h / rows, q = light ? 6 : 7;
    const mine = [];
    for (let r = 0; r < rows; r++) {
      const from = p.length;
      const n = 3 + r % 2, bw = w.w / n;
      for (let i = 0; i < n; i++) p.push([softBox(bw + 0.015, bh + 0.015, w.d + (rnd() - 0.5) * 0.05, 0.075, q, 0.055, rnd() * 50), i % 2 ? '#e9f0f8' : W, [w.x - w.w / 2 + bw * (i + 0.5), bh * (r + 0.5), w.z + (rnd() - 0.5) * 0.03], [0, (rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.025], [1, 1, 1], 2.2]);
      const n0 = at; for (const q of p.slice(from)) at += q[0].index.count; mine.push([n0, at]);
    }
    ranges.push(mine);
    for (let i = 0; i < 5; i++) heaps.push([lump(0.3, 12, 8, 0.6, 2, i * 7), W, [w.x + (i / 4 - 0.5) * w.w * 1.05, 0, w.z + (rnd() - 0.5) * 0.3], [0, i, 0], [1.2, 0.34 + rnd() * 0.25, 1.1], 1.5]);
    for (let i = 0; i < 9; i++) { const s = 0.04 + rnd() * 0.05; heaps.push([lump(s, 7, 5, 0.7, 2, i), W, [w.x + (rnd() - 0.5) * w.w * 1.7, s * 0.4, w.z + (rnd() - 0.5) * 1.3]]); }
  }
  return { parts: [...p, ...heaps], ranges };
}
function yardSnow() {
  const p = [];
  // 除雪した雪の山
  for (const [x, z, s] of [[-10, -19, 1.5], [10.5, -20.5, 1.9], [12, -11, 1.5], [-11, -7, 1.6], [-5, -29.5, 0.9], [3.2, -29.6, 0.8]]) p.push([lump(1, 26, 14, 0.75, 2.6, x), W, [x, 0, z], [0, x, 0], [2.5 * s, 0.85 * s, 1.4 * s], 0.5]);
  // 校舎の屋根と車寄せ
  p.push([softBox(27.4, 0.5, 4.6, 0.2, 14, 0.2), W, [-1.5, 10.25, -35.5], [0, 0, 0], [1, 1, 1], 0.4], [softBox(5.1, 0.42, 4, 0.2, 8, 0.15), W, [-1.5, 12.7, -34.9], [0, 0, 0], [1, 1, 1], 0.4], [softBox(4.6, 0.3, 2, 0.14, 8, 0.1), W, [-1.5, 3.1, -32.2]]);
  // 鉄棒に積もった雪
  p.push([softBox(1.36, 0.07, 0.09, 0.03, 5, 0.03), W, [4.8, 1.92, -14.5]], [softBox(1.36, 0.07, 0.09, 0.03, 5, 0.03), W, [6.2, 1.52, -14.5]]);
  return p;
}
function trees(list, snow, solid, light, cover = 0.86) {
  // 雪をかぶった杉。枝を1本ずつ、下へ垂らして付ける
  for (const [x, z, h] of list) {
    const y0 = groundY(x, z);
    solid.push([cyl(0.03, 0.17, h, 7), '#4b3a2d', [x, y0 + h / 2, z]]);
    const rows = light ? 11 : 15;
    for (let r = 0; r < rows; r++) {
      const t = r / rows, n = Math.round(lerp(9, 4, t)), len = lerp(h * 0.25, 0.22, t ** 0.9), y = y0 + lerp(0.13, 0.99, t) * h;
      for (let i = 0; i < n; i++) {
        const a = (i + r * 0.37 + rnd() * 0.35) / n * 2 * PI, L = len * (0.8 + rnd() * 0.35), dr = 0.3 + rnd() * 0.22, c = Math.cos(a), s = Math.sin(a), at = k => [x + s * L * k, y - Math.sin(dr) * L * k, z + c * L * k];
        const g = new T.ConeGeometry(L * 0.34, L * 1.05, 5); g.rotateX(PI / 2);
        solid.push([g, ['#1f3a2b', '#27452f', '#1a3126'][i % 3], at(0.5), [dr, a, 0, 'YXZ'], [1, 0.42, 1]]);
        if (rnd() < cover) snow.push([lump(1, 7, 5, 0.8, 1.8, i + r), '#f2f7fd', [at(0.58)[0], at(0.58)[1] + L * 0.09, at(0.58)[2]], [dr, a, 0, 'YXZ'], [L * 0.2, L * 0.075, L * 0.42]]);
      }
    }
    snow.push([lump(0.11, 7, 5, 0.4), '#f2f7fd', [x, y0 + h, z], [0, 0, 0], [1, 1.6, 1]]);
  }
}
function solidScenery() {
  const p = [];
  for (const [x, h] of [[4.1, 1.95], [5.5, 1.95], [6.9, 1.55]]) p.push([cyl(0.045, 0.045, h, 8), '#3c6fa0', [x, h / 2, -14.5]]);
  p.push([cyl(0.03, 0.03, 1.4, 8), '#9aa3ab', [4.8, 1.87, -14.5], [0, 0, PI / 2]], [cyl(0.03, 0.03, 1.4, 8), '#9aa3ab', [6.2, 1.47, -14.5], [0, 0, PI / 2]]);
  // 車寄せ、入口、雨どい、時計
  p.push([box(4.4, 0.25, 1.9), '#a59f92', [-1.5, 2.85, -32.2]]); for (const x of [-3.4, 0.4]) p.push([box(0.26, 2.8, 0.26), '#b3ac9d', [x, 1.4, -31.5]]);
  p.push([box(3.2, 2.5, 0.12), '#2e3d4a', [-1.5, 1.25, -32.98]]); for (const x of [-2.3, -1.5, -0.7]) p.push([box(0.07, 2.5, 0.16), '#8d9499', [x, 1.25, -32.95]]);
  p.push([box(4.6, 3, 3.4), '#cfc7b6', [-1.5, 11.1, -34.9]]);
  p.push([cyl(1.02, 1.02, 0.16, 32), '#5c6166', [-1.5, 11.2, -33.15], [PI / 2, 0, 0]], [cyl(0.93, 0.93, 0.18, 32), '#f3f1ea', [-1.5, 11.2, -33.13], [PI / 2, 0, 0]]);
  for (let i = 0; i < 12; i++) { const a = i / 6 * PI; p.push([box(0.05, i % 3 ? 0.1 : 0.17, 0.02), '#25282b', [-1.5 + Math.sin(a) * 0.79, 11.2 + Math.cos(a) * 0.79, -33.03], [0, 0, -a]]); }
  p.push([box(0.07, 0.5, 0.02), '#1c1e20', [-1.37, 11.41, -33.02], [0, 0, -0.55]], [box(0.05, 0.74, 0.02), '#1c1e20', [-1.79, 11.42, -33.01], [0, 0, 0.93]]);
  for (const x of [-14.6, -5.9, 2.9, 11.6]) p.push([cyl(0.07, 0.07, 10, 7), '#9d978a', [x, 5, -33.2]]);
  p.push([box(26.8, 0.3, 4.2), '#b9b1a1', [-1.5, 9.95, -35.5]]);
  // 校庭のさく
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) p.push([cyl(0.04, 0.04, 2.3, 6), '#4c6b5a', [s * 14.5, 1.1, -31 + i * 3.4]]);
  for (const s of [-1, 1]) for (const y of [0.6, 1.4, 2.2]) p.push([cyl(0.025, 0.025, 25, 5), '#4c6b5a', [s * 14.5, y, -12], [PI / 2, 0, 0]]);
  return p;
}

// ---- 舞台ごとの小物。snow = 雪、solid = 物、glow = 光る物 ----
const TREES = {
  yard: [[-7.6, -18.5, 7], [8, -20, 8], [10, -12, 6.6], [-9.6, -10, 7.2], [5.2, -27, 6.5], [-8.6, -2, 6.4], [9.2, -4, 6.6], [13.5, -26, 8.5], [-13, -24, 8]],
  park: [[-6.6, -14, 6.5], [6.4, -17, 7.5], [-3.6, -21, 7], [2.6, -23, 8], [8.8, -9, 6.5], [-9, -7, 7], [-8, 0, 6.4], [8.4, -1, 6.5], [-11, -18, 8], [11, -21, 8]],
  lot: [[-12, -15, 6]],
  night: [[-9, -6, 6.6], [9.6, -9, 7], [-10, -15, 7.5], [11, -18, 8], [-7.5, -23, 6.5], [8, -25, 7], [-14, -21, 8.5], [14, -13, 7.5]],
};
const mound = (x, z, s, h = 0.85) => [lump(1, 26, 14, 0.75, 2.6, x), W, [x, 0, z], [0, x, 0], [2.5 * s, h * s, 1.4 * s], 0.5];
function parkProps(snow, solid, glow) {
  for (const [x, z, s] of [[-9, -20, 1.6], [8, -14, 1.3], [0, -18, 1.1], [-10, -3, 1.3], [10.5, -5, 1.4]]) snow.push(mound(x, z, s));
  // ブランコ
  const c = '#3f6f9c'; for (const x of [-5.6, -2.2]) for (const k of [-1, 1]) solid.push([cyl(0.05, 0.05, 2.7, 8), c, [x, 1.25, -13 + k * 0.5], [k * 0.38, 0, 0]]);
  solid.push([cyl(0.05, 0.05, 3.5, 8), c, [-3.9, 2.48, -13], [0, 0, PI / 2]]); snow.push([softBox(3.5, 0.07, 0.12, 0.03, 5, 0.03), W, [-3.9, 2.55, -13]]);
  for (const x of [-4.7, -3.1]) { for (const k of [-0.22, 0.22]) solid.push([cyl(0.012, 0.012, 1.95, 4), '#777f86', [x + k, 1.5, -13]]); solid.push([box(0.52, 0.05, 0.22), '#6b4a33', [x, 0.52, -13]]); snow.push([softBox(0.5, 0.1, 0.22, 0.045, 5, 0.03), W, [x, 0.6, -13]]); }
  // すべり台
  solid.push([box(0.9, 0.08, 0.9), '#c5533b', [4.9, 1.8, -13.4]], [box(0.75, 0.06, 2.7), '#b9c0c4', [4.9, 0.98, -11.75], [0.62, 0, 0]]); for (const k of [-0.4, 0.4]) { solid.push([box(0.07, 0.3, 2.7), '#c5533b', [4.9 + k, 1.08, -11.75], [0.62, 0, 0]], [cyl(0.045, 0.045, 1.8, 7), '#c5533b', [4.9 + k, 0.9, -13.75]], [cyl(0.045, 0.045, 2.6, 7), '#c5533b', [4.9 + k, 1.3, -13]]); }
  snow.push([softBox(0.72, 0.1, 2.5, 0.045, 7, 0.05), W, [4.9, 1.05, -11.75], [0.62, 0, 0]], [softBox(0.88, 0.16, 0.88, 0.07, 6, 0.05), W, [4.9, 1.91, -13.4]]);
  // あずまや、ベンチ、街灯
  for (const x of [-1.3, 1.3]) for (const z of [-1.1, 1.1]) solid.push([cyl(0.09, 0.09, 2.6, 8), '#5c4030', [8 + x * 0.9, 1.3, -20 + z]]); solid.push([new T.ConeGeometry(2.4, 1.1, 4), '#4a3a30', [8, 3.1, -20], [0, PI / 4, 0]]); snow.push([new T.ConeGeometry(2.42, 1.05, 4), W, [8, 3.27, -20], [0, PI / 4, 0]]);
  for (const [x, z, a] of [[-6.3, -7, 0.9], [6.4, -5.5, -0.9]]) { const co = Math.cos(a), si = Math.sin(a); solid.push([box(1.6, 0.07, 0.42), '#6d4c35', [x, 0.45, z], [0, a, 0]], [box(1.6, 0.36, 0.06), '#6d4c35', [x - si * 0.24, 0.78, z - co * 0.24], [0, a, 0]]); for (const k of [-0.65, 0.65]) solid.push([box(0.07, 0.45, 0.4), '#33383c', [x + co * k, 0.22, z - si * k], [0, a, 0]]); snow.push([softBox(1.58, 0.17, 0.42, 0.075, 6, 0.06), W, [x, 0.56, z], [0, a, 0]]); }
  for (const [x, z] of [[-5.6, -10], [6, -8]]) { solid.push([cyl(0.05, 0.08, 3.6, 8), '#2d3338', [x, 1.8, z]]); glow.push([new T.SphereGeometry(0.17, 12, 9), '#ffdf9a', [x, 3.72, z]]); snow.push([lump(0.2, 12, 7, 0.4), W, [x, 3.9, z], , [1, 0.45, 1]]); }
}
function lotProps(snow, solid, glow) {
  // 空き地の土管
  const pipe = (x, y, z, a = 0.12) => { const g = lathe([[0.42, -1.1], [0.55, -1.1], [0.55, 1.1], [0.42, 1.1], [0.42, -1.1]], 26); g.rotateX(PI / 2); solid.push([g, '#a5a29a', [x, y, z], [0, a, 0], , 2]); snow.push([softBox(0.62, 0.12, 2.1, 0.055, 7, 0.07), W, [x, y + 0.53, z], [0, a, 0]]); };
  pipe(4.5, 0.55, -12.5); pipe(5.62, 0.55, -12.6); pipe(5.06, 1.5, -12.5);
  // へい
  for (let x = -15; x < 15; x += 1.5) solid.push([box(1.47, 1.6, 0.18), ['#a7a49c', '#9f9c94', '#aeaba3'][Math.abs(Math.round(x)) % 3], [x, 0.8, -17]]); solid.push([box(30.5, 0.1, 0.3), '#8f8c85', [-0.75, 1.65, -17]]);
  for (let i = 0; i < 9; i++) snow.push([softBox(0.9 + rnd() * 1.4, 0.1, 0.3, 0.045, 6, 0.05), W, [-14 + i * 3.3 + rnd(), 1.74, -17]]);
  // 家
  for (const [x, z, w, h, wall, roof, a] of [[-11, -24, 7.5, 5, '#d9cfbb', '#59463d', 0.05], [-2.2, -25, 7, 5.4, '#c9d0cf', '#3f4f5f', -0.04], [6.2, -23.8, 6.6, 4.8, '#dcc6a8', '#6a3e34', 0.03], [14, -25, 7, 5.3, '#cfd3d6', '#454a50', 0]]) {
    solid.push([box(w, h, 5), wall, [x, h / 2, z], [0, a, 0]]);
    for (const k of [-1, 1]) solid.push([box(w + 0.8, 0.16, 3.4), roof, [x, h + 0.75, z + k * 1.45], [k * 0.5, a, 0]]);
    snow.push([softBox(w + 0.5, 0.2, 1.9, 0.09, 9, 0.12), W, [x, h + 0.72, z + 1.9], [0.5, a, 0], , 0.5]);
    for (const q of [-0.28, 0.26]) for (const y of [1.6, h - 1.2]) { solid.push([box(1.5, 1.15, 0.12), '#eceae4', [x + w * q, y, z + 2.5], [0, a, 0]], [box(1.34, 1, 0.12), '#5c7488', [x + w * q, y, z + 2.54], [0, a, 0]], [box(0.05, 1, 0.12), '#eceae4', [x + w * q, y, z + 2.57], [0, a, 0]]); }
  }
  // 電柱と電線
  for (const x of [-7.4, 9.5]) { solid.push([cyl(0.1, 0.15, 8.4, 10), '#8e8b85', [x, 4.2, -16]], [box(1.8, 0.1, 0.1), '#6f6c66', [x, 7.7, -16]], [cyl(0.2, 0.2, 0.6, 10), '#7f8488', [x + 0.3, 6.9, -15.9]]); }
  for (const y of [7.8, 7.4]) for (let i = 0; i < 8; i++) { const u = (i + 0.5) / 8, dip = 4 * u * (1 - u) * 0.6, sl = (1 - 2 * u) * -0.14; solid.push([cyl(0.014, 0.014, 2.14, 4), '#26292c', [-7.4 + 16.9 * u, y - dip, -16], [0, 0, PI / 2 + sl]]); }
  // 枯れ草
  for (let i = 0; i < 130; i++) { const x = (rnd() - 0.5) * 24, z = -16 + rnd() * 22; if (Math.abs(x) < 4.6 && z > -10.5) continue; for (let k = 0; k < 4; k++) solid.push([new T.ConeGeometry(0.018, 0.4 + rnd() * 0.35, 3), ['#a08a55', '#8a7a4a', '#77804a'][k % 3], [x + (rnd() - 0.5) * 0.25, groundY(x, z) + 0.17, z + (rnd() - 0.5) * 0.25], [(rnd() - 0.5) * 0.7, 0, (rnd() - 0.5) * 0.7]]); }
}
function nightProps(snow, solid, glow) {
  for (const [x, z, s] of [[-10, -12, 1.4], [10, -14, 1.5], [-12, -4, 1.3]]) snow.push(mound(x, z, s));
  // 照らされたゲレンデ。丸い山に、ナイター照明とリフトが並ぶ
  const hill = (x, z) => -3 + 14 * Math.sqrt(Math.max(0, 1 - ((x - 3) / 34) ** 2 - ((z + 62) / 36) ** 2));
  glow.push([new T.SphereGeometry(1, 40, 24), '#1c2c4b', [3, -3, -62], , [34, 14, 36]], [new T.SphereGeometry(1, 40, 24), '#38507c', [3, -2.75, -61.8], , [9, 14, 36]]);
  for (let i = 0; i < 34; i++) { const l = i % 2, x = l ? -7 - rnd() * 15 : 13 + rnd() * 14, z = -32 - rnd() * 26, h = 1.6 + rnd() * 1.6; glow.push([new T.ConeGeometry(h * 0.3, h, 6), ['#101b30', '#142139'][i % 2], [x, hill(x, z) + h / 2 - 0.2, z]]); }
  for (let i = 0; i < 6; i++) for (const x of [-5.2, 11.2]) { const z = -31 - i * 5.5; solid.push([cyl(0.06, 0.06, 2, 5), '#1a2436', [x, hill(x, z) + 1, z]]); glow.push([new T.SphereGeometry(0.24, 8, 6), '#fff2c8', [x, hill(x, z) + 2, z]]); }
  let from = null;
  for (let i = 0; i < 6; i++) {
    const x = 6, z = -27 - i * 6, y = hill(x, z) + 4.5; solid.push([cyl(0.08, 0.12, 4.6, 6), '#6c7683', [x, y - 2.3, z]], [box(2.4, 0.12, 0.12), '#6c7683', [x, y, z]]);
    if (from) for (const k of [-1.1, 1.1]) { const dy = y - from[0], dz = z - from[1], len = Math.hypot(dy, dz); solid.push([cyl(0.02, 0.02, len, 4), '#8b95a2', [x + k, y - dy / 2, z - dz / 2], [Math.atan2(dz, dy), 0, 0]], [cyl(0.02, 0.02, 1.1, 4), '#8b95a2', [x + k, y - dy / 2 - 0.55, z - dz / 2]], [box(0.9, 0.35, 0.3), '#b3322b', [x + k, y - dy / 2 - 1.2, z - dz / 2]]); }
    from = [y, z];
  }
  // 山小屋。窓に灯りがともる
  solid.push([box(6.4, 2.9, 4), '#5a3d2a', [-6.4, 1.45, -20]]); for (const y of [0.5, 1, 1.5, 2, 2.5]) solid.push([box(6.5, 0.06, 4.1), '#3d291c', [-6.4, y, -20]]);
  for (const k of [-1, 1]) { solid.push([box(3.9, 0.16, 5), '#33241b', [-6.4 + k * 1.75, 3.75, -20], [0, 0, -k * 0.5]]); snow.push([softBox(3.9, 0.42, 5, 0.18, 9, 0.16), W, [-6.4 + k * 1.75, 4.02, -20], [0, 0, -k * 0.5]]); }
  for (const x of [-8.4, -6.4, -4.4]) { glow.push([box(1.05, 0.95, 0.08), '#ffbe5c', [x, 1.55, -17.96]]); solid.push([box(0.06, 0.95, 0.1), '#33241b', [x, 1.55, -17.93]], [box(1.05, 0.06, 0.1), '#33241b', [x, 1.55, -17.93]]); }
  // コートの照明塔
  for (const [x, z] of [[-5.2, 3], [5.2, -3], [5.6, 7.5]]) { solid.push([cyl(0.07, 0.1, 6.2, 8), '#59636f', [x, 3.1, z]], [box(0.9, 0.35, 0.3), '#3a424c', [x - Math.sign(x) * 0.35, 6.2, z], [0, 0, Math.sign(x) * 0.5]]); glow.push([box(0.8, 0.05, 0.25), '#fff6da', [x - Math.sign(x) * 0.42, 6.02, z], [0, 0, Math.sign(x) * 0.5]]); }
}
const LOOK = {
  yard: { fog: ['#cfe0ee', 18, 95], env: 0.7, exp: 0.98, sun: ['#ffe6bf', 3.1, 7.2], ground: '#f1f6fc', fall: 0 },
  park: { fog: ['#c3ccd5', 7, 33], env: 1.0, exp: 0.92, sun: ['#eef3f8', 0.75, 9], ground: '#eef3f8', fall: 1 },
  lot: { fog: ['#e6e2d4', 20, 100], env: 0.72, exp: 0.98, sun: ['#ffd9a0', 3.0, 5.6], ground: '#ffffff', fall: 0 },
  night: { fog: ['#101b31', 16, 95], env: 1.5, exp: 1.3, sun: ['#8fb0ff', 0.9, 9], ground: '#eef4fc', fall: 0.4 },
};

const tA = V(), tB = V(), tC = V(), Z = V(0, 0, 1);
/** 2本の棒を関節でつなぐ。from から to へ届かせ、pole の向きに曲げる */
function limb(up, low, from, to, l1, l2, pole) {
  const d = tA.copy(to).sub(from), len = Math.max(0.05, Math.min(l1 + l2 - 0.004, d.length())); d.normalize();
  const a = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  tB.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
  const mid = tC.copy(from).addScaledVector(d, a).addScaledVector(tB, h);
  up.position.copy(from); up.quaternion.setFromUnitVectors(Z, tB.copy(mid).sub(from).normalize());
  low.position.copy(mid); low.quaternion.setFromUnitVectors(Z, tB.copy(from).addScaledVector(d, len).sub(mid).normalize());
}
const HIP = 0.88, SH = V(0.215, 0.53, 0.01), ARM = [0.28, 0.25], LEG = [0.43, 0.42];

// 背番号。[横, 縦, 幅, 高さ]
const DIGIT = { 1: [[0.01, 0, 0.032, 0.14]], 2: [[0, 0.057, 0.09, 0.026], [0.032, 0.028, 0.026, 0.06], [0, 0, 0.09, 0.026], [-0.032, -0.028, 0.026, 0.06], [0, -0.057, 0.09, 0.026]], 3: [[0, 0.057, 0.09, 0.026], [0.032, 0, 0.026, 0.14], [0.005, 0, 0.07, 0.026], [0, -0.057, 0.09, 0.026]] };
class Fighter {
  constructor(scene, team, num, mats) {
    const c = TEAM[team], parts = [];
    this.root = new T.Group(); scene.add(this.root);
    const bone = (list, to = this.root) => { const m = new T.Bone(); to.add(m); parts.push([m, merge(list)]); return m; };
    // 腰を原点にした上半身。正面は -z
    const torso = [];
    // キルティングの上着
    const prof = [[0.0, -0.12], [0.2, -0.12]], N = mats.light ? 24 : 36;
    for (let i = 0; i <= N; i++) { const t = i / N, r = t < 0.72 ? lerp(0.205, 0.232, Math.sin(t * 2.2)) : lerp(0.231, 0.085, ((t - 0.72) / 0.28) ** 1.7); prof.push([r * (1 + 0.055 * Math.abs(Math.sin(t * PI * 6)) - 0.03), -0.1 + t * 0.72]); }
    const coat = lathe(prof, 26), uv = 5;
    torso.push(
      [coat, c.coat, [0, 0, 0], [0, 0, 0], [1.02, 1, 0.78], uv],
      [torus(0.2, 0.022, 7, 26), c.coat2, [0, -0.1, 0], [PI / 2, 0, 0], [1.03, 0.8, 1], uv],
      [softBox(0.035, 0.66, 0.02, 0.009, 3), c.coat2, [0, 0.24, -0.182], [0, 0, 0], [1, 1, 1], uv],
      // 首巻き
      [torus(0.088, 0.045, 9, 22), c.trim, [0, 0.605, -0.005], [PI / 2 + 0.12, 0, 0], [1.08, 1.05, 1.15], 9], [torus(0.084, 0.04, 9, 22), c.trim, [0, 0.655, -0.01], [PI / 2 - 0.1, 0, 0.4], [1.05, 1.05, 1.1], 9],
      // 目の下までおおう布。素顔は見せない
      [lump(0.108, 16, 12, 0.08), '#1b1d22', [0, 0.74, -0.012], [0, 0, 0], [0.92, 1.12, 1.02], 9],
      // 肩の丸みとポケット
      [lump(0.085, 12, 9, 0.1), c.coat, [0.165, 0.525, 0.005], [0, 0, -0.5], [1.25, 0.9, 1.05], uv], [lump(0.085, 12, 9, 0.1, 2.2, 5), c.coat, [-0.165, 0.525, 0.005], [0, 0, 0.5], [1.25, 0.9, 1.05], uv],
      [softBox(0.11, 0.025, 0.02, 0.009, 3), c.coat2, [0.115, 0.07, -0.158], [0, -0.45, 0.35], [1, 1, 1], uv], [softBox(0.11, 0.025, 0.02, 0.009, 3), c.coat2, [-0.115, 0.07, -0.158], [0, 0.45, -0.35], [1, 1, 1], uv],
      // 背番号の布
      [softBox(0.2, 0.2, 0.012, 0.005, 5), '#ece9e2', [0, 0.33, 0.186], [0.03, 0, 0], [1, 1, 1], uv], ...DIGIT[num].map(([x, y, w, h]) => [box(w, h, 0.012), '#22262e', [x, 0.33 + y, 0.19], [0.03, 0, 0]]),
    );
    // 専用ヘルメット。全体に丸く、前に透明な覆いが付く
    const shell = new T.SphereGeometry(0.147, mats.light ? 20 : 28, mats.light ? 11 : 16, 0, 2 * PI, 0, 1.78);
    const G = 0.24;
    torso.push(
      [shell, c.helmet, [0, 0.8, 0.012], [0.1, 0, 0], [0.96, 1, 1.1], 1, G],
      [torus(0.144, 0.011, 8, 30), '#1a1c20', [0, 0.77, 0.014], [PI / 2 + 0.1, 0, 0], [0.96, 1.1, 1]],
      ...[-0.055, 0, 0.055].map(x => [softBox(0.018, 0.012, 0.11, 0.005, 3), '#15171a', [x, 0.938 - Math.abs(x) * 0.25, 0.02], [0.05, 0, -x * 4]]),
      [softBox(0.014, 0.1, 0.03, 0.006, 3), '#1a1c20', [0.128, 0.71, -0.005], [0.25, 0, 0.1]], [softBox(0.014, 0.1, 0.03, 0.006, 3), '#1a1c20', [-0.128, 0.71, -0.005], [0.25, 0, -0.1]],
      [softBox(0.2, 0.088, 0.07, 0.034, 7), '#14161a', [0, 0.766, -0.088]],
    );
    torso.push([softBox(0.178, 0.066, 0.05, 0.03, 7), '#e0902c', [0, 0.767, -0.105], , , 1, 0.06]);
    const b = this.body = bone(torso);

    const tube = (r1, r2, len, folds) => { const q = [[0, -r1 * 0.5], [r1 * 0.8, -r1 * 0.35]]; for (let i = 0; i <= 14; i++) { const t = i / 14; q.push([lerp(r1, r2, t) * (1 + folds * Math.abs(Math.sin(t * PI * 3)) - folds / 2), t * len]); } q.push([r2 * 0.6, len + r2 * 0.3], [0, len + r2 * 0.4]); const g = lathe(q, 14); g.rotateX(PI / 2); return g; };
    const glove = s => [
      [cyl(0.052, 0.058, 0.07, 14), '#101216', [0, 0, 0.2], [PI / 2, 0, 0]], [softBox(0.095, 0.05, 0.1, 0.024, 5, 0.01), '#17191e', [0, 0, 0.275]],
      ...[0, 1, 2, 3].map(i => [capsule(0.0135, 0.045), '#17191e', [(i - 1.5) * 0.024, 0.006, 0.342 - Math.abs(i - 1.5) * 0.006], [PI / 2 - 0.35, 0, 0]]),
      [capsule(0.0145, 0.04), '#17191e', [s * 0.058, 0.01, 0.29], [PI / 2, 0, -s * 0.6]],
    ];
    this.arms = [1, -1].map(s => ({ s, up: bone([[tube(0.082, 0.07, ARM[0], 0.09), c.coat, , , , uv]]), low: bone([[tube(0.072, 0.055, 0.18, 0.09), c.coat, , , , uv], ...glove(-s)]) }));
    this.legs = [1, -1].map(s => ({ s, up: bone([[tube(0.105, 0.082, LEG[0], 0.03), c.pants, , , , 5]]), low: bone([[tube(0.084, 0.078, 0.3, 0.05), c.pants, , , , 5], [cyl(0.075, 0.07, 0.17, 14), '#2a2522', [0, 0, 0.32], [PI / 2, 0, 0], , 6]]),
      boot: bone([[softBox(0.115, 0.1, 0.28, 0.045, 6, 0.01), '#2a2522', [0, 0.075, -0.05], , , 6], [softBox(0.12, 0.035, 0.29, 0.014, 4), '#0f0f10', [0, 0.018, -0.05]], [softBox(0.1, 0.03, 0.1, 0.014, 4), '#e9f1fa', [0, 0.115, -0.13]]]) }));

    // 雪まみれ。当たるたびに増える
    this.snow = [
      [[0, 0.93, 0.03, 0.07], [0.09, 0.88, 0.05, 0.045], [-0.17, 0.6, 0, 0.055], [0.05, 0.38, -0.17, 0.06], [-0.05, 0.3, -0.18, 0.04]],
      [[0.18, 0.6, 0.01, 0.07], [-0.07, 0.91, 0.06, 0.06], [-0.11, 0.2, -0.15, 0.06], [0.07, 0.5, 0.15, 0.07], [-0.08, 0.2, 0.17, 0.06], [0.12, 0.25, -0.15, 0.045]],
      [[0, 0.95, 0.03, 0.1], [0.12, 0.42, -0.14, 0.07], [-0.2, 0.5, 0, 0.075], [0.2, 0.32, 0, 0.07], [0, 0.44, 0.17, 0.09], [0, 0.56, -0.12, 0.08], [0.02, 0.1, -0.17, 0.06]],
    ].map((l, k) => { const m = bone(l.map(([x, y, z, r], i) => [lump(r, 14, 10, 0.9, 2.6, i * 5 + k), '#fbfdff', [x, y, z], [0, i, 0], [1.15, 0.72, Math.abs(z) > 0.1 ? 0.55 : 1.05], 3]), b); m.scale.setScalar(0.001); return m; });
    const key = team + num, geo = mats.people[key] ||= skin(parts.map(q => q[1])), bones = parts.map(q => q[0]);
    const sm = new T.SkinnedMesh(geo, mats.cloth); sm.castShadow = sm.receiveShadow = true; sm.frustumCulled = false;
    this.root.add(sm); sm.bind(new T.Skeleton(bones, bones.map(() => new T.Matrix4())), new T.Matrix4());
    this.halo = new T.Sprite(mats.halo); this.ball = new T.Group();
    const bm = new T.Mesh(mats.ballGeo, mats.ball); bm.castShadow = true; this.ball.add(bm, this.halo); this.halo.scale.setScalar(3); this.root.add(this.ball);
    this.bp = V(0.3, 0.7, -0.3); this.hand = [V(), V()]; this.from = V(); this.to = V(); this.pole = V();
    this.swing = 0; this.hitT = 9; this.cheer = 0; this.yaw = null; this.stride = 0; this.dive = 0; this.breath = 1 + rnd() * 2;
  }
  setSnow(n) { this.snow.forEach((m, i) => m.scale.setScalar(i < n ? 1 : 0.001)); }
  update(a, time, dt, enlarge) {
    const s = this.cheer ? 1 : ease(a.stance), b = this.body, root = this.root; this.hitT += dt;
    root.position.set(a.x, 0, a.z);
    const want = a.face; if (this.yaw === null) this.yaw = want;
    let dy = (want - this.yaw) % (2 * PI); if (dy > PI) dy -= 2 * PI; if (dy < -PI) dy += 2 * PI; this.yaw += dy * Math.min(1, dt * 14); root.rotation.y = this.yaw;
    const speed = Math.hypot(a.vx, a.vz), run = a.state === 'run' || (a.state === 'out' && speed > 0.1) ? Math.min(1, speed / 3) : 0;
    this.stride += dt * speed * 3.1; const st = this.stride, dv = this.dive = a.state === 'dive' ? Math.min(1, a.t / CFG.run.dive * 1.15) : 0;
    this.swing = a.state === 'recover' ? 1 : Math.max(0, this.swing - dt * 5);
    const wind = a.state === 'windup' ? Math.min(1, a.t / a.windupTime * 1.6) : 0, h = this.hitT < 0.9 ? Math.sin(this.hitT / 0.9 * PI) : 0;
    const jump = this.cheer && !dv ? Math.abs(Math.sin(time * 6.5 + this.cheer)) * 0.14 : 0, sway = Math.sin(time * 1.9 + a.role) * 0.006;
    // しゃがむと腰を落として前かがみになる。走るときは雪に足を取られて上下にゆれる
    b.position.set(0, lerp(0.29, HIP - 0.02, s) + sway + jump + run * (Math.abs(Math.sin(st)) * 0.07 - 0.07), lerp(0.24, 0, s) + wind * 0.07 - this.swing * 0.09);
    b.rotation.set(lerp(-0.62, -0.05, s) + wind * 0.2 - this.swing * 0.34 + h * 0.3 - run * 0.27, -wind * 0.5 + this.swing * 0.42 + run * Math.sin(st) * 0.16, h * Math.sin(this.hitT * 30) * 0.06);
    if (dv) { b.position.y = lerp(0.82, 0.24, dv ** 1.6) + Math.sin(dv * PI) * 0.22; b.position.z = dv * 0.2; b.rotation.set(lerp(-0.3, -1.12, dv), 0, 0); }
    let x = 0.36, y = lerp(0.5, 1.2, s), z = -0.33;
    if (a.state === 'grip') { const k = Math.sin(time * 22) * 0.016; x += k; y += Math.abs(k) * 1.5; }
    if (wind) { x = lerp(x, 0.4, wind); y = lerp(y, 1.8, wind); z = lerp(z, 0.26, wind); }
    const f = Math.min(1, dt * 22), p = this.bp; p.x += (x - p.x) * f; p.y += (y - p.y) * f; p.z += (z - p.z) * f;
    const has = a.hold > 0.02 && !dv, r = ballRadius(a.hold); this.ball.visible = has;
    if (has) { this.ball.position.copy(p); this.ball.scale.setScalar(r * enlarge); if (a.state === 'grip') this.ball.rotation.set(Math.sin(time * 5) * 1.2, time * 2.4, 0); }
    // 手は玉を両側からはさむ
    const [R, L] = this.hand, g = has ? r * 0.72 : 0.05, j = a.state === 'grip' ? Math.sin(time * 22) * 0.012 : 0;
    if (dv) { R.set(0.12, 0.5 - dv * 0.25, -0.75 - dv * 0.3); L.set(-0.16, 0.55 - dv * 0.3, -0.7 - dv * 0.25); }
    else if (this.cheer) { R.set(0.36, 1.98 + jump, -0.05); L.set(-0.36, 1.98 + jump, -0.05); }
    else {
      R.set(p.x + g + 0.02, p.y - g * 0.5 + j, p.z + 0.07); L.set(p.x - g - 0.03, p.y - g * 0.3 - j, p.z + 0.03);
      if (run && !has) R.set(0.3, 1.05 - Math.sin(st) * 0.12, -0.1 - Math.sin(st) * 0.3);
      if (run) L.set(-0.3, 1.05 + Math.sin(st) * 0.12, -0.1 + Math.sin(st) * 0.3);
      if (a.state === 'out' && !run) { R.set(0.27, 0.82, -0.12); L.set(-0.27, 0.82, -0.12); if (this.hitT < 1.4) { R.set(0.3, 1.5, -0.3); L.set(-0.3, 1.5, -0.3); } }
      if (wind) { R.set(p.x + 0.02, p.y - r * 0.8 - 0.02, p.z + 0.02); L.lerp(this.to.set(-0.3, 1.42, -0.5), wind); }
      if (this.swing > 0) { R.lerp(this.to.set(-0.06, 0.92, -0.58), Math.min(1, this.swing * 1.2)); L.lerp(this.to.set(-0.34, 1.0, 0.1), this.swing); }
    }
    for (let i = 0; i < 2; i++) {
      const m = this.arms[i];
      this.from.set(SH.x * m.s * 0.9, SH.y, SH.z).applyQuaternion(b.quaternion).add(b.position);
      limb(m.up, m.low, this.from, this.hand[i], ARM[0], ARM[1] + 0.06, this.pole.set(m.s * 0.75, this.cheer ? 0.1 : -0.8, 0.45));
      const l = this.legs[i], q = st + (l.s > 0 ? 0 : PI), up = run * Math.max(0, Math.cos(q)) * 0.27, fz = l.s * 0.05 * (1 - run) - Math.sin(q) * 0.36 * run;
      if (dv) { l.boot.position.set(l.s * 0.12, 0.25 + dv * 0.12, 0.75 + dv * 0.2); l.boot.rotation.set(-1.2, 0, 0); this.to.set(l.s * 0.12, 0.3 + dv * 0.1, 0.72 + dv * 0.2); }
      else { l.boot.position.set(l.s * 0.14, jump + up, fz); l.boot.rotation.set(-run * Math.max(0, Math.sin(q + 2)) * 0.6, -l.s * 0.16, 0); this.to.set(l.s * 0.14, 0.12 + jump + up, fz); }
      this.from.set(l.s * 0.105, -0.05, 0).applyQuaternion(b.quaternion).add(b.position); if (!dv) this.from.z = b.position.z;
      limb(l.up, l.low, this.from, this.to, LEG[0], LEG[1], this.pole.set(l.s * 0.3, 0, -1));
    }
  }
}
const ease = t => t * t * (3 - 2 * t);

export class View {
  constructor(canvasEl, light) {
    this.light = light; this.canvas = canvasEl; setDetail(light ? 0.55 : 1);
    const r = this.r = new T.WebGLRenderer({ canvas: canvasEl, antialias: !light, powerPreference: 'high-performance', stencil: false });
    r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 0.98;
    r.shadowMap.enabled = true; r.shadowMap.type = light ? T.PCFShadowMap : T.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;
    this.maxRatio = Math.min(window.devicePixelRatio || 1, light ? 1.5 : 2); this.minRatio = Math.min(this.maxRatio, 0.8); this.ratio = this.maxRatio;
    const s = this.scene = new T.Scene(); s.fog = new T.Fog('#cfe0ee', 18, 95);
    const sun = this.sun = new T.DirectionalLight('#ffe6bf', 3.1); sun.position.set(-8, 7.2, 4.5); sun.castShadow = true;
    const sc = sun.shadow.camera; sc.left = -9; sc.right = 9; sc.top = 7.5; sc.bottom = -7.5; sc.near = 1; sc.far = 30;
    sun.shadow.mapSize.set(light ? 1024 : 2048, light ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.025; sun.shadow.radius = 2.5; s.add(sun, sun.target);
    this.cam = new T.PerspectiveCamera(45, 1, 0.1, 130);

    const nm = snowNormal(), std = o => new T.MeshStandardMaterial(o), n2 = k => new T.Vector2(k, k);
    const mats = {
      snow: std({ vertexColors: true, roughness: 0.88, normalMap: nm, normalScale: n2(0.9) }),
      cloth: std({ vertexColors: true, normalMap: nm, normalScale: n2(0.35) }), people: {}, light,
      ball: std({ color: '#ffffff', roughness: 0.9, normalMap: nm, normalScale: n2(1.1), emissive: '#5a6f88', emissiveIntensity: 0.35 }),
      halo: new T.SpriteMaterial({ map: softDot('22,44,74', 0.95), transparent: true, depthWrite: false, fog: false, toneMapped: false }),
      ballGeo: lump(1, 20, 14, 0.2, 2.8),
    };
    // 布とヘルメットで、つやを変える
    mats.cloth.onBeforeCompile = q => {
      q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute float rough; varying float vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = rough;');
      q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vR;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vR;');
    };
    // 地面。試合場は足あと入り、外は起伏のある雪原
    const court = new T.PlaneGeometry(COURT.w, COURT.d).rotateX(-PI / 2);
    const st = F.walls.map(w => [COURT.w / 2 + w.x, COURT.d / 2 + w.z + Math.sign(w.z) * F.cover, 15, 0.75]);
    this.flat = std({ color: '#f1f6fc', roughness: 0.92, normalMap: courtNormal(COURT.w, COURT.d, light ? 40 : 72, st), normalScale: n2(1), map: canvas(4, 4, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 4, 4); }) });
    this.white = this.flat.map; this.nm = nm; this.mats = mats;
    const still = m => { m.receiveShadow = true; m.updateMatrix(); m.matrixAutoUpdate = false; s.add(m); return m; };
    still(new T.Mesh(court, this.flat));
    const field = new T.PlaneGeometry(100, 100, light ? 48 : 110, light ? 48 : 110).rotateX(-PI / 2), fp = field.attributes.position, fu = field.attributes.uv;
    for (let i = 0; i < fp.count; i++) { const x = fp.getX(i), z = fp.getZ(i); fp.setY(i, groundY(x, z) - (Math.abs(x) < 6.5 && Math.abs(z) < 11 ? 0.06 : 0.004)); fu.setXY(i, x / 2, z / 2); }
    field.computeVertexNormals(); field.setAttribute('color', new T.BufferAttribute(new Float32Array(fp.count * 3).fill(1), 3)); this.field = field;
    still(new T.Mesh(field, this.wide = std({ vertexColors: true, color: '#f1f6fc', roughness: 0.92, normalMap: nm, normalScale: n2(0.75) }))).receiveShadow = false;
    // 線は雪に色を付けたもの。かすれている
    const line = (w, d, c) => new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-PI / 2), new T.MeshStandardMaterial({ map: canvas(512, 16, (g, a, b) => { for (let i = 0; i < 2600; i++) { const v = rnd(); g.fillStyle = `rgba(${c},${0.12 + rnd() * 0.3})`; g.fillRect(rnd() * a, b / 2 + (v - 0.5) * b * (0.6 + rnd() * 0.4), 1 + rnd() * 5, 1 + rnd() * 2); } }), transparent: true, depthWrite: false, roughness: 1 }));
    const mid = line(8, 0.13, '205,70,40'); mid.position.y = 0.008; still(mid);
    for (const x of [-4, 4]) { const l = line(20, 0.12, '40,95,165'); l.position.set(x, 0.008, 0); l.rotation.y = PI / 2; still(l); }

    const wp = wallParts(light); this.wallMesh = still(new T.Mesh(merge(wp.parts), mats.snow)); this.wallMesh.castShadow = true;
    this.wallRanges = wp.ranges; this.wallPos = this.wallMesh.geometry.attributes.position.array.slice(); this.wallRows = F.walls.map(() => CFG.wall.rows);
    // 夜の灯り。使わない舞台では計算に入れない
    this.lamps = CFG.stages.night.lamps.map((l, i) => { const q = new T.SpotLight('#ffe2ad', 260, 16, 0.6, 0.55, 1.7); q.position.set(i ? 5 : -5, 6.1, l.z); q.target.position.set(l.x, 0, l.z); q.visible = false; s.add(q, q.target); return q; });
    // 走った足あとと、玉が落ちた穴。古いものから入れかえる
    this.prints = ['print', 'pit'].map((k, i) => {
      const n = (light ? [130, 40] : [260, 80])[i], m = new T.InstancedMesh(new T.PlaneGeometry(i ? 0.62 : 0.26, i ? 0.62 : 0.4).rotateX(-PI / 2), new T.MeshBasicMaterial({ map: markTexture(k), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), n);
      m.count = 0; m.frustumCulled = false; m.position.y = 0.012 + i * 0.002; s.add(m); return { m, n, at: 0 };
    });
    // 降る雪
    this.flakes = light ? 260 : 620; const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.BufferAttribute(Float32Array.from({ length: this.flakes * 3 }, () => Math.random()), 3).setUsage(T.DynamicDrawUsage));
    this.fall = new T.Points(fg, new T.PointsMaterial({ map: softDot('255,255,255', 1), size: 0.085, transparent: true, depthWrite: false, fog: false, opacity: 0.95 })); this.fall.frustumCulled = false; s.add(this.fall);

    // match.actors と同じ並び
    this.men = ['blue', 'red'].flatMap(t => [1, 2, 3].map(n => new Fighter(s, t, n, mats)));
    this.flags = [1, -1].map(side => this.makeFlag(side));
    this.flying = Array.from({ length: 8 }, () => { const g = new T.Group(), m = new T.Mesh(mats.ballGeo, mats.ball), h = new T.Sprite(mats.halo); m.castShadow = true; h.scale.setScalar(3.3); g.add(m, h); g.visible = false; s.add(g); return { g }; });
    // 前ぶれの「！」
    this.mark = new T.Mesh(merge([[cyl(0.085, 0.04, 0.3, 14), '#ff6a00', [0, 0.27, 0]], [new T.SphereGeometry(0.06, 14, 10), '#ff6a00', [0, 0, 0]]]), new T.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false }));
    this.mark.visible = false; s.add(this.mark);
    this.marks = [this.mark, this.mark.clone(), this.mark.clone()]; s.add(this.marks[1], this.marks[2]);
    // 走っていける先を示す矢じり
    const chev = canvas(64, 64, g => { g.lineWidth = 13; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(14, 42); g.lineTo(32, 22); g.lineTo(50, 42); g.stroke(); });
    this.goals = Array.from({ length: 7 }, () => { const m = new T.Sprite(new T.SpriteMaterial({ map: chev, color: '#1f7bff', transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); m.visible = false; s.add(m); return m; });
    this.you = new T.Sprite(new T.SpriteMaterial({ map: chev, color: '#ffd23e', transparent: true, depthTest: false, fog: false, toneMapped: false })); this.you.material.rotation = PI; this.you.visible = false; s.add(this.you);
    this.eyes = [0, 1].map(() => ({ x: null, z: 0, m: new T.Matrix4(), w: 1, h: 1 }));   // 0 = 自分、1 = 1対1の向かいの人
    // 雪のかけらと、舞う粉雪
    this.max = light ? 70 : 170; this.bits = []; this.puff = new T.InstancedMesh(lump(1, 6, 5, 0.7), std({ color: '#ffffff', roughness: 0.9 }), this.max);
    this.puff.frustumCulled = false; this.puff.count = 0; s.add(this.puff);
    const dust = softDot('255,255,255', 0.85);
    this.clouds = Array.from({ length: light ? 12 : 22 }, () => { const m = new T.Sprite(new T.SpriteMaterial({ map: dust, transparent: true, depthWrite: false, opacity: 0 })); m.visible = false; s.add(m); return { m, t: 9, life: 1, v: V(), s0: 0, s1: 0, a: 0 }; });
    this.nextCloud = 0;
    this.m4 = new T.Matrix4(); this.v = V(); this.shake = 0; this.slow = 0; this.avg = 16; this.half = false; this.tick = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.resize();
  }
  /** 舞台を組み立てる。前の舞台の物は捨てる */
  setStage(id) {
    if (this.stage === id) return; this.stage = id;
    const s = this.scene, L = LOOK[id], light = this.light, night = id === 'night';
    if (this.set) { this.set.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.material !== this.mats.snow) { o.material.map?.dispose(); o.material.dispose(); } } }); s.remove(this.set); s.background.dispose(); this.envRT.dispose(); }
    const sky = skyTexture(id), pm = new T.PMREMGenerator(this.r); s.background = sky; this.envRT = pm.fromEquirectangular(sky); s.environment = this.envRT.texture; pm.dispose();
    s.environmentIntensity = L.env; s.fog.color.set(L.fog[0]); s.fog.near = L.fog[1]; s.fog.far = L.fog[2]; if (id === 'park') { s.background.dispose(); s.background = new T.Color(L.fog[0]); s.background.dispose = () => {}; }
    this.r.toneMappingExposure = L.exp; this.sun.color.set(L.sun[0]); this.sun.intensity = L.sun[1]; this.sunY = L.sun[2]; this.lamps.forEach(q => { q.visible = night; });
    if (this.flat.map !== this.white) this.flat.map.dispose(); this.flat.map = id === 'lot' ? mudTexture(COURT.w, COURT.d) : this.white;
    this.flat.color.set(L.ground); this.wide.color.set(L.ground); this.flat.roughness = this.wide.roughness = id === 'lot' ? 0.6 : 0.92;
    const fp = this.field.attributes.position, fc = this.field.attributes.color, a = new T.Color('#f0f4f8'), b = new T.Color('#7d6a4c'), c = new T.Color();
    for (let i = 0; i < fp.count; i++) { if (id === 'lot') c.copy(a).lerp(b, thaw(fp.getX(i), fp.getZ(i)) * 0.9); else c.set('#ffffff'); fc.setXYZ(i, c.r, c.g, c.b); } fc.needsUpdate = true;
    this.mats.ball.emissiveIntensity = night ? 1.5 : 0.35;
    const g = this.set = new T.Group(), still = m => { m.updateMatrix(); m.matrixAutoUpdate = false; g.add(m); return m; }, std = o => new T.MeshStandardMaterial(o);
    const treeSnow = [], snow = id === 'yard' ? yardSnow() : [], solid = id === 'yard' ? solidScenery() : [], glow = [];
    if (id === 'park') parkProps(snow, solid, glow); if (id === 'lot') lotProps(snow, solid, glow); if (night) nightProps(snow, solid, glow);
    trees(TREES[id], treeSnow, solid, light, id === 'lot' ? 0.25 : 0.86);
    still(new T.Mesh(merge([...snow, ...treeSnow]), std({ vertexColors: true, roughness: 0.92, normalMap: this.nm, normalScale: new T.Vector2(0.7, 0.7) })));
    still(new T.Mesh(merge(solid), std({ vertexColors: true, roughness: 0.92, side: id === 'lot' ? T.DoubleSide : 0 })));
    if (glow.length) still(new T.Mesh(merge(glow), new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false })));
    if (id === 'yard') { const school = new T.Mesh(new T.PlaneGeometry(26.4, 10), std({ map: schoolTexture(), roughness: 0.9, envMapIntensity: 1.5 })); school.position.set(-1.5, 5, -33.3); still(school); }
    if (id !== 'park') { const hills = new T.Mesh(new T.PlaneGeometry(230, 26), new T.MeshBasicMaterial({ map: hillsTexture(id), transparent: true, fog: false, toneMapped: false })); hills.position.set(0, 9, -78); still(hills); }
    s.add(g); this.fallAmount = L.fall; this.fall.visible = L.fall > 0; this.fall.geometry.setDrawRange(0, Math.round(this.flakes * L.fall));
    this.r.compile(s, this.cam);
  }
  /** 地面に跡を付ける。kind 0 = 足、1 = 穴 */
  print(kind, x, z, a = Math.random() * 6) {
    const p = this.prints[kind]; this.m4.makeRotationY(a).setPosition(x, 0, z); p.m.setMatrixAt(p.at, this.m4); p.at = (p.at + 1) % p.n; p.m.count = Math.min(p.n, p.m.count + 1); p.m.instanceMatrix.needsUpdate = true;
  }
  /** 壁の、残っている段だけを見せる */
  setWall(i, rows) {
    if (this.wallRows[i] === rows) return; this.wallRows[i] = rows;
    const at = this.wallMesh.geometry.attributes.position, arr = at.array;
    this.wallRanges[i].forEach(([a, b], k) => { const n = this.wallRanges[i].length, keep = k < Math.ceil(rows / CFG.wall.rows * n); if (keep) arr.set(this.wallPos.subarray(a * 3, b * 3), a * 3); else arr.fill(-9, a * 3, b * 3); });
    at.needsUpdate = true;
  }
  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight; this.w = w; this.h = h;
    this.r.setPixelRatio(this.ratio); this.r.setSize(w, h, false);
    this.cam.aspect = w / h; this.cam.fov = 44; this.cam.updateProjectionMatrix();
  }
  /** 遅い端末では、影の更新を半分、降る雪を減らす、の順に試し、最後に画面の細かさを下げて動きを優先する */
  adapt(ms) {
    if (ms > 120) return;
    this.avg += (ms - this.avg) * 0.05; this.slow = this.avg > 20 ? this.slow + 1 : 0;
    if (this.slow < 30) return;
    this.slow = 0; this.avg = 16;
    if (!this.half) this.half = true;
    else if (this.fall.visible && this.fall.geometry.drawRange.count > this.flakes * 0.4) this.fall.geometry.setDrawRange(0, Math.round(this.flakes * 0.35));
    else if (this.ratio > this.minRatio) { this.ratio = Math.max(this.minRatio, this.ratio - 0.25); this.resize(); }
  }
  cloud(x, y, z, s0, s1, a, life, vx = 0, vy = 0, vz = 0) {
    const c = this.clouds[this.nextCloud = (this.nextCloud + 1) % this.clouds.length];
    c.t = 0; c.life = life; c.s0 = s0; c.s1 = s1; c.a = a; c.v.set(vx, vy, vz); c.m.position.set(x, y, z);
  }
  burst(x, y, z, n, power, dirZ = 0) {
    if (n > 5) for (let i = 0, k = Math.min(9, 2 + n / 9); i < k; i++) { const q = power * 0.28; this.cloud(x + (Math.random() - 0.5) * 0.2, y + (Math.random() - 0.4) * 0.3, z, 0.12, 0.35 + power * 0.22, 0.75, 0.7 + Math.random() * 0.5, (Math.random() - 0.5) * q * 2, Math.random() * q * 0.8, (Math.random() - 0.5) * q + dirZ * 0.5); }
    if (this.light) n = Math.ceil(n * 0.5);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, p = power * (0.3 + Math.random() * 0.7);
      this.bits.push({ x, y, z, vx: Math.cos(a) * p, vy: Math.random() * p + 0.5, vz: Math.sin(a) * p + dirZ, s: 0.01 + Math.random() ** 2 * 0.045, t: 0, life: 0.7 + Math.random() * 0.6 });
    }
    if (this.bits.length > this.max) this.bits.splice(0, this.bits.length - this.max);
  }
  /** その人から見た画面の中の位置。向かいの人の分も、その人にとっての上を上とする */
  project(x, y, z, eye = 0) { const e = this.eyes[eye]; this.v.set(x, y, z).applyMatrix4(e.m); return [(this.v.x + 1) / 2 * e.w, (1 - this.v.y) / 2 * e.h]; }
  makeFlag(side) {
    const g = new T.Group(), c = side > 0 ? '#1c5fc8' : '#c4231e';
    const pole = new T.Mesh(merge([[cyl(0.028, 0.034, 2.3, 10), '#d9dde0', [0, 1.15, 0], , , 1, 0.35], [new T.SphereGeometry(0.05, 12, 9), '#e9b62c', [0, 2.32, 0], , , 1, 0.3], [lump(0.36, 16, 10, 0.5), '#f4f8fd', [0, 0, 0], , [1, 0.55, 1]]]), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));
    const cloth = new T.Mesh(new T.PlaneGeometry(1.05, 0.68, 10, 3).translate(0.525, 0, 0), new T.MeshStandardMaterial({ color: c, roughness: 0.8, side: T.DoubleSide }));
    cloth.position.y = 1.93; pole.castShadow = cloth.castShadow = true; g.add(pole, cloth); g.position.set(0, 0, -side * -F.flagZ); this.scene.add(g);
    return { g, cloth, side };
  }
  reset() {
    this.bits = []; for (const f of this.men) { f.setSnow(0); f.cheer = 0; f.hitT = 9; f.yaw = null; f.swing = 0; }
    for (const f of this.flags) { f.g.position.set(0, 0, f.side * F.flagZ); f.g.rotation.set(0, 0, 0); }
    this.prints.forEach(p => { p.m.count = 0; p.at = 0; }); F.walls.forEach((w, i) => this.setWall(i, CFG.wall.rows));
    this.eyes.forEach(e => { e.x = null; });
  }
  /** 負けた試合の続きへ戻る。生きている人の雪を落とし、旗を立て直す */
  revive(match) {
    for (const a of match.actors) { const f = this.men[a.no]; f.cheer = 0; if (a.alive) { f.setSnow(0); f.hitT = 9; } }
    for (const f of this.flags) { f.g.position.set(0, 0, f.side * F.flagZ); f.g.rotation.set(0, 0, 0); }
  }
  man(match, a) { return this.men[a.no]; }
  draw(match, time, dt, ui = {}) {
    this.noFlag = !!match.stock; const over = match.over, duo = !!(ui.duel && match.rival);
    this.men.forEach((f, i) => { f.root.visible = match.actors.some(a => a.no === i); });
    match.actors.forEach(a => {
      const f = this.men[a.no]; f.update(a, time, dt, a.team < 0 || match.rival ? 1.25 : 1);
      if ((f.breath -= dt) < 0) { f.breath = 2.2 + Math.random(); if (a.stance > 0.8 && a.state !== 'dive') this.cloud(a.x - Math.sin(a.face) * 0.25, 1.55, a.z - Math.cos(a.face) * 0.25, 0.05, 0.42, 0.28, 1.1, 0.12, 0.12, -a.team * 0.3); }
      if (a.state === 'run' && (f.puffAt = (f.puffAt || 0) - dt) < 0) { f.puffAt = 0.13; this.burst(a.x, 0.06, a.z, 3, 0.8); }
      if ((a.state === 'run' || (a.state === 'out' && Math.hypot(a.vx, a.vz) > 0.1)) && (f.stepAt = (f.stepAt || 0) - dt) < 0) { f.stepAt = a.state === 'run' ? 0.17 : 0.28; f.foot = -(f.foot || 1); this.print(0, a.x + Math.cos(a.face) * 0.13 * f.foot, a.z - Math.sin(a.face) * 0.13 * f.foot, a.face + f.foot * 0.12); }
    });
    this.flying.forEach(({ g }, i) => { const b = match.balls[i]; g.visible = !!b; if (b) { g.position.set(b.x, b.y, b.z); g.scale.setScalar(b.r); g.rotation.x = time * 9; } });
    // 旗。風になびき、取った人の手についていく
    for (const f of this.flags) {
      const p = f.cloth.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(x * 5 - time * 6 + f.side) * 0.11 * x); } p.needsUpdate = true; f.cloth.geometry.computeVertexNormals();
      const d = match.actors.find(a => a.state === 'dive' && a.team === -f.side);
      if (d && d.t > CFG.run.dive * 0.7) { const q = Math.min(1, (d.t - CFG.run.dive * 0.7) * 4), y = d.face; f.g.position.set(d.x - Math.sin(y) * 0.95 + Math.cos(y) * 0.12, 0.05 * q, d.z - Math.cos(y) * 0.95); f.g.rotation.set(-0.3 * q * d.team, 0, 0.35 * q * d.team); }
    }
    let n = 0; this.bits = this.bits.filter(b => (b.t += dt) < b.life);
    for (const b of this.bits) {
      b.vy -= 7 * dt; b.vx *= 0.97; b.vz *= 0.97; b.x += b.vx * dt; b.y = Math.max(0.01, b.y + b.vy * dt); b.z += b.vz * dt;
      const q = b.s * (1 - (b.t / b.life) ** 4); this.m4.makeScale(q, q, q).setPosition(b.x, b.y, b.z); this.puff.setMatrixAt(n++, this.m4);
    }
    this.puff.count = n; this.puff.visible = n > 0; if (n) this.puff.instanceMatrix.needsUpdate = true;
    for (const c of this.clouds) {
      c.t += dt; const u = c.t / c.life; c.m.visible = u < 1; if (u >= 1) continue;
      c.m.position.addScaledVector(c.v, dt); c.v.multiplyScalar(0.965); c.m.scale.setScalar(lerp(c.s0, c.s1, Math.sqrt(u))); c.m.material.opacity = c.a * (1 - u) ** 1.4;
    }
    // 降る雪。横風に乗って流れる
    if (this.fall.visible) {
      const p = this.fall.geometry.attributes.position, q = p.array, n = this.fall.geometry.drawRange.count, wx = (match.wind || 0) * 3.4 * dt / 13, fy = (this.stage === 'park' ? 2.1 : 0.8) * dt / 8;
      for (let i = 0; i < n; i++) { const j = i * 3; q[j] = (q[j] + wx * (0.7 + (i % 7) * 0.1) + Math.sin(time * 1.3 + i) * 0.0004 + 1) % 1; q[j + 1] = (q[j + 1] - fy * (0.7 + (i % 5) * 0.15) + 1) % 1; }
      p.needsUpdate = true; this.fall.scale.set(13, 8, 19);
    }
    this.shake = this.calm || duo ? 0 : Math.max(0, this.shake - dt * 2.5);
    // 影は、1対1のときは両方の陣が入る広さで1回だけ計算する
    const sc = this.sun.shadow.camera, reach = duo ? 13 : 7.5; if (sc.top !== reach) { sc.top = reach; sc.bottom = -reach; sc.updateProjectionMatrix(); }
    this.follow(0, match.me, dt); if (duo) this.follow(1, match.rival, dt);
    const tz = duo ? 0 : Math.round((this.eyes[0].z - 5) * 4) / 4; this.sun.target.position.set(0, 0, tz); this.sun.position.set(-8, this.sunY, tz + 4.5);
    if (!this.half || ++this.tick % 2) this.r.shadowMap.needsUpdate = true;
    this.r.setScissorTest(duo);
    if (!duo) return this.look(0, match, match.me, time, ui, 0, 0, this.w, this.h);
    // 並んで遊ぶPCは左右、向かい合うスマホは上下に分け、上の人の分は逆さに描く。y は下から
    const w = Math.floor(this.w / 2), h = Math.floor(this.h / 2);
    if (ui.beside) { this.look(1, match, match.rival, time, ui, 0, 0, w, this.h); this.look(0, match, match.me, time, ui, w, 0, this.w - w, this.h); }
    else { this.look(0, match, match.me, time, ui, 0, 0, this.w, h); this.look(1, match, match.rival, time, ui, 0, h, this.w, this.h - h, true); }
  }
  follow(i, a, dt) {
    const e = this.eyes[i]; if (e.x === null) { e.x = a.x; e.z = a.z; }
    const k = 1 - Math.exp(-dt * 4.5); e.x += (a.x - e.x) * k; e.z += (a.z - e.z) * k;
  }
  /** me の後ろ上から見た景色を、画面の決まった場所に描く */
  look(i, match, me, time, ui, x, y, w, h, flip) {
    const e = this.eyes[i], s = me.team, c = this.cam, over = match.over, k = this.shake * 0.12;
    c.aspect = w / h; c.updateProjectionMatrix();
    c.position.set(e.x * 0.72 + 0.35 * s + Math.sin(time * 60) * k, 3.3 + Math.cos(time * 47) * k, e.z + 4.7 * s); c.lookAt(e.x * 0.5, 0.55, e.z - 6.5 * s);
    c.updateMatrixWorld(); e.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); e.w = w; e.h = h;
    if (flip) c.rotateZ(PI);
    this.set.rotation.y = s > 0 ? 0 : PI;      // 相手の側から見ても、舞台の景色が奥に来るようにする
    this.fall.position.set(e.x - 6.5, 0, s > 0 ? e.z - 16 : e.z - 3);
    // 前ぶれの「！」。構えた相手の横に出す
    const wind = match.actors.filter(a => a.team !== s && a.state === 'windup');
    this.marks.forEach((m, j) => { const a = wind[j]; m.visible = !!a; if (a) { m.scale.setScalar(Math.max(1, Math.abs(c.position.z - a.z) / 11)); m.position.set(a.x + 0.45 * s, 1.75 + Math.sin(time * 30) * 0.02, a.z); } });
    const opt = ui.goals && me.state === 'hide' && !over ? match.options(me).filter(o => o.to === 'flag' || (me.z - o.z) * s > 1) : [];
    this.goals.forEach((m, j) => { const o = opt[j]; m.visible = !!o; if (o) { const fl = o.to === 'flag', d = Math.abs(c.position.z - o.z) / 9; m.material.color.set(fl ? '#ff5a1f' : '#1f7bff'); m.material.opacity = fl ? 1 : 0.8; m.material.rotation = flip ? PI : 0; m.scale.setScalar((fl ? 0.6 : 0.36) * Math.max(0.8, d)); m.position.set(o.x, (fl ? 2.75 : 1.35) + Math.abs(Math.sin(time * 4)) * 0.12, fl ? o.z : F.walls[o.to].z); } });
    this.you.visible = !!ui.play && !over && me.alive; this.you.material.rotation = flip ? 0 : PI; this.you.position.set(me.x, lerp(1.35, 2.12, me.stance), me.z); this.you.scale.setScalar(0.24);
    // 旗のない勝負では出さない。自分の旗がカメラの前に来て視界をふさぐときも隠す
    this.flags.forEach(f => { f.g.visible = !match.stock && (f.side !== s || c.position.z * s < F.flagZ - 0.5); });
    this.r.setViewport(x, y, w, h); if (this.r.getScissorTest()) this.r.setScissor(x, y, w, h);
    this.r.render(this.scene, c);
  }
  /** 決着の瞬間を、画面の大きさによらず同じ細かさで、正面の低い位置から撮る。同じフレームの中で写し取る */
  snap(who) {
    const night = this.stage === 'night', glow = this.sun.intensity;
    const c = this.cam, dive = who.state === 'dive', cheer = !dive && !!this.men[who.no].cheer, d = dive ? 3.5 : cheer ? 3.3 : 2.5, f = who.face;
    const hide = [...this.goals, ...this.marks, this.you], was = hide.map(m => m.visible); hide.forEach(m => { m.visible = false; });
    const px = who.x - Math.sin(f) * (d + (dive ? 0.5 : 0)) - Math.cos(f) * 0.95, pz = who.z - Math.cos(f) * (d + (dive ? 0.5 : 0)) + Math.sin(f) * 0.95;
    c.position.set(px, dive ? 0.62 : 1.45, pz); c.lookAt(who.x - Math.sin(f) * (dive ? 0.6 : 0), dive ? 0.78 : cheer ? 1.5 : 1.3, who.z - Math.cos(f) * (dive ? 0.6 : 0));
    this.r.setScissorTest(false); this.r.setPixelRatio(1); this.r.setSize(1080, 810, false); this.set.rotation.y = 0; c.aspect = 4 / 3; c.fov = 26; c.updateProjectionMatrix();
    this.sun.target.position.z = who.z; this.sun.position.z = who.z + 4.5; if (night) { this.sun.position.set(c.position.x - Math.cos(f) * 2.5, 4.2, c.position.z + Math.sin(f) * 2.5); this.sun.intensity = 2.6; }   // 夜の写真はフラッシュをたく
    this.r.shadowMap.needsUpdate = true;
    this.flags.forEach(q => { q.g.visible = !this.noFlag; });
    this.r.render(this.scene, c);
    const o = document.createElement('canvas'); o.width = 1080; o.height = 810; o.getContext('2d').drawImage(this.canvas, 0, 0);
    this.sun.intensity = glow; this.resize(); hide.forEach((m, i) => { m.visible = was[i]; });
    return o.toDataURL('image/jpeg', 0.86);
  }
}
