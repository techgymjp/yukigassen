// 形と模様を計算で作る道具。画像ファイルは使わない。
import * as T from '../vendor/three.slim.js';

let seed = 7;
export const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
export const lerp = (a, b, t) => a + (b - a) * t;

const hash = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };
const ease = t => t * t * (3 - 2 * t);
/** なめらかな乱れ。0〜1 */
export function noise(x, y, z = 0) {
  const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z), u = ease(x - a), v = ease(y - b), w = ease(z - c);
  const f = k => lerp(lerp(hash(a, b, k), hash(a + 1, b, k), u), lerp(hash(a, b + 1, k), hash(a + 1, b + 1, k), u), v);
  return lerp(f(c), f(c + 1), w);
}

// 形の細かさ。スマホでは減らす
let detail = 1;
export const setDetail = d => { detail = d; };
const cut = n => Math.max(5, Math.round(n * detail));
export const capsule = (r, l) => new T.CapsuleGeometry(r, l, detail < 1 ? 2 : 3, detail < 1 ? 5 : 7);
export const torus = (r, t, a, b) => new T.TorusGeometry(r, t, cut(a), cut(b));

const V = (x, y, z) => new T.Vector3(x, y, z);
/** 部品をまとめて1つの形にする。部品 = [形, 色, 位置, 回転, 拡大, 模様の細かさ, つやの無さ] */
export function merge(parts) {
  let n = 0;
  const list = parts.map(([geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], uv = 1, rough = 0.75]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new T.Matrix4().compose(V(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), V(...s)));
    n += g.attributes.position.count;
    return [g, new T.Color(color), uv, rough];
  });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uvs = new Float32Array(n * 2), ro = new Float32Array(n);
  let o = 0;
  for (const [g, c, k, q] of list) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, m = P.length / 3;
    pos.set(P, o * 3); nor.set(N, o * 3); ro.fill(q, o, o + m);
    for (let i = 0; i < m; i++) {
      col[(o + i) * 3] = c.r; col[(o + i) * 3 + 1] = c.g; col[(o + i) * 3 + 2] = c.b;
      // 面ごとに同じ向きから模様を当てる
      const t = i - i % 3, ax = Math.abs(N[t * 3]), ay = Math.abs(N[t * 3 + 1]), az = Math.abs(N[t * 3 + 2]);
      const [a, b] = ay > ax && ay > az ? [0, 2] : ax > az ? [2, 1] : [0, 1];
      uvs[(o + i) * 2] = P[i * 3 + a] * k; uvs[(o + i) * 2 + 1] = P[i * 3 + b] * k;
    }
    o += m;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3));
  g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('uv', new T.BufferAttribute(uvs, 2)); g.setAttribute('rough', new T.BufferAttribute(ro, 1));
  return g;
}

/** 関節ごとの形を1つにまとめる。描く回数が1人1回で済む */
export function skin(list) {
  const n = list.reduce((a, g) => a + g.attributes.position.count, 0), out = new T.BufferGeometry();
  for (const [name, k] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2], ['rough', 1]]) {
    const arr = new Float32Array(n * k); let o = 0;
    for (const g of list) { arr.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
    out.setAttribute(name, new T.BufferAttribute(arr, k));
  }
  const idx = new Uint8Array(n * 4), wt = new Float32Array(n * 4); let o = 0;
  list.forEach((g, b) => { for (let i = 0; i < g.attributes.position.count; i++, o++) { idx[o * 4] = b; wt[o * 4] = 1; } });
  out.setAttribute('skinIndex', new T.BufferAttribute(idx, 4)); out.setAttribute('skinWeight', new T.BufferAttribute(wt, 4));
  return out;
}

/** 角が丸く、表面がでこぼこした箱 */
export function softBox(w, h, d, r, seg, bump = 0, off = 0) {
  seg = Math.max(2, Math.round(seg * detail));
  const g = new T.BoxGeometry(w, h, d, seg, seg, seg), p = g.attributes.position, n = g.attributes.normal, v = V(0, 0, 0), c = V(0, 0, 0);
  const cl = (x, m) => Math.max(-m, Math.min(m, x));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); c.set(cl(v.x, w / 2 - r), cl(v.y, h / 2 - r), cl(v.z, d / 2 - r));
    v.sub(c).normalize(); n.setXYZ(i, v.x, v.y, v.z);
    const k = r + (noise(c.x * 6 + v.x + off, c.y * 6 + v.y, c.z * 6 + v.z) - 0.5) * bump;
    p.setXYZ(i, c.x + v.x * k, c.y + v.y * k, c.z + v.z * k);
  }
  return g;
}
/** でこぼこした玉 */
export function lump(r, a, b, bump, freq = 2.2, off = 0) {
  a = cut(a); b = Math.max(3, Math.round(b * detail));
  const g = new T.SphereGeometry(1, a, b), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = r * (1 + (noise(x * freq + off + 9, y * freq + 9, z * freq + 9) - 0.5) * bump);
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  // 継ぎ目の線を消す
  const n = g.attributes.normal;
  for (let j = 0; j <= b; j++) { const s = j * (a + 1), e = s + a, v = V(n.getX(s) + n.getX(e), n.getY(s) + n.getY(e), n.getZ(s) + n.getZ(e)).normalize(); n.setXYZ(s, v.x, v.y, v.z); n.setXYZ(e, v.x, v.y, v.z); }
  return g;
}
/** 半径の並びを回して作る筒 */
export const lathe = (pts, seg = 20) => new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), cut(seg));

// ---- 模様 ----
const SIZE = 256, tile = new Float32Array(SIZE * SIZE);
function buildTile() {
  // 端がつながる雪のざらつき
  for (const [cells, amp] of [[4, 0.42], [9, 0.26], [21, 0.17], [48, 0.12], [101, 0.09]]) {
    const grid = Float32Array.from({ length: cells * cells }, rnd);
    for (let y = 0; y < SIZE; y++) {
      const gy = y / SIZE * cells, y0 = gy | 0, v = ease(gy - y0), r0 = y0 * cells, r1 = ((y0 + 1) % cells) * cells;
      for (let x = 0; x < SIZE; x++) {
        const gx = x / SIZE * cells, x0 = gx | 0, u = ease(gx - x0), x1 = (x0 + 1) % cells;
        tile[y * SIZE + x] += amp * lerp(lerp(grid[r0 + x0], grid[r0 + x1], u), lerp(grid[r1 + x0], grid[r1 + x1], u), v);
      }
    }
  }
}
function toNormal(h, w, ht, strength, wrap) {
  const out = new Uint8Array(w * ht * 4);
  for (let y = 0; y < ht; y++) for (let x = 0; x < w; x++) {
    const xl = x ? x - 1 : wrap ? w - 1 : 0, xr = x < w - 1 ? x + 1 : wrap ? 0 : x, yu = y ? y - 1 : wrap ? ht - 1 : 0, yd = y < ht - 1 ? y + 1 : wrap ? 0 : y;
    const dx = (h[y * w + xl] - h[y * w + xr]) * strength, dy = (h[yu * w + x] - h[yd * w + x]) * strength, l = 127.5 / Math.sqrt(dx * dx + dy * dy + 1), i = (y * w + x) * 4;
    out[i] = 127.5 + dx * l; out[i + 1] = 127.5 + dy * l; out[i + 2] = 127.5 + l; out[i + 3] = 255;
  }
  const t = new T.DataTexture(out, w, ht);
  t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
export function snowNormal() {
  buildTile();
  const t = toNormal(tile, SIZE, SIZE, 5, true); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}
/** 踏み荒らされた校庭。幅 w、奥行き d（m）に px/m の細かさで足あとを刻む */
export function courtNormal(w, d, res, stations) {
  const W = Math.round(w * res), H = Math.round(d * res), h = new Float32Array(W * H), k = SIZE / res / 2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) h[y * W + x] = tile[((y * k) & 255) * SIZE + ((x * k) & 255)] * 0.055;
  const stamp = (px, pz, dir, depth) => {
    const c = Math.cos(dir), s = Math.sin(dir), R = 0.26;
    for (let y = Math.max(0, (pz - R) * res | 0); y < Math.min(H, (pz + R) * res); y++) for (let x = Math.max(0, (px - R) * res | 0); x < Math.min(W, (px + R) * res); x++) {
      const dx = x / res - px, dz = y / res - pz, u = dx * c - dz * s, v = dx * s + dz * c, e = Math.hypot(u / 0.062, v / 0.155);
      if (e < 1) h[y * W + x] -= depth * Math.min(1, (1 - e) * 4) * (0.85 + 0.15 * Math.sign(Math.sin(v * 150)));
      else if (e < 1.5) h[y * W + x] += depth * 0.3 * Math.sin((e - 1) * 6.28);
    }
  };
  // 持ち場のまわりと、そこへ歩いてきた跡
  for (const [sx, sz, n, r] of stations) for (let i = 0; i < n; i++) { const a = rnd() * 6.28, q = Math.sqrt(rnd()) * r; stamp(sx + Math.cos(a) * q, sz + Math.sin(a) * q * 0.7, rnd() * 6.28, 0.03 + rnd() * 0.02); }
  for (let t = 0; t < 7; t++) {
    let x = rnd() * w, z = rnd() * d, a = rnd() * 6.28;
    for (let i = 0; i < 22; i++) { const o = i % 2 ? 0.1 : -0.1; stamp(x + Math.cos(a) * o, z - Math.sin(a) * o, a, 0.045); x += Math.sin(a) * 0.36; z += Math.cos(a) * 0.36; a += (rnd() - 0.5) * 0.25; }
  }
  return toNormal(h, W, H, res * 1.1, false);
}
export function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
const grad = (g, y0, y1, stops) => { const a = g.createLinearGradient(0, y0, 0, y1); stops.forEach(([p, c]) => a.addColorStop(p, c)); return a; };
const SKY = {
  yard: { top: ['#2f6fb8', '#6fa8dc', '#bcd9ee', '#dcebf5'], low: ['#dfe9f3', '#c4d4e6'], clouds: 46, puff: 0.2 },
  park: { top: ['#8c9cac', '#a3b1bf', '#bcc7d1', '#c9d2da'], low: ['#cbd4dc', '#aebac6'], clouds: 90, puff: 0.12 },
  lot: { top: ['#5f97c9', '#93bcdc', '#dfe0d2', '#f2e6cf'], low: ['#e4dccb', '#b9b09c'], clouds: 60, puff: 0.24 },
  night: { top: ['#04070f', '#0a1326', '#142342', '#1d3157'], low: ['#1b2a48', '#0c1526'], clouds: 10, puff: 0.03, stars: 520 },
};
export const skyTexture = kind => {
  const K = SKY[kind];
  const t = canvas(1024, 512, (g, w, h) => {
    g.fillStyle = grad(g, 0, h / 2, [[0, K.top[0]], [0.55, K.top[1]], [0.9, K.top[2]], [1, K.top[3]]]); g.fillRect(0, 0, w, h / 2);
    g.fillStyle = grad(g, h / 2, h, [[0, K.low[0]], [1, K.low[1]]]); g.fillRect(0, h / 2, w, h / 2);
    for (let i = 0; i < (K.stars || 0); i++) { g.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.75})`; const q = rnd() < 0.1 ? 1.6 : 0.8; g.fillRect(rnd() * w, rnd() * h * 0.47, q, q); }
    for (let i = 0; i < K.clouds; i++) {               // 薄い雲
      const x = rnd() * w, y = h * (0.27 + rnd() * 0.19), L = 40 + rnd() * 110;
      for (let k = 0; k < 12; k++) { const r = 8 + rnd() * 16, a = x + (rnd() - 0.5) * L, b = y + (rnd() - 0.5) * 9, q = g.createRadialGradient(a, b, 0, a, b, r); q.addColorStop(0, `rgba(255,255,255,${K.puff})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(a - r, b - r, r * 2, r * 2); }
    }
  });
  t.mapping = T.EquirectangularReflectionMapping; return t;
};
const HILL = { yard: ['#e6eef7', '#a9c1da', '#8fa7b9', '#b4c8d8'], lot: ['#dfe6ea', '#b7c2c4', '#8f9a8c', '#c3c8b8'], night: ['#26395c', '#16233d', '#0d1729', '#16233d'] };
export const hillsTexture = kind => canvas(1024, 256, (g, w, h) => {
  for (const [base, amp, top, low, f, sn] of [[0.5, 0.75, HILL[kind][0], HILL[kind][1], 3.1, 1], [0.25, 0.42, HILL[kind][2], HILL[kind][3], 7, 0]]) {
    const at = x => h - h * (base * 0.6 + amp * (noise(x / w * f * 2 + sn * 31, 3) * 0.6 + noise(x / w * f * 6, 8 + sn) * 0.25 + noise(x / w * f * 22, 5) * 0.1) * 0.75);
    g.fillStyle = grad(g, h * 0.15, h, [[0, top], [1, low]]); g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 2) g.lineTo(x, at(x)); g.lineTo(w, h); g.fill();
    // 斜面の影と林
    for (let i = 0; i < (sn ? 500 : 1500); i++) { const x = rnd() * w, y0 = at(x), y = y0 + rnd() * (h - y0); g.strokeStyle = sn ? 'rgba(92,124,160,.2)' : `rgba(52,74,82,${0.1 + rnd() * 0.25})`; g.lineWidth = sn ? 2.5 : 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (sn ? 5 + rnd() * 9 : 0), y + 4 + rnd() * (sn ? 16 : 5)); g.stroke(); }
  }
});
/** 校舎の正面。窓、カーテン、ひび、雨だれ */
export const schoolTexture = () => canvas(1024, 512, (g, w, h) => {
  g.fillStyle = grad(g, 0, h, [[0, '#efebe1'], [1, '#e2dccf']]); g.fillRect(0, 0, w, h);
  for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '90,82,68' : '255,252,240'},${rnd() * 0.09})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3); }
  const F = 3, N = 9, fh = h / F, cw = w / N;
  for (let f = 0; f < F; f++) {
    g.fillStyle = 'rgba(85,78,66,.28)'; g.fillRect(0, f * fh + 2, w, 3); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(0, f * fh + 5, w, 2);
    for (let i = 0; i < N; i++) {
      const x = i * cw + 11, y = f * fh + 34, ww = cw - 22, wh = fh - 72;
      g.fillStyle = '#5d6165'; g.fillRect(x - 4, y - 4, ww + 8, wh + 8);
      for (let k = 0; k < 4; k++) {
        const px = x + k * ww / 4 + 1.5, pw = ww / 4 - 3, dark = rnd();
        g.fillStyle = grad(g, y, y + wh, dark < 0.35 ? [[0, '#7f9db8'], [1, '#42586c']] : [[0, '#a7c4db'], [0.45, '#5f7c95'], [1, '#33475a']]); g.fillRect(px, y, pw, wh * 0.28); g.fillRect(px, y + wh * 0.31, pw, wh * 0.69);
        if (rnd() < 0.4) { g.fillStyle = 'rgba(236,229,208,.72)'; g.fillRect(px, y + wh * 0.31, pw * (0.4 + rnd() * 0.6), wh * 0.69); }
        g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.moveTo(px, y + wh * 0.8); g.lineTo(px + pw, y + wh * 0.4); g.lineTo(px + pw, y + wh * 0.6); g.lineTo(px, y + wh); g.fill();
      }
      g.fillStyle = '#eef4fb'; g.fillRect(x - 7, y + wh + 3, ww + 14, 5);      // 窓の下に積もった雪
      g.fillStyle = 'rgba(70,64,54,.3)'; g.fillRect(x - 7, y + wh + 8, ww + 14, 2);
      for (let k = 0; k < 5; k++) { g.fillStyle = grad(g, y + wh + 10, y + wh + 34, [[0, 'rgba(80,72,58,.25)'], [1, 'rgba(80,72,58,0)']]); g.fillRect(x + rnd() * ww, y + wh + 10, 1 + rnd() * 3, 24); }
    }
  }
});
/** 春先の、土がのぞく雪。w×d m、中心が原点 */
export const thaw = (x, z) => Math.max(0, Math.min(1, (noise(x * 0.55 + 20, z * 0.55 + 20) * 0.65 + noise(x * 2.1 + 3, z * 2.1 + 3) * 0.25 + noise(x * 7, z * 7) * 0.1 - 0.56) * 9));
export const mudTexture = (w, d) => canvas(384, Math.round(384 * d / w), (g, a, b) => {
  const im = g.createImageData(a, b);
  for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) {
    const k = thaw((x / a - 0.5) * w, (y / b - 0.5) * d), n = noise(x * 0.31, y * 0.31) * 0.6 + noise(x * 0.9, y * 0.9) * 0.4, i = (y * a + x) * 4, edge = k * (1 - k) * 60;
    const grass = n > 0.6 ? 1 : 0;
    im.data[i] = lerp(240 - edge, 96 + n * 44 + grass * 8, k); im.data[i + 1] = lerp(244 - edge * 0.8, 76 + n * 36 + grass * 26, k); im.data[i + 2] = lerp(248 - edge * 0.5, 54 + n * 26 - grass * 6, k); im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
});
/** 雪の上に残る跡。print = 靴、pit = 玉が当たった穴 */
export const markTexture = kind => canvas(64, 64, g => {
  const oval = (x, y, a, b, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 6.3); g.fill(); };
  if (kind === 'print') { oval(33, 33, 13, 27, 'rgba(255,255,255,.55)'); oval(32, 23, 10.5, 15, 'rgba(92,124,168,.62)'); oval(32, 48, 8.5, 9.5, 'rgba(92,124,168,.62)'); g.fillStyle = 'rgba(60,90,135,.4)'; for (let y = 12; y < 54; y += 5) g.fillRect(24, y, 16, 2); }
  else { oval(33, 33, 28, 28, 'rgba(255,255,255,.5)'); for (const [q, a] of [[22, .2], [17, .25], [11, .3]]) oval(31, 31, q, q, `rgba(82,116,164,${a})`); for (let i = 0; i < 26; i++) { const a = rnd() * 6.3, q = 22 + rnd() * 9; oval(32 + Math.cos(a) * q, 32 + Math.sin(a) * q, 1.6, 1.6, 'rgba(255,255,255,.8)'); } }
});
export const softDot = (rgb, a) => canvas(64, 64, g => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(0.5, `rgba(${rgb},${a * 0.45})`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.fillRect(0, 0, 64, 64); });
